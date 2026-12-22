import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthUser } from "@/lib/auth";
import { AppError, toErrorResponse } from "@/lib/errors";
import { parseJsonBody } from "@/lib/http";
import {
  createSavedRecipe,
  listSavedRecipes,
} from "@/lib/services/saved-recipe-service";

const createSavedRecipeSchema = z
  .object({
    title: z.string().trim().min(1, "请填写菜谱名称").max(60),
    sourceUrl: z.string().trim().max(500).optional(),
    platform: z.enum(["DOUYIN", "XIAOHONGSHU", "OTHER"]).optional(),
    coverImage: z.string().max(1_500_000).nullable().optional(),
    cookMinutes: z.number().int().min(1).max(600).nullable().optional(),
    difficulty: z.string().trim().max(12).nullable().optional(),
    ingredients: z.array(z.string().trim().min(1).max(24)).max(15).default([]),
    steps: z.array(z.string().trim().min(1).max(200)).max(15).optional(),
    note: z.string().max(200).nullable().optional(),
  })
  .strict();

export async function GET() {
  try {
    const user = await requireAuthUser();
    const items = await listSavedRecipes(user.id);
    return NextResponse.json({ items }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser();
    const body = await parseJsonBody(request);
    const parsed = createSavedRecipeSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "私房菜谱参数格式不正确"
      );
    }
    const created = await createSavedRecipe(user.id, parsed.data);
    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
