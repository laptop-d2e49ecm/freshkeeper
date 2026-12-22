import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError } from "../errors";
import { getTodayDateString, isValidDateString } from "../domain/date";
import {
  DEFAULT_REMINDER_ADVANCE_DAYS,
  evaluateExpiryStatus,
  resolveExpiryInput,
  type ExpiryMode,
} from "../domain/expiry";

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export const createInventorySchema = z
  .object({
    name: z
      .string({ required_error: "请填写食材名称" })
      .trim()
      .min(1, "请填写食材名称")
      .max(60, "食材名称最多 60 个字"),
    purchasedQty: z
      .number({
        required_error: "请填写购入数量",
        invalid_type_error: "购入数量必须为数字",
      })
      .finite("购入数量必须为有效数字")
      .positive("购入数量必须大于 0"),
    unit: z
      .string({ required_error: "请填写计量单位" })
      .trim()
      .min(1, "请填写计量单位")
      .max(16, "单位最多 16 个字"),
    purchaseDate: z
      .string({ required_error: "请填写购买日期" })
      .refine(isValidDateString, "购买日期格式应为 YYYY-MM-DD"),
    expiryMode: z
      .enum(["NONE", "DIRECT_INPUT", "SHELF_LIFE_CALC"])
      .optional()
      .default("NONE"),
    expiryDate: z.string().nullable().optional(),
    shelfLifeDays: z.union([z.number(), z.string()]).nullable().optional(),
    confirmCalculatedExpiry: z.boolean().optional(),
    overrideExpiryDate: z.string().nullable().optional(),
    purchasePrice: z
      .number({ invalid_type_error: "购入金额必须为数字" })
      .finite("购入金额必须为有效数字")
      .min(0, "购入金额不能为负数")
      .max(100_000, "购入金额超出合理范围")
      .nullable()
      .optional(),
  })
  .strict();

export const updateInventorySchema = z
  .object({
    remainingQty: z
      .number({ invalid_type_error: "剩余数量必须为数字" })
      .finite("剩余数量必须为有效数字")
      .min(0, "剩余数量不能为负数")
      .optional(),
    expiryAction: z
      .enum(["KEEP", "SET_DIRECT", "CONFIRM_EXISTING", "CLEAR"])
      .optional()
      .default("KEEP"),
    expiryDate: z.string().nullable().optional(),
  })
  .strict();

export const CONSUMPTION_REASONS = [
  "COOKING",
  "DIRECT_EAT",
  "GIFT",
  "DISCARD",
] as const;

export type ConsumptionReason = (typeof CONSUMPTION_REASONS)[number];

export const CONSUMPTION_REASON_LABELS: Record<ConsumptionReason, string> = {
  COOKING: "烹饪取用",
  DIRECT_EAT: "直接食用",
  GIFT: "赠送",
  DISCARD: "丢弃",
};

export const consumeInventorySchema = z
  .object({
    consumedQty: z
      .number({
        required_error: "请填写消耗数量",
        invalid_type_error: "消耗数量必须为数字",
      })
      .finite("消耗数量必须为有效数字")
      .positive("消耗数量必须大于 0"),
    reason: z.enum(CONSUMPTION_REASONS, {
      errorMap: () => ({
        message: "请选择消耗情形（烹饪取用 / 直接食用 / 赠送 / 丢弃）",
      }),
    }),
    consumedDate: z
      .string()
      .refine(isValidDateString, "消耗日期格式应为 YYYY-MM-DD")
      .optional(),
  })
  .strict();

export const reminderSettingSchema = z
  .object({
    advanceDays: z
      .number({
        required_error: "请填写提前提醒天数",
        invalid_type_error: "提前提醒天数必须为整数",
      })
      .int("提前提醒天数必须为正整数")
      .min(1, "提前提醒天数至少为 1 天")
      .max(365, "提前提醒天数不能超过 365 天"),
  })
  .strict();

export async function getEffectiveReminderSetting(
  userId: string,
  db: PrismaClient = prisma
) {
  const setting = await db.reminderSetting.findUnique({
    where: { userId },
    select: { advanceDays: true, updatedAt: true },
  });

  if (!setting) {
    // DC-06: 未设定时不自动创建记录，按 A-01 设计假设默认天数生效
    return {
      isConfigured: false,
      advanceDays: null as number | null,
      effectiveAdvanceDays: DEFAULT_REMINDER_ADVANCE_DAYS,
      statusNote: `当前尚未设定，暂按统一默认规则（提前 ${DEFAULT_REMINDER_ADVANCE_DAYS} 天）生效`,
    };
  }

  return {
    isConfigured: true,
    advanceDays: setting.advanceDays,
    effectiveAdvanceDays: setting.advanceDays,
    statusNote: `当前已设定：提前 ${setting.advanceDays} 天进入需优先处理`,
  };
}

export async function saveReminderSetting(
  userId: string,
  rawInput: unknown,
  db: PrismaClient = prisma
) {
  const { advanceDays } = reminderSettingSchema.parse(rawInput);

  await db.reminderSetting.upsert({
    where: { userId },
    update: { advanceDays },
    create: { userId, advanceDays },
  });

  return getEffectiveReminderSetting(userId, db);
}

/**
 * FR-02-01 / FR-02-02 / FR-02-03：以独立批次创建「在库」库存记录（DC-01~DC-04）
 */
export async function createInventoryRecord(
  userId: string,
  rawInput: unknown,
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  const parsed = createInventorySchema.parse(rawInput);
  const resolvedExpiry = resolveExpiryInput(parsed.purchaseDate, {
    mode: parsed.expiryMode as ExpiryMode,
    expiryDate: parsed.expiryDate,
    shelfLifeDays: parsed.shelfLifeDays,
    confirmCalculatedExpiry: parsed.confirmCalculatedExpiry,
    overrideExpiryDate: parsed.overrideExpiryDate,
  });

  const qty = roundQty(parsed.purchasedQty);
  const purchasePrice =
    parsed.purchasePrice !== undefined && parsed.purchasePrice !== null
      ? Math.round(parsed.purchasePrice * 100) / 100
      : null;
  const record = await db.inventoryRecord.create({
    data: {
      userId,
      name: parsed.name,
      purchasePrice,
      purchasedQty: qty,
      remainingQty: qty,
      unit: parsed.unit,
      purchaseDate: parsed.purchaseDate,
      status: "IN_STOCK",
      expiryDate: resolvedExpiry.expiryDate,
      expirySource: resolvedExpiry.expirySource,
      shelfLifeDays: resolvedExpiry.shelfLifeDays,
      isExpiryConfirmed: resolvedExpiry.isExpiryConfirmed,
    },
  });

  const reminder = await getEffectiveReminderSetting(userId, db);
  return {
    item: {
      ...record,
      expiryEvaluation: evaluateExpiryStatus(
        record,
        todayStr,
        reminder.effectiveAdvanceDays
      ),
    },
    warningMessage: resolvedExpiry.warningMessage ?? null,
  };
}

/**
 * FR-03-01 / FR-04-01 / FR-04-02：查询本人「在库」列表或「需优先处理」列表
 */
export async function listInventory(
  userId: string,
  view: "all" | "priority" = "all",
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  const [reminder, records] = await Promise.all([
    getEffectiveReminderSetting(userId, db),
    db.inventoryRecord.findMany({
      where: { userId, status: "IN_STOCK" },
      orderBy: [{ createdAt: "desc" }],
    }),
  ]);

  const enriched = records.map((rec) => ({
    ...rec,
    expiryEvaluation: evaluateExpiryStatus(
      rec,
      todayStr,
      reminder.effectiveAdvanceDays
    ),
  }));

  if (view === "priority") {
    const priorityItems = enriched
      .filter((item) => item.expiryEvaluation.isPriority)
      .sort((a, b) => {
        const da = a.expiryEvaluation.daysUntilExpiry ?? 99999;
        const dbVal = b.expiryEvaluation.daysUntilExpiry ?? 99999;
        return da - dbVal;
      });

    return {
      view,
      reminderSetting: reminder,
      safetyBoundaryNotice: "日期状态仅供参考，是否需要处理请结合实物自行判断",
      items: priorityItems,
      emptyMessage:
        priorityItems.length === 0 ? "当前没有需要优先处理的食材" : null,
    };
  }

  return {
    view,
    reminderSetting: reminder,
    items: enriched,
    emptyMessage: enriched.length === 0 ? "当前没有在库食材" : null,
  };
}

/**
 * FR-07-02：查看库存概览（仅汇总当前在库，不计已用完/已删除，不承担营养分析）
 */
export async function getInventoryOverview(
  userId: string,
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  const [reminder, inStockRecords] = await Promise.all([
    getEffectiveReminderSetting(userId, db),
    db.inventoryRecord.findMany({
      where: { userId, status: "IN_STOCK" },
      select: {
        id: true,
        status: true,
        expiryDate: true,
        expirySource: true,
        shelfLifeDays: true,
        isExpiryConfirmed: true,
      },
    }),
  ]);

  let priorityCount = 0;
  let expiredCount = 0;
  let nearExpiryCount = 0;

  for (const rec of inStockRecords) {
    const ev = evaluateExpiryStatus(
      rec,
      todayStr,
      reminder.effectiveAdvanceDays
    );
    if (ev.isPriority) {
      priorityCount += 1;
      if (ev.isExpired) expiredCount += 1;
      else if (ev.isNearExpiry) nearExpiryCount += 1;
    }
  }

  return {
    inStockCount: inStockRecords.length,
    priorityCount,
    nearExpiryCount,
    expiredCount,
    hasPriorityItems: priorityCount > 0,
    reminderSetting: reminder,
    emptyMessage: inStockRecords.length === 0 ? "当前没有在库食材" : null,
  };
}

/**
 * FR-03-02 / FR-02-03：修正剩余数量或修正/补充/确认到期日期
 * 若将剩余数量修正为 0，则自动置为 DEPLETED 移出在库，同时完整保留历史消耗记录
 */
export async function updateInventoryRecord(
  userId: string,
  recordId: string,
  rawInput: unknown,
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  const parsed = updateInventorySchema.parse(rawInput);

  const existing = await db.inventoryRecord.findFirst({
    where: { id: recordId, userId },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "未找到对应的食材记录");
  }

  const updateData: {
    remainingQty?: number;
    status?: string;
    expiryDate?: string | null;
    expirySource?: string | null;
    shelfLifeDays?: number | null;
    isExpiryConfirmed?: boolean | null;
  } = {};

  if (parsed.remainingQty !== undefined) {
    const nextQty = roundQty(parsed.remainingQty);
    updateData.remainingQty = nextQty;
    updateData.status = nextQty === 0 ? "DEPLETED" : "IN_STOCK";
  }

  if (parsed.expiryAction === "SET_DIRECT") {
    const rawDate = (parsed.expiryDate ?? "").trim();
    if (!isValidDateString(rawDate)) {
      throw new AppError(
        400,
        "INVALID_EXPIRY_DATE",
        "请填写有效的到期日期（YYYY-MM-DD）"
      );
    }
    updateData.expiryDate = rawDate;
    updateData.expirySource = "DIRECT_INPUT";
    updateData.shelfLifeDays = null;
    updateData.isExpiryConfirmed = true;
  } else if (parsed.expiryAction === "CONFIRM_EXISTING") {
    if (!existing.expiryDate || existing.expirySource !== "SHELF_LIFE_CALC") {
      throw new AppError(
        400,
        "NO_CALCULATED_EXPIRY",
        "当前记录没有待确认的换算到期日期"
      );
    }
    updateData.isExpiryConfirmed = true;
  } else if (parsed.expiryAction === "CLEAR") {
    updateData.expiryDate = null;
    updateData.expirySource = null;
    updateData.shelfLifeDays = null;
    updateData.isExpiryConfirmed = null;
  }

  const updated = await db.inventoryRecord.update({
    where: { id: existing.id },
    data: updateData,
  });

  const reminder = await getEffectiveReminderSetting(userId, db);
  return {
    item: {
      ...updated,
      expiryEvaluation: evaluateExpiryStatus(
        updated,
        todayStr,
        reminder.effectiveAdvanceDays
      ),
    },
  };
}

/**
 * FR-03-03 / DC-08 / DC-09 / D-06：物理删除不再需要的库存记录
 * 绝不记为消耗；不删除任何历史消耗记录（外键 ON DELETE SET NULL）
 */
export async function deleteInventoryRecord(
  userId: string,
  recordId: string,
  db: PrismaClient = prisma
) {
  const existing = await db.inventoryRecord.findFirst({
    where: { id: recordId, userId },
    select: { id: true, name: true },
  });
  if (!existing) {
    throw new AppError(404, "NOT_FOUND", "未找到对应的食材记录");
  }

  await db.inventoryRecord.delete({
    where: { id: existing.id },
  });

  return {
    deletedId: existing.id,
    message: "已移出当前在库，未计为消耗，历史消耗记录已完整保留",
  };
}

/**
 * FR-05-01 / DC-07 / DC-08 / DC-09：事务内独立保存消耗记录并扣减库存余量
 */
export async function recordConsumption(
  userId: string,
  recordId: string,
  rawInput: unknown,
  todayStr: string = getTodayDateString(),
  db: PrismaClient = prisma
) {
  const parsed = consumeInventorySchema.parse(rawInput);
  const consumedDate = parsed.consumedDate ?? todayStr;
  const consumeAmount = roundQty(parsed.consumedQty);

  const result = await db.$transaction(async (tx) => {
    const existing = await tx.inventoryRecord.findFirst({
      where: { id: recordId, userId },
    });

    if (!existing) {
      throw new AppError(404, "NOT_FOUND", "未找到对应的食材记录");
    }

    if (existing.status !== "IN_STOCK" || existing.remainingQty <= 0) {
      throw new AppError(
        409,
        "ALREADY_DEPLETED",
        "该批次食材已用完并离开当前在库，无法继续记录消耗"
      );
    }

    if (consumeAmount > existing.remainingQty) {
      throw new AppError(
        400,
        "EXCEEDS_REMAINING",
        `消耗数量不能大于当前剩余数量（当前剩余 ${existing.remainingQty} ${existing.unit}），请先核对并修正库存`,
        {
          remainingQty: existing.remainingQty,
          unit: existing.unit,
        }
      );
    }

    const estimatedCost =
      typeof existing.purchasePrice === "number" &&
      existing.purchasePrice > 0 &&
      existing.purchasedQty > 0
        ? Math.round(
            existing.purchasePrice *
              (consumeAmount / existing.purchasedQty) *
              100
          ) / 100
        : null;

    const consumption = await tx.consumptionRecord.create({
      data: {
        userId,
        inventoryRecordId: existing.id,
        ingredientName: existing.name,
        consumedQty: consumeAmount,
        unit: existing.unit,
        consumedDate,
        reason: parsed.reason,
        estimatedCost,
      },
    });

    const nextRemaining = roundQty(existing.remainingQty - consumeAmount);
    const isNowDepleted = nextRemaining <= 0;

    const updatedInventory = await tx.inventoryRecord.update({
      where: { id: existing.id },
      data: {
        remainingQty: isNowDepleted ? 0 : nextRemaining,
        status: isNowDepleted ? "DEPLETED" : "IN_STOCK",
      },
    });

    return {
      consumption,
      inventory: updatedInventory,
      isNowDepleted,
    };
  });

  return {
    ...result,
    message: result.isNowDepleted
      ? `已记录消耗，该批次「${result.inventory.name}」已用完离库，消耗记录已保留`
      : `已记录消耗，当前剩余 ${result.inventory.remainingQty} ${result.inventory.unit}`,
  };
}

/**
 * FR-05-02 / FR-07-01 / DC-09 / DC-11：查看本人已记录消耗明细（含时间段筛选）
 */
export async function listConsumptions(
  userId: string,
  filter?: { startDate?: string | null; endDate?: string | null },
  db: PrismaClient = prisma
) {
  const startDate = filter?.startDate?.trim() || null;
  const endDate = filter?.endDate?.trim() || null;

  if (startDate && !isValidDateString(startDate)) {
    throw new AppError(400, "INVALID_DATE_RANGE", "开始日期格式应为 YYYY-MM-DD");
  }
  if (endDate && !isValidDateString(endDate)) {
    throw new AppError(400, "INVALID_DATE_RANGE", "结束日期格式应为 YYYY-MM-DD");
  }
  if (startDate && endDate && startDate > endDate) {
    throw new AppError(400, "INVALID_DATE_RANGE", "开始日期不能晚于结束日期");
  }

  const dateFilter: { gte?: string; lte?: string } = {};
  if (startDate) dateFilter.gte = startDate;
  if (endDate) dateFilter.lte = endDate;

  const records = await db.consumptionRecord.findMany({
    where: {
      userId,
      ...(startDate || endDate ? { consumedDate: dateFilter } : {}),
    },
    orderBy: [{ consumedDate: "desc" }, { createdAt: "desc" }],
  });

  const isFiltered = Boolean(startDate || endDate);

  return {
    scopeNotice: "以下仅反映您已记录的消耗，不代表真实发生的全部使用",
    startDate,
    endDate,
    items: records.map((r) => ({
      ...r,
      reasonLabel:
        CONSUMPTION_REASON_LABELS[r.reason as ConsumptionReason] ?? r.reason,
    })),
    emptyMessage:
      records.length === 0
        ? isFiltered
          ? "该时间段内没有已记录的消耗"
          : "当前还没有消耗记录"
        : null,
  };
}
