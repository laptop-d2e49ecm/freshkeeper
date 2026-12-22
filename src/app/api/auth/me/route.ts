import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireAuthUser();
    return NextResponse.json({ user }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
