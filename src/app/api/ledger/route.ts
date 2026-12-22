import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { getMonthlyLedger } from "@/lib/services/ledger-service";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser();
    const { searchParams } = new URL(request.url);
    const month = searchParams.get("month") || undefined;
    const ledger = await getMonthlyLedger(user.id, month);
    return NextResponse.json(ledger, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
