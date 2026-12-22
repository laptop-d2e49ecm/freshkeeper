import { NextResponse } from "next/server";
import { parseJsonBody } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import { setSessionCookie } from "@/lib/auth";
import { registerUser } from "@/lib/services/auth-service";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const user = await registerUser(body);
    await setSessionCookie(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
