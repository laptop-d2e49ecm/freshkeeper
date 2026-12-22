import type { PrismaClient } from "@prisma/client";
import { prisma } from "../prisma";
import { getTodayDateString } from "../domain/date";
import { evaluateExpiryStatus } from "../domain/expiry";
import { assertNoFoodSafetyClaims } from "../domain/safety";
import { getEffectiveReminderSetting } from "./inventory-service";
import {
  generateRecipeSuggestions,
  type EligibleInventoryItem,
} from "../recipe/advisor";

/**
 * FR-06-01 / FR-06-02 / FR-06-03 / DC-05 / DC-10：
 * 主动获取菜谱建议：
 * 1. 仅基于本人 status=IN_STOCK 且未超过用户确认期限的食材（排除已用完、已删除、已超期）；
 * 2. 优先考虑临期但未超期的食材；
 * 3. 输出严禁包含食品安全结论措辞；
 * 4. 绝不记录采纳/拒绝状态，绝不扣减或修改任何库存记录。
 */
export async function requestRecipeSuggestions(
  userId: string,
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  const [reminder, inStockRecords] = await Promise.all([
    getEffectiveReminderSetting(userId, db),
    db.inventoryRecord.findMany({
      where: { userId, status: "IN_STOCK" },
      orderBy: [{ createdAt: "desc" }],
    }),
  ]);

  const eligible: EligibleInventoryItem[] = [];
  for (const rec of inStockRecords) {
    const ev = evaluateExpiryStatus(
      rec,
      todayStr,
      reminder.effectiveAdvanceDays
    );
    // BR-11 / BC-09：排除已超过用户确认期限的食材
    if (ev.isExpired) continue;

    eligible.push({
      name: rec.name,
      remainingQty: rec.remainingQty,
      unit: rec.unit,
      isNearExpiry: ev.isNearExpiry,
      daysUntilExpiry: ev.daysUntilExpiry,
    });
  }

  if (eligible.length === 0) {
    return {
      boundaryNotice:
        "基于当前未超期在库食材提供参考，不构成食品安全判断，不会自动扣减库存",
      provider: "local-rule" as const,
      suggestions: [],
      emptyMessage: "当前没有可用的未超期在库食材，无法基于现有库存给出建议",
    };
  }

  const { provider, suggestions } = await generateRecipeSuggestions(eligible);

  // 落库 C-04 RecipeSuggestion + C-05 SuggestionIngredient（严格最小字段，无采纳状态，绝不改动库存）
  const savedSuggestions = await db.$transaction(async (tx) => {
    const created = [];
    for (const s of suggestions) {
      assertNoFoodSafetyClaims(s.description);
      const row = await tx.recipeSuggestion.create({
        data: {
          userId,
          fetchedDate: todayStr,
          description: s.description,
          ingredients: {
            create: s.ingredients.map((ing) => ({
              name: ing.name,
              requiredQty: ing.requiredQty,
              unit: ing.unit,
              needsSupplement: ing.needsSupplement,
              isPriorityNearExpiry: ing.isPriorityNearExpiry,
            })),
          },
        },
        include: {
          ingredients: true,
        },
      });
      created.push(row);
    }
    return created;
  });

  return {
    boundaryNotice:
      "基于当前未超期在库食材提供参考，不构成食品安全判断，不会自动扣减库存",
    provider,
    emptyMessage: null,
    suggestions: savedSuggestions.map((s) => ({
      id: s.id,
      fetchedDate: s.fetchedDate,
      description: s.description,
      existingIngredients: s.ingredients.filter((i) => !i.needsSupplement),
      supplementIngredients: s.ingredients.filter((i) => i.needsSupplement),
      allIngredientsAvailable: s.ingredients.every((i) => !i.needsSupplement),
    })),
  };
}
