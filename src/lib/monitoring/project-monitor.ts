import type {
  ProjectGithubCheck,
  ProjectHealthEndpointCheck,
  ProjectLinks,
  ProjectMonitoringSnapshot,
  ProjectWebsiteCheck,
} from "@/types/startup";

const MONITOR_TIMEOUT_MS = 6500;

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower === "[::1]" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }

  // Block private IPv4 ranges and cloud metadata IP
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }

  return false;
}

export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (isDisallowedHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parseGithubRepoSlug(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (!/^(www\.)?github\.com$/i.test(parsed.hostname)) {
      return null;
    }
    const parts = parsed.pathname
      .replace(/^\/+|\/+$/g, "")
      .replace(/\.git$/i, "")
      .split("/")
      .filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1];
    if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo)) {
      return null;
    }
    return `${owner}/${repo}`;
  } catch {
    return null;
  }
}

function extractHtmlTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) return undefined;
  const clean = match[1].replace(/\s+/g, " ").trim().slice(0, 140);
  return clean || undefined;
}

async function checkWebsite(url: string): Promise<ProjectWebsiteCheck> {
  const safeUrl = sanitizeExternalUrl(url);
  if (!safeUrl) {
    return {
      url,
      reachable: false,
      error: "Blocked or invalid external URL (must be a public http/https URL).",
    };
  }

  const startedAt = Date.now();
  try {
    const res = await fetch(safeUrl, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent": "CoFounderAI-Monitor/1.0",
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(MONITOR_TIMEOUT_MS),
    });
    const latencyMs = Date.now() - startedAt;
    const contentType = res.headers.get("content-type") || "";
    let title: string | undefined;
    if (contentType.includes("text/html")) {
      const text = await res.text();
      title = extractHtmlTitle(text.slice(0, 32_000));
    }

    return {
      url: safeUrl,
      reachable: res.ok,
      statusCode: res.status,
      latencyMs,
      ...(title ? { title } : {}),
      ...(!res.ok ? { error: `HTTP ${res.status}` } : {}),
    };
  } catch (err) {
    return {
      url: safeUrl,
      reachable: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : "Failed to reach website",
    };
  }
}

async function checkGithubRepo(
  repoUrl: string,
  githubToken?: string | null
): Promise<ProjectGithubCheck> {
  const slug = parseGithubRepoSlug(repoUrl);
  if (!slug) {
    return {
      repo: repoUrl,
      reachable: false,
      error: "Expected a valid https://github.com/owner/repo URL.",
    };
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "CoFounderAI-Monitor/1.0",
  };
  if (githubToken?.trim()) {
    headers.Authorization = `Bearer ${githubToken.trim()}`;
  }

  try {
    const repoRes = await fetch(`https://api.github.com/repos/${slug}`, {
      headers,
      signal: AbortSignal.timeout(MONITOR_TIMEOUT_MS),
    });

    if (!repoRes.ok) {
      return {
        repo: slug,
        reachable: false,
        error:
          repoRes.status === 404
            ? "Repository not found or private (provide a GitHub access token for private repo monitoring)."
            : `GitHub API HTTP ${repoRes.status}`,
      };
    }

    const repoData = (await repoRes.json()) as {
      default_branch?: string;
      stargazers_count?: number;
      open_issues_count?: number;
      pushed_at?: string;
      private?: boolean;
    };

    let latestCommitMessage: string | undefined;
    try {
      const commitsRes = await fetch(
        `https://api.github.com/repos/${slug}/commits?per_page=1`,
        {
          headers,
          signal: AbortSignal.timeout(MONITOR_TIMEOUT_MS),
        }
      );
      if (commitsRes.ok) {
        const commits = (await commitsRes.json()) as Array<{
          commit?: { message?: string };
        }>;
        const msg = commits?.[0]?.commit?.message?.split("\n")[0]?.trim();
        if (msg) latestCommitMessage = msg.slice(0, 140);
      }
    } catch {
      // commit fetch is best-effort
    }

    return {
      repo: slug,
      reachable: true,
      defaultBranch: repoData.default_branch,
      stars: repoData.stargazers_count ?? 0,
      openIssues: repoData.open_issues_count ?? 0,
      pushedAt: repoData.pushed_at,
      privateRepo: Boolean(repoData.private),
      ...(latestCommitMessage ? { latestCommitMessage } : {}),
    };
  } catch (err) {
    return {
      repo: slug,
      reachable: false,
      error: err instanceof Error ? err.message : "GitHub monitor check failed",
    };
  }
}

async function checkHealthEndpoint(
  endpointUrl: string,
  apiKey?: string | null
): Promise<ProjectHealthEndpointCheck> {
  const safeUrl = sanitizeExternalUrl(endpointUrl);
  if (!safeUrl) {
    return {
      url: endpointUrl,
      reachable: false,
      error: "Blocked or invalid external health endpoint URL.",
    };
  }

  const startedAt = Date.now();
  const headers: Record<string, string> = {
    Accept: "application/json,text/plain,*/*",
    "User-Agent": "CoFounderAI-Monitor/1.0",
  };
  if (apiKey?.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  try {
    const res = await fetch(safeUrl, {
      method: "GET",
      headers,
      signal: AbortSignal.timeout(MONITOR_TIMEOUT_MS),
    });
    return {
      url: safeUrl,
      reachable: res.ok,
      statusCode: res.status,
      latencyMs: Date.now() - startedAt,
      ...(!res.ok ? { error: `HTTP ${res.status}` } : {}),
    };
  } catch (err) {
    return {
      url: safeUrl,
      reachable: false,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : "Health endpoint unreachable",
    };
  }
}

export async function runProjectMonitor(params: {
  projectLinks?: ProjectLinks | null;
  githubAccessToken?: string | null;
  monitoringApiKey?: string | null;
}): Promise<ProjectMonitoringSnapshot> {
  const links = params.projectLinks ?? {};
  const checkedAt = new Date().toISOString();

  const targetWebsite = links.websiteUrl?.trim() || links.demoUrl?.trim() || "";
  const targetRepo = links.githubRepoUrl?.trim() || "";
  const targetHealth = links.monitoringHealthEndpoint?.trim() || "";

  if (!targetWebsite && !targetRepo && !targetHealth) {
    return {
      checkedAt,
      overallStatus: "unconfigured",
      summary:
        "No website, GitHub repository, or health endpoint URL configured yet.",
    };
  }

  const [website, github, healthEndpoint] = await Promise.all([
    targetWebsite ? checkWebsite(targetWebsite) : Promise.resolve(undefined),
    targetRepo
      ? checkGithubRepo(targetRepo, params.githubAccessToken)
      : Promise.resolve(undefined),
    targetHealth
      ? checkHealthEndpoint(targetHealth, params.monitoringApiKey)
      : Promise.resolve(undefined),
  ]);

  const checks = [website, github, healthEndpoint].filter(Boolean);
  const healthyCount = checks.filter((c) => c?.reachable).length;
  const overallStatus: ProjectMonitoringSnapshot["overallStatus"] =
    healthyCount === checks.length ? "healthy" : "degraded";

  const summaryParts: string[] = [];
  if (website) {
    summaryParts.push(
      website.reachable
        ? `Web OK (${website.statusCode ?? 200}, ${website.latencyMs ?? 0}ms)`
        : `Web issue (${website.error || "unreachable"})`
    );
  }
  if (github) {
    summaryParts.push(
      github.reachable
        ? `GitHub ${github.repo} (${github.openIssues ?? 0} open issues)`
        : `GitHub issue (${github.error || "unreachable"})`
    );
  }
  if (healthEndpoint) {
    summaryParts.push(
      healthEndpoint.reachable
        ? `Telemetry OK (${healthEndpoint.statusCode ?? 200}, ${healthEndpoint.latencyMs ?? 0}ms)`
        : `Telemetry issue (${healthEndpoint.error || "unreachable"})`
    );
  }

  return {
    checkedAt,
    overallStatus,
    ...(website ? { website } : {}),
    ...(github ? { github } : {}),
    ...(healthEndpoint ? { healthEndpoint } : {}),
    summary: summaryParts.join(" · "),
  };
}
