import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { getInventoryOverview } from "@/lib/services/inventory-service";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const overview = await getInventoryOverview(user.id);
    return NextResponse.json(overview, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
