import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { listConsumptions } from "@/lib/services/inventory-service";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser();
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const data = await listConsumptions(user.id, { startDate, endDate });
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
