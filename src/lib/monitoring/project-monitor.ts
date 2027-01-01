import { lookup as dnsLookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { request as httpRequest } from "node:http";
import type { LookupFunction } from "node:net";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import type {
  ProjectGithubCheck,
  ProjectHealthEndpointCheck,
  ProjectLinks,
  ProjectMonitoringSnapshot,
  ProjectWebsiteCheck,
} from "@/types/startup";

const MONITOR_TIMEOUT_MS = 6500;

const BLOCKED_IPV4_RANGES: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function ipv4ToNumber(address: string): number | null {
  if (isIP(address) !== 4) return null;
  return address
    .split(".")
    .reduce((value, octet) => ((value << 8) | Number(octet)) >>> 0, 0);
}

function isIPv4InRange(address: string, network: string, prefix: number): boolean {
  const ipNumber = ipv4ToNumber(address);
  const networkNumber = ipv4ToNumber(network);
  if (ipNumber === null || networkNumber === null) return false;
  const mask = (0xffffffff << (32 - prefix)) >>> 0;
  const maskedIp = (ipNumber & mask) >>> 0;
  const maskedNetwork = (networkNumber & mask) >>> 0;
  return maskedIp === maskedNetwork;
}

function ipv6ToGroups(address: string): number[] | null {
  if (address.includes("%")) return null;

  let normalized = address.toLowerCase();
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    const embeddedIpv4 = normalized.slice(lastColon + 1);
    const ipv4Number = ipv4ToNumber(embeddedIpv4);
    if (ipv4Number === null) return null;
    const high = ((ipv4Number >>> 16) & 0xffff).toString(16);
    const low = (ipv4Number & 0xffff).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const compressionIndex = normalized.indexOf("::");
  let groups: string[];
  if (compressionIndex >= 0) {
    if (normalized.indexOf("::", compressionIndex + 2) >= 0) return null;
    const left = normalized.slice(0, compressionIndex).split(":").filter(Boolean);
    const right = normalized.slice(compressionIndex + 2).split(":").filter(Boolean);
    const missingGroups = 8 - left.length - right.length;
    if (missingGroups < 1) return null;
    groups = [...left, ...Array(missingGroups).fill("0"), ...right];
  } else {
    groups = normalized.split(":");
    if (groups.length !== 8) return null;
  }

  if (groups.length !== 8 || groups.some((group) => !/^[\da-f]{1,4}$/.test(group))) {
    return null;
  }
  return groups.map((group) => Number.parseInt(group, 16));
}

function isPublicIpAddress(address: string): boolean {
  if (isIP(address) === 4) {
    return !BLOCKED_IPV4_RANGES.some(([network, prefix]) =>
      isIPv4InRange(address, network, prefix)
    );
  }

  if (isIP(address) !== 6) return false;
  const groups = ipv6ToGroups(address);
  if (!groups) return false;

  const isGlobalUnicast = (groups[0] & 0xe000) === 0x2000;
  const isSpecialPurpose2001Range =
    groups[0] === 0x2001 && (groups[1] & 0xfe00) === 0;
  const isDocumentationRange = groups[0] === 0x2001 && groups[1] === 0x0db8;
  const isSixToFour = groups[0] === 0x2002;
  const isIpv6DocumentationRange =
    groups[0] === 0x3fff && (groups[1] & 0xf000) === 0;
  return (
    isGlobalUnicast &&
    !isSpecialPurpose2001Range &&
    !isDocumentationRange &&
    !isSixToFour &&
    !isIpv6DocumentationRange
  );
}

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.$/, "");
  if (!lower) return true;
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }

  return isIP(lower) > 0 && !isPublicIpAddress(lower);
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
    if (parsed.username || parsed.password || isDisallowedHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

type ResolveAllAddresses = (hostname: string) => Promise<LookupAddress[]>;

export function createPublicAddressLookup(
  resolveAll: ResolveAllAddresses = (hostname) =>
    dnsLookup(hostname, { all: true, verbatim: true })
): LookupFunction {
  return (hostname, options, callback) => {
    void resolveAll(hostname).then(
      (addresses) => {
        if (
          addresses.length === 0 ||
          addresses.some(({ address }) => !isPublicIpAddress(address))
        ) {
          callback(
            Object.assign(new Error("Blocked non-public network address."), {
              code: "EACCES",
            }),
            "",
            0
          );
          return;
        }

        let family = options.family;
        if (family === "IPv4") family = 4;
        if (family === "IPv6") family = 6;
        const matchingAddresses = family
          ? addresses.filter((address) => address.family === family)
          : addresses;
        if (matchingAddresses.length === 0) {
          callback(
            Object.assign(new Error("No public address found for hostname."), {
              code: "ENOTFOUND",
            }),
            "",
            0
          );
          return;
        }

        if (options.all) {
          callback(null, matchingAddresses);
          return;
        }

        callback(
          null,
          matchingAddresses[0].address,
          matchingAddresses[0].family
        );
      },
      (error: unknown) => {
        const lookupError =
          error instanceof Error ? error : new Error("Hostname resolution failed.");
        const code =
          "code" in lookupError && typeof lookupError.code === "string"
            ? lookupError.code
            : "ENOTFOUND";
        callback(
          Object.assign(lookupError, { code }),
          "",
          0
        );
      }
    );
  };
}

// The HTTP client connects to this validated address without resolving the hostname again.
const publicAddressLookup = createPublicAddressLookup();

interface PublicUrlResponse {
  statusCode: number;
  contentType: string;
  body: string;
}

export async function requestPublicUrl(
  url: string,
  headers: Record<string, string>,
  maxBodyBytes: number
): Promise<PublicUrlResponse> {
  const parsed = new URL(url);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  const transport = parsed.protocol === "https:" ? httpsRequest : httpRequest;

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (response: PublicUrlResponse) => {
      if (settled) return;
      settled = true;
      resolve(response);
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    const request = transport(
      {
        protocol: parsed.protocol,
        hostname,
        port: parsed.port || undefined,
        path: `${parsed.pathname}${parsed.search}`,
        method: "GET",
        headers,
        lookup: publicAddressLookup,
        timeout: MONITOR_TIMEOUT_MS,
        signal: AbortSignal.timeout(MONITOR_TIMEOUT_MS),
      },
      (response) => {
        const contentTypeHeader = response.headers["content-type"];
        const contentType = Array.isArray(contentTypeHeader)
          ? contentTypeHeader.join(",")
          : contentTypeHeader || "";
        const result = {
          statusCode: response.statusCode || 0,
          contentType,
          body: "",
        };

        if (maxBodyBytes <= 0) {
          response.destroy();
          finish(result);
          return;
        }

        const chunks: Buffer[] = [];
        let bodyBytes = 0;
        response.on("data", (chunk: Buffer | string) => {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          const remainingBytes = maxBodyBytes - bodyBytes;
          if (remainingBytes > 0) {
            const retained = bytes.subarray(0, remainingBytes);
            chunks.push(retained);
            bodyBytes += retained.length;
          }
          if (bodyBytes >= maxBodyBytes) {
            result.body = Buffer.concat(chunks).toString("utf8");
            response.destroy();
            finish(result);
          }
        });
        response.on("end", () => {
          result.body = Buffer.concat(chunks).toString("utf8");
          finish(result);
        });
        response.on("error", fail);
      }
    );

    request.on("timeout", () => request.destroy(new Error("Request timed out.")));
    request.on("error", fail);
    request.end();
  });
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
    const res = await requestPublicUrl(
      safeUrl,
      {
        "User-Agent": "CoFounderAI-Monitor/1.0",
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      },
      32_000
    );
    const latencyMs = Date.now() - startedAt;
    let title: string | undefined;
    if (res.contentType.includes("text/html")) {
      title = extractHtmlTitle(res.body);
    }

    return {
      url: safeUrl,
      reachable: res.statusCode >= 200 && res.statusCode < 300,
      statusCode: res.statusCode,
      latencyMs,
      ...(title ? { title } : {}),
      ...(res.statusCode < 200 || res.statusCode >= 300
        ? { error: `HTTP ${res.statusCode}` }
        : {}),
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
    if (!safeUrl.startsWith("https://")) {
      return {
        url: safeUrl,
        reachable: false,
        error: "Health endpoint must use https:// when a monitoring API key is configured.",
      };
    }
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }

  try {
    const res = await requestPublicUrl(safeUrl, headers, 0);
    return {
      url: safeUrl,
      reachable: res.statusCode >= 200 && res.statusCode < 300,
      statusCode: res.statusCode,
      latencyMs: Date.now() - startedAt,
      ...(res.statusCode < 200 || res.statusCode >= 300
        ? { error: `HTTP ${res.statusCode}` }
        : {}),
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
