import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface WorkspaceSummary {
  id: string;
  name: string;
  stage: string;
  readinessScore: number;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_PATH = path.join(DATA_DIR, "ai-cofounder.sqlite");

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'validation',
      readiness_score INTEGER NOT NULL DEFAULT 50,
      state_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  dbInstance = db;
  return db;
}

export function listWorkspaces(): {
  activeWorkspaceId: string | null;
  workspaces: WorkspaceSummary[];
} {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT id, name, stage, readiness_score, updated_at FROM workspaces ORDER BY updated_at DESC`
    )
    .all() as Array<{
    id: string;
    name: string;
    stage: string;
    readiness_score: number;
    updated_at: string;
  }>;

  const metaRow = db
    .prepare(`SELECT value FROM app_meta WHERE key = 'active_workspace_id'`)
    .get() as { value: string } | undefined;

  return {
    activeWorkspaceId: metaRow?.value ?? rows[0]?.id ?? null,
    workspaces: rows.map((r) => ({
      id: r.id,
      name: r.name,
      stage: r.stage,
      readinessScore: r.readiness_score,
      updatedAt: r.updated_at,
    })),
  };
}

export function getWorkspaceState(id: string): Record<string, unknown> | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT state_json FROM workspaces WHERE id = ?`)
    .get(id) as { state_json: string } | undefined;
  if (!row) return null;

  try {
    return JSON.parse(row.state_json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function saveWorkspaceState(
  id: string,
  state: Record<string, unknown>,
  setActive = true
): WorkspaceSummary {
  const db = getDb();
  const project = (state.project ?? {}) as Record<string, unknown>;
  const name = typeof project.name === "string" && project.name.trim() ? project.name.trim() : "Untitled Venture";
  const stage = typeof project.stage === "string" ? project.stage : "validation";
  const readinessScore =
    typeof project.readinessScore === "number" ? Math.round(project.readinessScore) : 50;
  const updatedAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO workspaces (id, name, stage, readiness_score, state_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       stage = excluded.stage,
       readiness_score = excluded.readiness_score,
       state_json = excluded.state_json,
       updated_at = excluded.updated_at`
  ).run(id, name, stage, readinessScore, JSON.stringify(state), updatedAt);

  if (setActive) {
    db.prepare(
      `INSERT INTO app_meta (key, value) VALUES ('active_workspace_id', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(id);
  }

  return { id, name, stage, readinessScore, updatedAt };
}

export function setActiveWorkspace(id: string): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO app_meta (key, value) VALUES ('active_workspace_id', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(id);
}

export function deleteWorkspace(id: string): void {
  const db = getDb();
  db.prepare(`DELETE FROM workspaces WHERE id = ?`).run(id);
  const metaRow = db
    .prepare(`SELECT value FROM app_meta WHERE key = 'active_workspace_id'`)
    .get() as { value: string } | undefined;
  if (metaRow?.value === id) {
    const next = db
      .prepare(`SELECT id FROM workspaces ORDER BY updated_at DESC LIMIT 1`)
      .get() as { id: string } | undefined;
    if (next) {
      setActiveWorkspace(next.id);
    } else {
      db.prepare(`DELETE FROM app_meta WHERE key = 'active_workspace_id'`).run();
    }
  }
}
