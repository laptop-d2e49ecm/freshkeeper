import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import {
  deleteInventoryRecord,
  updateInventoryRecord,
} from "@/lib/services/inventory-service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const result = await updateInventoryRecord(user.id, id, body);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const result = await deleteInventoryRecord(user.id, id);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
