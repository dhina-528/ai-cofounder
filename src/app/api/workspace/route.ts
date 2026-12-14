import { NextResponse } from "next/server";
import {
  deleteWorkspace,
  getWorkspaceState,
  listWorkspaces,
  saveWorkspaceState,
  setActiveWorkspace,
} from "@/lib/db/workspace-store";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedId = url.searchParams.get("id");

  const summary = listWorkspaces();
  const targetId = requestedId || summary.activeWorkspaceId;
  const activeState = targetId ? getWorkspaceState(targetId) : null;

  if (requestedId && activeState) {
    setActiveWorkspace(requestedId);
  }

  return NextResponse.json({
    activeWorkspaceId: targetId,
    workspaces: summary.workspaces,
    state: activeState,
  });
}

export async function POST(request: Request) {
  let body: {
    id?: unknown;
    state?: Record<string, unknown>;
    setActive?: unknown;
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body.state || typeof body.state !== "object") {
    return NextResponse.json({ error: "Workspace state object is required." }, { status: 400 });
  }

  const project = (body.state.project ?? {}) as Record<string, unknown>;
  const id =
    typeof body.id === "string" && body.id.trim()
      ? body.id.trim()
      : typeof project.id === "string" && project.id.trim()
      ? project.id.trim()
      : `sp-${Date.now()}`;

  const saved = saveWorkspaceState(id, body.state, body.setActive !== false);
  const summary = listWorkspaces();

  return NextResponse.json({
    saved,
    activeWorkspaceId: summary.activeWorkspaceId,
    workspaces: summary.workspaces,
  });
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Workspace id is required." }, { status: 400 });
  }

  deleteWorkspace(id);
  const summary = listWorkspaces();
  const nextState = summary.activeWorkspaceId ? getWorkspaceState(summary.activeWorkspaceId) : null;

  return NextResponse.json({
    deletedId: id,
    activeWorkspaceId: summary.activeWorkspaceId,
    workspaces: summary.workspaces,
    state: nextState,
  });
}
