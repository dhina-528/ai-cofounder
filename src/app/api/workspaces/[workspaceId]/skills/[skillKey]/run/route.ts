import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceAccess, WRITE_ROLES } from "@/lib/auth/workspace";
import { executeSkill } from "@/lib/skills/executor";
import { AIProviderNotConfiguredError } from "@/lib/ai/providers";

const runSkillSchema = z.object({
  inputs: z.record(z.string(), z.string()).default({}),
  preferredProvider: z.enum(["google", "openai", "anthropic"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; skillKey: string }> }
) {
  const { workspaceId, skillKey } = await context.params;
  const access = await requireWorkspaceAccess(workspaceId, WRITE_ROLES);
  if (access.error) return access.error;

  const body = await request.json().catch(() => ({}));
  const parsed = runSkillSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid inputs." },
      { status: 400 }
    );
  }

  try {
    const result = await executeSkill({
      workspaceId,
      userId: access.user.id,
      skillKey,
      inputs: parsed.data.inputs,
      preferredProvider: parsed.data.preferredProvider,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AIProviderNotConfiguredError) {
      return NextResponse.json(
        { error: err.message, providerConfigured: false },
        { status: 503 }
      );
    }
    const msg = err instanceof Error ? err.message : "Skill execution failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
