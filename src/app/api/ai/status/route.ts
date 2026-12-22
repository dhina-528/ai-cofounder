import { NextResponse } from "next/server";
import { extractByokKeysFromRequest } from "@/lib/ai/byok";
import { getProviderStatus } from "@/lib/ai/providers";

export async function GET(request: Request) {
  return NextResponse.json(getProviderStatus(extractByokKeysFromRequest(request)));
}
