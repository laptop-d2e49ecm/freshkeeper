import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";

export async function POST() {
  try {
    await clearSessionCookie();
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
