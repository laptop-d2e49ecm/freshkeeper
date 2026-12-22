import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import {
  createInventoryRecord,
  listInventory,
} from "@/lib/services/inventory-service";

export async function GET(request: Request) {
  try {
    const user = await requireAuthUser();
    const { searchParams } = new URL(request.url);
    const viewParam = searchParams.get("view");
    const view = viewParam === "priority" ? "priority" : "all";
    const data = await listInventory(user.id, view);
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser();
    const body = await parseJsonBody(request);
    const result = await createInventoryRecord(user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
