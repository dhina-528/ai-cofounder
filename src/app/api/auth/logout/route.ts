import { NextResponse } from "next/server";
import { destroyCurrentSession, getCurrentUser } from "@/lib/auth/session";
import { recordAuditEvent } from "@/lib/security/audit";

export async function POST() {
  const user = await getCurrentUser();
  await destroyCurrentSession();
  if (user) {
    await recordAuditEvent({
      userId: user.id,
      action: "auth.logout",
      entityType: "User",
      entityId: user.id,
    });
  }
  return NextResponse.json({ ok: true });
}
