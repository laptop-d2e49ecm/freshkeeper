import type { PrismaClient } from "@prisma/client";
import { prisma } from "../prisma";
import { AppError } from "../errors";
import { addDays, getTodayDateString, isValidDateString } from "../domain/date";

export interface BatchInventoryItemInput {
  name: string;
  purchasedQty: number;
  unit: string;
  purchaseDate?: string;
  purchasePrice?: number | null;
  shelfLifeDays?: number | null;
  confirmCalculatedExpiry?: boolean;
}

export interface MonthlyLedgerDTO {
  month: string;
  totalSpent: number;
  consumedValue: number;
  wastedValue: number;
  itemCount: number;
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function batchCreateInventory(
  userId: string,
  items: BatchInventoryItemInput[],
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError(400, "EMPTY_BATCH", "请至少选择 1 项食材后再入库");
  }
  if (items.length > 30) {
    throw new AppError(400, "BATCH_TOO_LARGE", "单次最多批量入库 30 项食材");
  }

  const normalized = items.map((item, idx) => {
    const name = item.name?.trim() ?? "";
    const unit = item.unit?.trim() ?? "";
    const qty = Number(item.purchasedQty);
    const purchaseDate = (item.purchaseDate ?? todayStr).trim();

    if (!name) {
      throw new AppError(400, "INVALID_ITEM", `第 ${idx + 1} 项缺少食材名称`);
    }
    if (!unit) {
      throw new AppError(400, "INVALID_ITEM", `「${name}」缺少计量单位`);
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new AppError(400, "INVALID_ITEM", `「${name}」的数量必须大于 0`);
    }
    if (!isValidDateString(purchaseDate)) {
      throw new AppError(400, "INVALID_DATE", `「${name}」的购买日期格式无效`);
    }

    let purchasePrice: number | null = null;
    if (item.purchasePrice !== undefined && item.purchasePrice !== null) {
      const price = Number(item.purchasePrice);
      if (!Number.isFinite(price) || price < 0 || price > 100_000) {
        throw new AppError(
          400,
          "INVALID_PRICE",
          `「${name}」的金额不能为负数或超出合理范围`
        );
      }
      purchasePrice = roundMoney(price);
    }

    let expiryDate: string | null = null;
    let expirySource: string | null = null;
    let shelfLifeDays: number | null = null;
    let isExpiryConfirmed: boolean | null = null;

    if (
      item.shelfLifeDays !== undefined &&
      item.shelfLifeDays !== null &&
      Number.isInteger(Number(item.shelfLifeDays)) &&
      Number(item.shelfLifeDays) > 0
    ) {
      shelfLifeDays = Number(item.shelfLifeDays);
      expiryDate = addDays(purchaseDate, shelfLifeDays);
      expirySource = "SHELF_LIFE_CALC";
      isExpiryConfirmed = Boolean(item.confirmCalculatedExpiry);
    }

    return {
      userId,
      name: name.slice(0, 40),
      purchasedQty: Math.round(qty * 100) / 100,
      remainingQty: Math.round(qty * 100) / 100,
      unit: unit.slice(0, 12),
      purchaseDate,
      status: "IN_STOCK",
      expiryDate,
      expirySource,
      shelfLifeDays,
      isExpiryConfirmed,
      purchasePrice,
    };
  });

  // 原子事务：全部校验通过才一起落库（每项独立批次，对齐 DC-02）
  const created = await db.$transaction(async (tx) => {
    const rows = [];
    for (const data of normalized) {
      const row = await tx.inventoryRecord.create({ data });
      rows.push(row);
    }
    return rows;
  });

  return {
    count: created.length,
    items: created,
  };
}

export async function getMonthlyLedger(
  userId: string,
  monthPrefix: string = getTodayDateString().slice(0, 7),
  db: PrismaClient = prisma
): Promise<MonthlyLedgerDTO> {
  const [purchases, consumptions] = await Promise.all([
    db.inventoryRecord.findMany({
      where: {
        userId,
        purchaseDate: { startsWith: monthPrefix },
      },
      select: { purchasePrice: true },
    }),
    db.consumptionRecord.findMany({
      where: {
        userId,
        consumedDate: { startsWith: monthPrefix },
      },
      select: { reason: true, estimatedCost: true },
    }),
  ]);

  let totalSpent = 0;
  for (const p of purchases) {
    if (typeof p.purchasePrice === "number" && p.purchasePrice > 0) {
      totalSpent += p.purchasePrice;
    }
  }

  let consumedValue = 0;
  let wastedValue = 0;
  for (const c of consumptions) {
    if (typeof c.estimatedCost === "number" && c.estimatedCost > 0) {
      if (c.reason === "DISCARD") {
        wastedValue += c.estimatedCost;
      } else {
        consumedValue += c.estimatedCost;
      }
    }
  }

  return {
    month: monthPrefix,
    totalSpent: roundMoney(totalSpent),
    consumedValue: roundMoney(consumedValue),
    wastedValue: roundMoney(wastedValue),
    itemCount: purchases.length,
  };
}
