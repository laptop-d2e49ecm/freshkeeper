import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import { recordConsumption } from "@/lib/services/inventory-service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const body = await parseJsonBody(request);
    const result = await recordConsumption(user.id, id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
