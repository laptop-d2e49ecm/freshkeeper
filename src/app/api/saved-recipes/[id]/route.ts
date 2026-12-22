import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { deleteSavedRecipe } from "@/lib/services/saved-recipe-service";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthUser();
    const { id } = await context.params;
    const result = await deleteSavedRecipe(user.id, id);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
