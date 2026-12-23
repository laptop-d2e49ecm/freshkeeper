import { NextResponse } from "next/server";
import { parseJsonBody } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import { setSessionCookie } from "@/lib/auth";
import { authenticateUser } from "@/lib/services/auth-service";

export async function POST(request: Request) {
  try {
    const body = await parseJsonBody(request);
    const user = await authenticateUser(body);
    const token = await setSessionCookie(user.id);
    return NextResponse.json({ user, token }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
