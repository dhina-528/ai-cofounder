import { NextResponse } from "next/server";
import { ConfidenceLevel, MemoryCategory, Prisma } from "@prisma/client";
import { requireWorkspaceAccess } from "@/lib/auth-helpers";
import { withDatabaseGuard } from "@/lib/db-errors";
import {
  encryptSecret,
  isEncryptionConfigured,
  tryDecryptSecret,
} from "@/lib/crypto";
import { runProjectMonitor } from "@/lib/monitoring/project-monitor";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordAuditEvent } from "@/lib/security/audit";
import { projectMonitorRequestSchema } from "@/lib/validation";
import {
  loadSerializedWorkspace,
} from "@/lib/workspace-serializer";
import type { ProjectLinks, ProjectMonitoringSnapshot } from "@/types/startup";

function isRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val && typeof val === "object" && !Array.isArray(val));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "VIEWER");
  if (!access.ok) return access.response;

  return withDatabaseGuard(async () => {
    const [startupProfile, integration] = await Promise.all([
      prisma.startupProfile.findUnique({ where: { workspaceId } }),
      prisma.integration.findUnique({
        where: { workspaceId_provider: { workspaceId, provider: "GITHUB" } },
      }),
    ]);

    const breakdown = isRecord(startupProfile?.healthBreakdownJson)
      ? startupProfile.healthBreakdownJson
      : {};
    const existingLinks = isRecord(breakdown.projectLinks)
      ? (breakdown.projectLinks as ProjectLinks)
      : {};
    const configJson = isRecord(integration?.configJson) ? integration.configJson : {};

    const projectLinks: ProjectLinks = {
      ...existingLinks,
      hasGithubAccessToken: Boolean(integration?.encryptedSecret),
      hasMonitoringApiKey: Boolean(configJson.monitoringApiKeyEncrypted),
    };

    const monitoringSnapshot = isRecord(breakdown.monitoringSnapshot)
      ? (breakdown.monitoringSnapshot as unknown as ProjectMonitoringSnapshot)
      : null;

    return NextResponse.json({ projectLinks, monitoringSnapshot });
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> }
) {
  const { workspaceId } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, "EDITOR");
  if (!access.ok) return access.response;

  const rate = await checkRateLimit(`monitor:${access.user.id}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Monitor rate limit exceeded. Try again in a minute." },
      { status: 429 }
    );
  }

  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = projectMonitorRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid monitor payload." },
      { status: 400 }
    );
  }

  const modifiesSecrets = Boolean(
    parsed.data.githubAccessToken?.trim() ||
      parsed.data.clearGithubAccessToken ||
      parsed.data.monitoringApiKey?.trim() ||
      parsed.data.clearMonitoringApiKey
  );
  if (modifiesSecrets && access.role !== "OWNER") {
    return NextResponse.json(
      { error: "Only workspace owners can modify monitoring tokens or API keys." },
      { status: 403 }
    );
  }

  return withDatabaseGuard(async () => {
    const [workspace, startupProfile, existingIntegration] = await Promise.all([
      prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { name: true, stage: true, tagline: true, onboardingData: true },
      }),
      prisma.startupProfile.findUnique({ where: { workspaceId } }),
      prisma.integration.findUnique({
        where: { workspaceId_provider: { workspaceId, provider: "GITHUB" } },
      }),
    ]);

    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const breakdown = isRecord(startupProfile?.healthBreakdownJson)
      ? { ...startupProfile.healthBreakdownJson }
      : {};
    const priorLinks = isRecord(breakdown.projectLinks)
      ? (breakdown.projectLinks as ProjectLinks)
      : {};

    const mergedLinks: ProjectLinks = {
      ...priorLinks,
      ...(parsed.data.projectLinks ?? {}),
    };

    const existingConfig = isRecord(existingIntegration?.configJson)
      ? { ...existingIntegration.configJson }
      : {};

    let nextEncryptedGithub = existingIntegration?.encryptedSecret ?? null;
    if (parsed.data.clearGithubAccessToken) {
      nextEncryptedGithub = null;
    } else if (parsed.data.githubAccessToken?.trim()) {
      if (!isEncryptionConfigured()) {
        return NextResponse.json(
          { error: "ENCRYPTION_KEY must be configured to store monitoring tokens." },
          { status: 500 }
        );
      }
      nextEncryptedGithub = encryptSecret(parsed.data.githubAccessToken.trim());
    }

    let nextEncryptedMonitoringKey =
      typeof existingConfig.monitoringApiKeyEncrypted === "string"
        ? existingConfig.monitoringApiKeyEncrypted
        : null;
    if (parsed.data.clearMonitoringApiKey) {
      nextEncryptedMonitoringKey = null;
    } else if (parsed.data.monitoringApiKey?.trim()) {
      if (!isEncryptionConfigured()) {
        return NextResponse.json(
          { error: "ENCRYPTION_KEY must be configured to store monitoring keys." },
          { status: 500 }
        );
      }
      nextEncryptedMonitoringKey = encryptSecret(parsed.data.monitoringApiKey.trim());
    }

    const plainGithubToken = tryDecryptSecret(nextEncryptedGithub);
    const plainMonitoringKey = tryDecryptSecret(nextEncryptedMonitoringKey);
    const decryptWarnings: string[] = [];
    if (nextEncryptedGithub && !plainGithubToken) {
      decryptWarnings.push(
        "Stored GitHub token could not be decrypted with the current ENCRYPTION_KEY."
      );
    }
    if (nextEncryptedMonitoringKey && !plainMonitoringKey) {
      decryptWarnings.push(
        "Stored monitoring API key could not be decrypted with the current ENCRYPTION_KEY."
      );
    }

    let monitoringSnapshot: ProjectMonitoringSnapshot | null = isRecord(
      breakdown.monitoringSnapshot
    )
      ? (breakdown.monitoringSnapshot as unknown as ProjectMonitoringSnapshot)
      : null;

    if (parsed.data.runCheck) {
      monitoringSnapshot = await runProjectMonitor({
        projectLinks: mergedLinks,
        githubAccessToken: plainGithubToken,
        monitoringApiKey: plainMonitoringKey,
      });
    }

    const cleanLinksForStorage: ProjectLinks = {
      ...(mergedLinks.websiteUrl ? { websiteUrl: mergedLinks.websiteUrl } : {}),
      ...(mergedLinks.githubRepoUrl
        ? { githubRepoUrl: mergedLinks.githubRepoUrl }
        : {}),
      ...(mergedLinks.demoUrl ? { demoUrl: mergedLinks.demoUrl } : {}),
      ...(mergedLinks.docsUrl ? { docsUrl: mergedLinks.docsUrl } : {}),
      ...(mergedLinks.analyticsUrl
        ? { analyticsUrl: mergedLinks.analyticsUrl }
        : {}),
      ...(mergedLinks.socialUrl ? { socialUrl: mergedLinks.socialUrl } : {}),
      ...(mergedLinks.monitoringHealthEndpoint
        ? { monitoringHealthEndpoint: mergedLinks.monitoringHealthEndpoint }
        : {}),
      ...(typeof mergedLinks.monitoringEnabled === "boolean"
        ? { monitoringEnabled: mergedLinks.monitoringEnabled }
        : {}),
      ...(mergedLinks.monitoringCadence
        ? { monitoringCadence: mergedLinks.monitoringCadence }
        : {}),
    };

    const nextBreakdown = {
      ...breakdown,
      projectLinks: cleanLinksForStorage,
      ...(monitoringSnapshot ? { monitoringSnapshot } : {}),
    };

    await prisma.$transaction(async (tx) => {
      await tx.startupProfile.upsert({
        where: { workspaceId },
        update: {
          healthBreakdownJson: nextBreakdown as unknown as Prisma.InputJsonValue,
        },
        create: {
          workspaceId,
          name: workspace.name,
          tagline: workspace.tagline,
          stage: workspace.stage,
          healthBreakdownJson: nextBreakdown as unknown as Prisma.InputJsonValue,
        },
      });

      if (
        cleanLinksForStorage.githubRepoUrl ||
        nextEncryptedGithub ||
        nextEncryptedMonitoringKey
      ) {
        await tx.integration.upsert({
          where: { workspaceId_provider: { workspaceId, provider: "GITHUB" } },
          update: {
            status:
              monitoringSnapshot?.overallStatus === "degraded"
                ? "ERROR"
                : "CONNECTED",
            encryptedSecret: nextEncryptedGithub,
            configJson: {
              ...(cleanLinksForStorage.githubRepoUrl
                ? { repoUrl: cleanLinksForStorage.githubRepoUrl }
                : {}),
              ...(nextEncryptedMonitoringKey
                ? { monitoringApiKeyEncrypted: nextEncryptedMonitoringKey }
                : {}),
            } as Prisma.InputJsonValue,
            lastVerifiedAt: new Date(),
            lastError:
              monitoringSnapshot?.overallStatus === "degraded"
                ? monitoringSnapshot.summary
                : null,
          },
          create: {
            workspaceId,
            provider: "GITHUB",
            status:
              monitoringSnapshot?.overallStatus === "degraded"
                ? "ERROR"
                : "CONNECTED",
            encryptedSecret: nextEncryptedGithub,
            configJson: {
              ...(cleanLinksForStorage.githubRepoUrl
                ? { repoUrl: cleanLinksForStorage.githubRepoUrl }
                : {}),
              ...(nextEncryptedMonitoringKey
                ? { monitoringApiKeyEncrypted: nextEncryptedMonitoringKey }
                : {}),
            } as Prisma.InputJsonValue,
            lastVerifiedAt: new Date(),
            lastError:
              monitoringSnapshot?.overallStatus === "degraded"
                ? monitoringSnapshot.summary
                : null,
          },
        });
      }

      if (monitoringSnapshot && monitoringSnapshot.overallStatus !== "unconfigured") {
        await tx.memory.create({
          data: {
            workspaceId,
            category: MemoryCategory.EXECUTION,
            content: `Live Project Monitor (${monitoringSnapshot.overallStatus}): ${monitoringSnapshot.summary}`,
            sourceType: "project_monitor",
            confidence: ConfidenceLevel.CONFIRMED,
          },
        });

        if (monitoringSnapshot.overallStatus === "degraded") {
          await tx.notification.create({
            data: {
              workspaceId,
              type: "project_monitor_alert",
              title: "Project Monitor Alert",
              body: monitoringSnapshot.summary,
              link: "/dashboard",
            },
          });
        }
      }
    });

    await recordAuditEvent({
      workspaceId,
      userId: access.user.id,
      action: "project.monitor",
      entityType: "StartupProfile",
      entityId: workspaceId,
    });

    const state = await loadSerializedWorkspace(workspaceId, prisma);
    return NextResponse.json({
      projectLinks: {
        ...cleanLinksForStorage,
        hasGithubAccessToken: Boolean(nextEncryptedGithub),
        hasMonitoringApiKey: Boolean(nextEncryptedMonitoringKey),
      },
      monitoringSnapshot,
      ...(decryptWarnings.length > 0 ? { warnings: decryptWarnings } : {}),
      state,
    });
  });
}
