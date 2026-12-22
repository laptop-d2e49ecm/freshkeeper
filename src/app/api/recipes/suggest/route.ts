import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { toErrorResponse } from "@/lib/errors";
import { requestRecipeSuggestions } from "@/lib/services/recipe-service";

export async function POST() {
  try {
    const user = await requireAuthUser();
    const result = await requestRecipeSuggestions(user.id);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
