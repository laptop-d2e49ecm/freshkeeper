import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthUser } from "@/lib/auth";
import { AppError, toErrorResponse } from "@/lib/errors";
import { parseJsonBody } from "@/lib/http";
import { parseRecipeShareText } from "@/lib/recipe/link-parser";
import { refineShareTextWithLlm } from "@/lib/vision/client";

const parseSchema = z
  .object({
    text: z.string().trim().min(1, "请先粘贴抖音或小红书分享文案").max(2000),
  })
  .strict();

export async function POST(request: Request) {
  try {
    await requireAuthUser();
    const body = await parseJsonBody(request);
    const parsed = parseSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "请粘贴有效的分享文案"
      );
    }
    const result = parseRecipeShareText(parsed.data.text);
    const refined = await refineShareTextWithLlm(parsed.data.text);
    if (refined) {
      result.suggestedTitle = refined.title || result.suggestedTitle;
      const merged = Array.from(
        new Set([...result.suggestedIngredients, ...refined.ingredients])
      ).slice(0, 12);
      result.suggestedIngredients = merged;
    }
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
