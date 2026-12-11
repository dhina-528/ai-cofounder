import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockAuth, mockFindUnique } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockFindUnique: vi.fn(),
}));

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    workspaceMember: {
      findUnique: mockFindUnique,
    },
  },
}));

import {
  getSessionUser,
  requireAuth,
  requireWorkspaceAccess,
} from "@/lib/auth-helpers";

describe("auth-helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getSessionUser", () => {
    it("returns null when there is no active session", async () => {
      mockAuth.mockResolvedValueOnce(null);

      const user = await getSessionUser();
      expect(user).toBeNull();
    });

    it("returns null when session user has no id", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { email: "founder@example.com", name: "Founder" },
      });

      const user = await getSessionUser();
      expect(user).toBeNull();
    });

    it("returns normalized SessionUser when authenticated", async () => {
      mockAuth.mockResolvedValueOnce({
        user: {
          id: "user-123",
          email: "alex@synthetix.ai",
          name: "Alex Vance",
        },
      });

      const user = await getSessionUser();
      expect(user).toEqual({
        id: "user-123",
        email: "alex@synthetix.ai",
        name: "Alex Vance",
      });
    });
  });

  describe("requireAuth", () => {
    it("returns 401 Unauthorized JSON response when unauthenticated", async () => {
      mockAuth.mockResolvedValueOnce(null);

      const result = await requireAuth();
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(401);
        await expect(result.response.json()).resolves.toEqual({
          error: "Unauthorized",
        });
      }
    });

    it("returns ok: true with user when authenticated", async () => {
      mockAuth.mockResolvedValueOnce({
        user: {
          id: "user-1",
          email: "founder@startup.com",
          name: "Founder",
        },
      });

      const result = await requireAuth();
      expect(result).toEqual({
        ok: true,
        user: {
          id: "user-1",
          email: "founder@startup.com",
          name: "Founder",
        },
      });
    });
  });

  describe("requireWorkspaceAccess", () => {
    it("returns 401 and skips membership query when unauthenticated", async () => {
      mockAuth.mockResolvedValueOnce(null);

      const result = await requireWorkspaceAccess("ws-1", "VIEWER");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(401);
        await expect(result.response.json()).resolves.toEqual({
          error: "Unauthorized",
        });
      }
      expect(mockFindUnique).not.toHaveBeenCalled();
    });

    it("returns 403 Forbidden when user is not a member of the workspace (cross-user isolation)", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "user-b", email: "b@example.com", name: "User B" },
      });
      mockFindUnique.mockResolvedValueOnce(null);

      const result = await requireWorkspaceAccess("ws-owned-by-user-a");
      expect(mockFindUnique).toHaveBeenCalledWith({
        where: {
          workspaceId_userId: {
            workspaceId: "ws-owned-by-user-a",
            userId: "user-b",
          },
        },
        select: {
          role: true,
        },
      });

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(403);
        await expect(result.response.json()).resolves.toEqual({
          error: "Forbidden",
        });
      }
    });

    it("returns 403 Forbidden when workspaceId is empty", async () => {
      mockAuth.mockResolvedValueOnce({
        user: { id: "user-1", email: "a@example.com", name: "User A" },
      });

      const result = await requireWorkspaceAccess("   ", "VIEWER");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(403);
      }
      expect(mockFindUnique).not.toHaveBeenCalled();
    });

    it("enforces VIEWER role: allows VIEWER, denies EDITOR and OWNER", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "user-viewer", email: "viewer@example.com", name: "Viewer" },
      });
      mockFindUnique.mockResolvedValue({ role: "VIEWER" });

      const viewerOk = await requireWorkspaceAccess("ws-1", "VIEWER");
      expect(viewerOk).toEqual({
        ok: true,
        user: { id: "user-viewer", email: "viewer@example.com", name: "Viewer" },
        role: "VIEWER",
      });

      const editorDenied = await requireWorkspaceAccess("ws-1", "EDITOR");
      expect(editorDenied.ok).toBe(false);
      if (!editorDenied.ok) {
        expect(editorDenied.response.status).toBe(403);
        await expect(editorDenied.response.json()).resolves.toEqual({
          error: "Forbidden",
        });
      }

      const ownerDenied = await requireWorkspaceAccess("ws-1", "OWNER");
      expect(ownerDenied.ok).toBe(false);
      if (!ownerDenied.ok) {
        expect(ownerDenied.response.status).toBe(403);
      }
    });

    it("enforces EDITOR role: allows VIEWER and EDITOR, denies OWNER", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "user-editor", email: "editor@example.com", name: "Editor" },
      });
      mockFindUnique.mockResolvedValue({ role: "EDITOR" });

      const viewerOk = await requireWorkspaceAccess("ws-1", "VIEWER");
      expect(viewerOk.ok).toBe(true);
      if (viewerOk.ok) {
        expect(viewerOk.role).toBe("EDITOR");
      }

      const editorOk = await requireWorkspaceAccess("ws-1", "EDITOR");
      expect(editorOk.ok).toBe(true);
      if (editorOk.ok) {
        expect(editorOk.role).toBe("EDITOR");
      }

      const ownerDenied = await requireWorkspaceAccess("ws-1", "OWNER");
      expect(ownerDenied.ok).toBe(false);
      if (!ownerDenied.ok) {
        expect(ownerDenied.response.status).toBe(403);
      }
    });

    it("enforces OWNER role: allows VIEWER, EDITOR, and OWNER", async () => {
      mockAuth.mockResolvedValue({
        user: { id: "user-owner", email: "owner@example.com", name: "Owner" },
      });
      mockFindUnique.mockResolvedValue({ role: "OWNER" });

      for (const minRole of ["VIEWER", "EDITOR", "OWNER"] as const) {
        const res = await requireWorkspaceAccess("ws-1", minRole);
        expect(res.ok).toBe(true);
        if (res.ok) {
          expect(res.role).toBe("OWNER");
        }
      }
    });
  });
});
