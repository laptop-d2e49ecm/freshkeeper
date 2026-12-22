import type { PrismaClient } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../errors";
import { getTodayDateString } from "../domain/date";
import { evaluateExpiryStatus } from "../domain/expiry";
import { assertNoFoodSafetyClaims } from "../domain/safety";
import { getEffectiveReminderSetting } from "./inventory-service";
import {
  detectPlatform,
  validateHttpUrl,
  type RecipePlatform,
} from "../recipe/link-parser";

export interface CreateSavedRecipeInput {
  title: string;
  sourceUrl?: string;
  platform?: RecipePlatform;
  coverImage?: string | null;
  cookMinutes?: number | null;
  difficulty?: string | null;
  ingredients: string[];
  steps?: string[];
  note?: string | null;
}

export interface IngredientMatchItem {
  name: string;
  inStock: boolean;
  isPriorityNearExpiry: boolean;
  matchedInventoryName: string | null;
}

export interface SavedRecipeDTO {
  id: string;
  title: string;
  sourceUrl: string;
  platform: RecipePlatform;
  coverImage: string | null;
  cookMinutes: number | null;
  difficulty: string | null;
  steps: string[];
  note: string | null;
  createdAt: string;
  ingredientMatches: IngredientMatchItem[];
  matchedCount: number;
  missingCount: number;
  hasNearExpiryMatch: boolean;
}

function normalizeIngredients(raw: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const clean = item.trim();
    if (!clean) continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      result.push(clean.slice(0, 24));
    }
  }
  return result.slice(0, 15);
}

function validateCoverImage(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("data:image/")
  ) {
    return trimmed;
  }
  throw new AppError(400, "INVALID_COVER_IMAGE", "成品图地址格式不受支持");
}

function ingredientMatchesName(target: string, invName: string): boolean {
  const a = target.trim().toLowerCase();
  const b = invName.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b || b.includes(a) || a.includes(b)) return true;
  if ((a === "番茄" && b.includes("西红柿")) || (a === "西红柿" && b.includes("番茄"))) {
    return true;
  }
  return false;
}

export async function createSavedRecipe(
  userId: string,
  input: CreateSavedRecipeInput,
  db: PrismaClient = prisma
) {
  const title = input.title?.trim() ?? "";
  if (!title) {
    throw new AppError(400, "MISSING_TITLE", "请填写菜谱名称");
  }
  assertNoFoodSafetyClaims(title);
  if (input.note) {
    assertNoFoodSafetyClaims(input.note);
  }

  const rawUrl = input.sourceUrl?.trim() ?? "";
  const coverImage = validateCoverImage(input.coverImage);
  const validUrl = rawUrl
    ? validateHttpUrl(rawUrl)
    : coverImage
    ? ""
    : validateHttpUrl(rawUrl);
  const platform: RecipePlatform =
    input.platform ?? (validUrl ? detectPlatform(validUrl) : "OTHER");
  const ingredients = normalizeIngredients(input.ingredients ?? []);
  const steps = (input.steps ?? [])
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 15);
  for (const s of steps) {
    assertNoFoodSafetyClaims(s);
  }
  const difficulty = input.difficulty?.trim().slice(0, 12) || null;

  let cookMinutes: number | null = null;
  if (input.cookMinutes !== undefined && input.cookMinutes !== null) {
    const mins = Number(input.cookMinutes);
    if (!Number.isInteger(mins) || mins <= 0 || mins > 600) {
      throw new AppError(400, "INVALID_COOK_MINUTES", "预计耗时需为 1–600 的整数分钟");
    }
    cookMinutes = mins;
  }

  const created = await db.savedRecipe.create({
    data: {
      userId,
      title: title.slice(0, 60),
      sourceUrl: validUrl,
      platform,
      coverImage,
      cookMinutes,
      difficulty,
      ingredientsJson: JSON.stringify(ingredients),
      stepsJson: steps.length > 0 ? JSON.stringify(steps) : null,
      note: input.note?.trim().slice(0, 200) || null,
    },
  });

  return created;
}

export async function listSavedRecipes(
  userId: string,
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
): Promise<SavedRecipeDTO[]> {
  const [reminder, inStockRecords, savedRows] = await Promise.all([
    getEffectiveReminderSetting(userId, db),
    db.inventoryRecord.findMany({
      where: { userId, status: "IN_STOCK" },
    }),
    db.savedRecipe.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }],
    }),
  ]);

  // 仅保留在库且未超期的有效食材（严格对齐 BR-11 / FR-V21-03）
  const activeStock: Array<{ name: string; isNearExpiry: boolean }> = [];
  for (const rec of inStockRecords) {
    const ev = evaluateExpiryStatus(
      rec,
      todayStr,
      reminder.effectiveAdvanceDays
    );
    if (ev.isExpired) continue;
    activeStock.push({
      name: rec.name,
      isNearExpiry: ev.isNearExpiry,
    });
  }

  return savedRows.map((row) => {
    let ingredients: string[] = [];
    try {
      const parsed = JSON.parse(row.ingredientsJson);
      if (Array.isArray(parsed)) {
        ingredients = parsed.filter((x): x is string => typeof x === "string");
      }
    } catch {
      ingredients = [];
    }

    const ingredientMatches: IngredientMatchItem[] = ingredients.map((name) => {
      const matches = activeStock.filter((st) =>
        ingredientMatchesName(name, st.name)
      );
      if (matches.length === 0) {
        return {
          name,
          inStock: false,
          isPriorityNearExpiry: false,
          matchedInventoryName: null,
        };
      }
      const near = matches.find((m) => m.isNearExpiry);
      return {
        name,
        inStock: true,
        isPriorityNearExpiry: Boolean(near),
        matchedInventoryName: (near ?? matches[0]).name,
      };
    });

    const matchedCount = ingredientMatches.filter((m) => m.inStock).length;
    const missingCount = ingredientMatches.length - matchedCount;
    const hasNearExpiryMatch = ingredientMatches.some(
      (m) => m.isPriorityNearExpiry
    );

    let steps: string[] = [];
    if (row.stepsJson) {
      try {
        const parsedSteps = JSON.parse(row.stepsJson);
        if (Array.isArray(parsedSteps)) {
          steps = parsedSteps.filter((x): x is string => typeof x === "string");
        }
      } catch {
        steps = [];
      }
    }

    return {
      id: row.id,
      title: row.title,
      sourceUrl: row.sourceUrl,
      platform: (row.platform as RecipePlatform) || "OTHER",
      coverImage: row.coverImage,
      cookMinutes: row.cookMinutes,
      difficulty: row.difficulty ?? null,
      steps,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
      ingredientMatches,
      matchedCount,
      missingCount,
      hasNearExpiryMatch,
    };
  });
}

export async function deleteSavedRecipe(
  userId: string,
  recipeId: string,
  db: PrismaClient = prisma
) {
  const existing = await db.savedRecipe.findFirst({
    where: { id: recipeId, userId },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "未找到该私房菜谱或无权操作");
  }
  await db.savedRecipe.delete({
    where: { id: existing.id },
  });
  return { deletedId: existing.id };
}
