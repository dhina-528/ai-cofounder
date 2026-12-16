"use client";

import React, { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useStartup } from "@/context/StartupContext";
import type { ProjectLinks } from "@/types/startup";
import {
  Activity,
  ExternalLink,
  GitBranch,
  Globe,
  KeyRound,
  RefreshCw,
  Settings2,
  ShieldCheck,
  AlertTriangle,
  Link2,
} from "lucide-react";

export const ProjectMonitorCard: React.FC = () => {
  const { project, isAuthenticated, saveAndRunProjectMonitor } = useStartup();
  const links = project.projectLinks ?? {};
  const snapshot = project.monitoringSnapshot ?? null;

  const [isEditing, setIsEditing] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [websiteUrl, setWebsiteUrl] = useState(links.websiteUrl ?? "");
  const [githubRepoUrl, setGithubRepoUrl] = useState(links.githubRepoUrl ?? "");
  const [demoUrl, setDemoUrl] = useState(links.demoUrl ?? "");
  const [docsUrl, setDocsUrl] = useState(links.docsUrl ?? "");
  const [analyticsUrl, setAnalyticsUrl] = useState(links.analyticsUrl ?? "");
  const [socialUrl, setSocialUrl] = useState(links.socialUrl ?? "");
  const [healthEndpoint, setHealthEndpoint] = useState(
    links.monitoringHealthEndpoint ?? ""
  );
  const [cadence, setCadence] = useState<"manual" | "daily" | "realtime">(
    links.monitoringCadence ?? "daily"
  );
  const [githubToken, setGithubToken] = useState("");
  const [monitoringKey, setMonitoringKey] = useState("");

  useEffect(() => {
    setWebsiteUrl(links.websiteUrl ?? "");
    setGithubRepoUrl(links.githubRepoUrl ?? "");
    setDemoUrl(links.demoUrl ?? "");
    setDocsUrl(links.docsUrl ?? "");
    setAnalyticsUrl(links.analyticsUrl ?? "");
    setSocialUrl(links.socialUrl ?? "");
    setHealthEndpoint(links.monitoringHealthEndpoint ?? "");
    setCadence(links.monitoringCadence ?? "daily");
  }, [
    links.websiteUrl,
    links.githubRepoUrl,
    links.demoUrl,
    links.docsUrl,
    links.analyticsUrl,
    links.socialUrl,
    links.monitoringHealthEndpoint,
    links.monitoringCadence,
  ]);

  const activeUrls = [
    { label: "Website", href: links.websiteUrl },
    { label: "GitHub", href: links.githubRepoUrl },
    { label: "Demo App", href: links.demoUrl },
    { label: "Docs / Deck", href: links.docsUrl },
    { label: "Analytics", href: links.analyticsUrl },
    { label: "Health API", href: links.monitoringHealthEndpoint },
    { label: "Social", href: links.socialUrl },
  ].filter((item): item is { label: string; href: string } => Boolean(item.href));

  const handleRunCheck = async () => {
    setError(null);
    setIsRunning(true);
    try {
      await saveAndRunProjectMonitor({ runCheck: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to run project monitor check."
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleSaveAndMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsRunning(true);
    try {
      const nextLinks: ProjectLinks = {
        websiteUrl: websiteUrl.trim(),
        githubRepoUrl: githubRepoUrl.trim(),
        demoUrl: demoUrl.trim(),
        docsUrl: docsUrl.trim(),
        analyticsUrl: analyticsUrl.trim(),
        socialUrl: socialUrl.trim(),
        monitoringHealthEndpoint: healthEndpoint.trim(),
        monitoringEnabled: true,
        monitoringCadence: cadence,
      };
      await saveAndRunProjectMonitor({
        projectLinks: nextLinks,
        ...(githubToken.trim() ? { githubAccessToken: githubToken.trim() } : {}),
        ...(monitoringKey.trim()
          ? { monitoringApiKey: monitoringKey.trim() }
          : {}),
        runCheck: true,
      });
      setGithubToken("");
      setMonitoringKey("");
      setIsEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save monitoring configuration."
      );
    } finally {
      setIsRunning(false);
    }
  };

  const statusTone =
    snapshot?.overallStatus === "healthy"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
      : snapshot?.overallStatus === "degraded"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
      : "bg-[#1a1a15] text-[#928a79] border-[rgba(201,168,76,0.2)]";

  return (
    <GlassCard className="p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#e8c97a]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#fbf7ef] tracking-tight">
              Project Links &amp; Live Startup Monitor
            </h2>
            <span
              className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-[2px] border ${statusTone}`}
            >
              {snapshot?.overallStatus === "healthy"
                ? "Healthy"
                : snapshot?.overallStatus === "degraded"
                ? "Attention Needed"
                : "Not Monitored"}
            </span>
          </div>
          <p className="text-xs text-[#928a79]">
            Connect your live website, GitHub repository, docs, and telemetry endpoints so AI Co-Founder monitors real launch velocity.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setIsEditing((v) => !v)}
            leftIcon={<Settings2 className="w-3.5 h-3.5" />}
          >
            {isEditing ? "Close Setup" : "Configure Links & Access"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={isRunning || activeUrls.length === 0}
            onClick={() => void handleRunCheck()}
            leftIcon={
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRunning ? "animate-spin" : ""}`}
              />
            }
          >
            {isRunning ? "Checking..." : "Run Monitor"}
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-[2px] bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Connected Links Pills */}
      {activeUrls.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {activeUrls.map((item) => (
            <a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] hover:border-[#e8c97a] text-xs text-[#f5f0e8] transition-colors"
            >
              <Link2 className="w-3 h-3 text-[#c9a84c]" aria-hidden="true" />
              <span className="font-semibold">{item.label}</span>
              <ExternalLink className="w-3 h-3 text-[#928a79]" aria-hidden="true" />
            </a>
          ))}
          {(links.hasGithubAccessToken || links.hasMonitoringApiKey) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-mono text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Encrypted Access Connected</span>
            </span>
          )}
        </div>
      ) : (
        <div className="p-3.5 rounded-[2px] bg-[#0d0d0b]/70 border border-dashed border-[rgba(201,168,76,0.25)] text-xs text-[#928a79]">
          No project URLs linked yet. Click <strong className="text-[#e8c97a]">Configure Links &amp; Access</strong> to attach your website, GitHub repo, demo, or health endpoint.
        </div>
      )}

      {/* Latest Live Monitor Telemetry */}
      {snapshot && snapshot.overallStatus !== "unconfigured" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          {snapshot.website && (
            <div className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.18)] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="flex items-center gap-1.5 text-[#d4cfc4]">
                  <Globe className="w-3.5 h-3.5 text-[#c9a84c]" aria-hidden="true" />
                  Website
                </span>
                <span
                  className={
                    snapshot.website.reachable
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }
                >
                  {snapshot.website.reachable
                    ? `HTTP ${snapshot.website.statusCode ?? 200} · ${snapshot.website.latencyMs ?? 0}ms`
                    : snapshot.website.error || "Unreachable"}
                </span>
              </div>
              {snapshot.website.title && (
                <p className="text-[11px] text-[#928a79] truncate">
                  {snapshot.website.title}
                </p>
              )}
            </div>
          )}

          {snapshot.github && (
            <div className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.18)] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="flex items-center gap-1.5 text-[#d4cfc4]">
                  <GitBranch
                    className="w-3.5 h-3.5 text-[#c9a84c]"
                    aria-hidden="true"
                  />
                  {snapshot.github.repo}
                </span>
                <span
                  className={
                    snapshot.github.reachable
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }
                >
                  {snapshot.github.reachable
                    ? `${snapshot.github.openIssues ?? 0} open issues`
                    : "Error"}
                </span>
              </div>
              <p className="text-[11px] text-[#928a79] truncate">
                {snapshot.github.reachable
                  ? snapshot.github.latestCommitMessage ||
                    `Branch: ${snapshot.github.defaultBranch || "main"}`
                  : snapshot.github.error}
              </p>
            </div>
          )}

          {snapshot.healthEndpoint && (
            <div className="p-3 rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.18)] space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="flex items-center gap-1.5 text-[#d4cfc4]">
                  <Activity
                    className="w-3.5 h-3.5 text-[#c9a84c]"
                    aria-hidden="true"
                  />
                  Health Endpoint
                </span>
                <span
                  className={
                    snapshot.healthEndpoint.reachable
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }
                >
                  {snapshot.healthEndpoint.reachable
                    ? `HTTP ${snapshot.healthEndpoint.statusCode ?? 200} · ${snapshot.healthEndpoint.latencyMs ?? 0}ms`
                    : snapshot.healthEndpoint.error || "Down"}
                </span>
              </div>
              <p className="text-[11px] text-[#928a79] truncate">
                Checked {new Date(snapshot.checkedAt).toLocaleTimeString()}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Inline Configuration Form */}
      {isEditing && (
        <form
          onSubmit={(e) => void handleSaveAndMonitor(e)}
          className="pt-4 border-t border-[rgba(201,168,76,0.16)] space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="monitor-website-url"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Website / Landing Page URL
              </label>
              <input
                id="monitor-website-url"
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://yourstartup.com"
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-github-url"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                GitHub Repository URL
              </label>
              <input
                id="monitor-github-url"
                type="url"
                value={githubRepoUrl}
                onChange={(e) => setGithubRepoUrl(e.target.value)}
                placeholder="https://github.com/org/repo"
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-demo-url"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Product / Staging App URL
              </label>
              <input
                id="monitor-demo-url"
                type="url"
                value={demoUrl}
                onChange={(e) => setDemoUrl(e.target.value)}
                placeholder="https://app.yourstartup.com"
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-docs-url"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Pitch Deck / Notion / PRD URL
              </label>
              <input
                id="monitor-docs-url"
                type="url"
                value={docsUrl}
                onChange={(e) => setDocsUrl(e.target.value)}
                placeholder="https://notion.so/..."
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-health-endpoint"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Health / Telemetry Endpoint URL
              </label>
              <input
                id="monitor-health-endpoint"
                type="url"
                value={healthEndpoint}
                onChange={(e) => setHealthEndpoint(e.target.value)}
                placeholder="https://api.yourstartup.com/health"
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-analytics-url"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Analytics / Dashboard URL
              </label>
              <input
                id="monitor-analytics-url"
                type="url"
                value={analyticsUrl}
                onChange={(e) => setAnalyticsUrl(e.target.value)}
                placeholder="https://plausible.io/..."
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-social-url"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Social / Community URL
              </label>
              <input
                id="monitor-social-url"
                type="url"
                value={socialUrl}
                onChange={(e) => setSocialUrl(e.target.value)}
                placeholder="https://linkedin.com/company/..."
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              />
            </div>
            <div>
              <label
                htmlFor="monitor-cadence"
                className="block text-[11px] font-semibold text-[#d4cfc4] mb-1"
              >
                Monitoring Cadence
              </label>
              <select
                id="monitor-cadence"
                value={cadence}
                onChange={(e) =>
                  setCadence(e.target.value as "manual" | "daily" | "realtime")
                }
                className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#0d0d0b] border border-[rgba(201,168,76,0.22)] text-[#fbf7ef]"
              >
                <option value="daily">Daily Automated Sweep</option>
                <option value="realtime">Continuous Health Check</option>
                <option value="manual">Manual On-Demand</option>
              </select>
            </div>
          </div>

          {isAuthenticated && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-[2px] bg-[#0d0d0b]/80 border border-[rgba(201,168,76,0.18)]">
              <div>
                <label
                  htmlFor="monitor-github-token"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4cfc4] mb-1"
                >
                  <KeyRound className="w-3 h-3 text-[#c9a84c]" aria-hidden="true" />
                  <span>
                    GitHub Access Token{" "}
                    {links.hasGithubAccessToken ? "(Stored Encrypted)" : "(Optional)"}
                  </span>
                </label>
                <input
                  id="monitor-github-token"
                  type="password"
                  value={githubToken}
                  onChange={(e) => setGithubToken(e.target.value)}
                  placeholder={
                    links.hasGithubAccessToken
                      ? "Leave blank to keep existing token"
                      : "ghp_... for private repo commits/issues"
                  }
                  className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.2)] text-[#fbf7ef]"
                />
              </div>
              <div>
                <label
                  htmlFor="monitor-api-key"
                  className="flex items-center gap-1.5 text-[11px] font-semibold text-[#d4cfc4] mb-1"
                >
                  <KeyRound className="w-3 h-3 text-[#c9a84c]" aria-hidden="true" />
                  <span>
                    Monitoring Bearer Key{" "}
                    {links.hasMonitoringApiKey ? "(Stored Encrypted)" : "(Optional)"}
                  </span>
                </label>
                <input
                  id="monitor-api-key"
                  type="password"
                  value={monitoringKey}
                  onChange={(e) => setMonitoringKey(e.target.value)}
                  placeholder={
                    links.hasMonitoringApiKey
                      ? "Leave blank to keep existing key"
                      : "Bearer token for private /health endpoint"
                  }
                  className="w-full px-3 py-2 text-xs rounded-[2px] bg-[#141410] border border-[rgba(201,168,76,0.2)] text-[#fbf7ef]"
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setIsEditing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" variant="primary" isLoading={isRunning}>
              Save &amp; Run Live Monitor
            </Button>
          </div>
        </form>
      )}
    </GlassCard>
  );
};
