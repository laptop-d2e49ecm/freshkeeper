import { addDays, diffDays, isValidDateString } from "./date";

/**
 * SRS A-01 / AN-02 Q-20-06 设计假设：
 * 用户尚未主动设定提醒天数时的统一默认天数（不自动写入 reminder_settings 表，保持 1 : 0..1）
 */
export const DEFAULT_REMINDER_ADVANCE_DAYS = 3;

export type ExpiryMode = "NONE" | "DIRECT_INPUT" | "SHELF_LIFE_CALC";
export type ExpirySource = "DIRECT_INPUT" | "SHELF_LIFE_CALC";

export interface ExpiryInput {
  mode: ExpiryMode;
  expiryDate?: string | null;
  shelfLifeDays?: number | string | null;
  confirmCalculatedExpiry?: boolean;
  overrideExpiryDate?: string | null;
}

export interface ResolvedExpiryFields {
  expiryDate: string | null;
  expirySource: ExpirySource | null;
  shelfLifeDays: number | null;
  isExpiryConfirmed: boolean | null;
  warningMessage?: string;
}

/**
 * 严格实现 FR-02-02 / FR-02-03 / DC-03 / DC-04 的期限录入四路径规则
 */
export function resolveExpiryInput(
  purchaseDate: string,
  input?: ExpiryInput | null
): ResolvedExpiryFields {
  if (!input || input.mode === "NONE") {
    return {
      expiryDate: null,
      expirySource: null,
      shelfLifeDays: null,
      isExpiryConfirmed: null,
    };
  }

  if (input.mode === "DIRECT_INPUT") {
    const raw = (input.expiryDate ?? "").trim();
    if (!raw) {
      return {
        expiryDate: null,
        expirySource: null,
        shelfLifeDays: null,
        isExpiryConfirmed: null,
      };
    }
    if (!isValidDateString(raw)) {
      return {
        expiryDate: null,
        expirySource: null,
        shelfLifeDays: null,
        isExpiryConfirmed: null,
        warningMessage: "到期日期格式无效，已仅保存基本信息且不产生期限依据",
      };
    }
    return {
      expiryDate: raw,
      expirySource: "DIRECT_INPUT",
      shelfLifeDays: null,
      isExpiryConfirmed: true,
    };
  }

  // mode === "SHELF_LIFE_CALC"
  // 若用户在核对换算结果时改填了自定义日期（FR-02-03 路径：采用改填日期并废弃原换算结果）
  const overrideRaw = (input.overrideExpiryDate ?? "").trim();
  if (overrideRaw && isValidDateString(overrideRaw)) {
    return {
      expiryDate: overrideRaw,
      expirySource: "DIRECT_INPUT",
      shelfLifeDays: null,
      isExpiryConfirmed: true,
    };
  }

  // 尝试解析保质期天数（支持正整数；无法换算时不阻断建档，且不产生期限依据，对齐 FR-02-02 异常场景）
  const parsedDays =
    typeof input.shelfLifeDays === "number"
      ? input.shelfLifeDays
      : typeof input.shelfLifeDays === "string" &&
          /^\s*\d+\s*$/.test(input.shelfLifeDays)
        ? Number(input.shelfLifeDays.trim())
        : NaN;

  if (!Number.isInteger(parsedDays) || parsedDays <= 0 || parsedDays > 3650) {
    return {
      expiryDate: null,
      expirySource: null,
      shelfLifeDays: null,
      isExpiryConfirmed: null,
      warningMessage: "该保质期无法换算明确到期日，已仅保存基本信息",
    };
  }

  const calculatedDate = addDays(purchaseDate, parsedDays);
  const confirmed = input.confirmCalculatedExpiry === true;

  return {
    expiryDate: calculatedDate,
    expirySource: "SHELF_LIFE_CALC",
    shelfLifeDays: parsedDays,
    isExpiryConfirmed: confirmed,
    ...(confirmed
      ? {}
      : {
          warningMessage:
            "换算到期日期尚未经您确认，食材已入库但不参与需优先处理提醒",
        }),
  };
}

export interface ExpiryLikeRecord {
  status: string;
  expiryDate: string | null;
  expirySource: string | null;
  shelfLifeDays: number | null;
  isExpiryConfirmed: boolean | null;
}

/**
 * DC-04: 仅用户直接填写，或保质期换算且经用户确认的到期日期，才构成有效期限依据
 */
export function hasValidExpiryBasis(record: ExpiryLikeRecord): boolean {
  if (!record.expiryDate || !isValidDateString(record.expiryDate)) {
    return false;
  }
  if (record.expirySource === "DIRECT_INPUT") {
    return record.isExpiryConfirmed !== false;
  }
  if (record.expirySource === "SHELF_LIFE_CALC") {
    return record.isExpiryConfirmed === true;
  }
  return false;
}

export interface EvaluatedExpiryStatus {
  hasValidBasis: boolean;
  isUnconfirmedCalc: boolean;
  isPriority: boolean;
  isNearExpiry: boolean; // 临期且未超期（菜谱优先依据）
  isExpired: boolean; // 已超过确认日期（需优先处理中展示日期已过，但排除出菜谱依据）
  daysUntilExpiry: number | null;
  dateStatusLabel: string;
  basisSummary: string | null;
}

/**
 * FR-04-01 / FR-04-02 / DC-05：仅输出日期事实，严禁出现任何食品安全结论词
 */
export function evaluateExpiryStatus(
  record: ExpiryLikeRecord,
  todayStr: string,
  effectiveAdvanceDays: number
): EvaluatedExpiryStatus {
  const isUnconfirmedCalc =
    record.expirySource === "SHELF_LIFE_CALC" &&
    record.isExpiryConfirmed === false &&
    Boolean(record.expiryDate);

  if (!hasValidExpiryBasis(record) || !record.expiryDate) {
    return {
      hasValidBasis: false,
      isUnconfirmedCalc,
      isPriority: false,
      isNearExpiry: false,
      isExpired: false,
      daysUntilExpiry: null,
      dateStatusLabel: isUnconfirmedCalc
        ? "换算日期未确认（不参与提醒）"
        : "未设置期限",
      basisSummary: null,
    };
  }

  const daysUntilExpiry = diffDays(todayStr, record.expiryDate);
  const isExpired = daysUntilExpiry < 0;
  const isNearExpiry =
    daysUntilExpiry >= 0 && daysUntilExpiry <= effectiveAdvanceDays;
  const isPriority = record.status === "IN_STOCK" && (isExpired || isNearExpiry);

  let dateStatusLabel: string;
  if (isExpired) {
    dateStatusLabel = `已超过确认日期 ${Math.abs(daysUntilExpiry)} 天`;
  } else if (daysUntilExpiry === 0) {
    dateStatusLabel = "今日到达确认日期";
  } else if (isNearExpiry) {
    dateStatusLabel = `距确认日期剩 ${daysUntilExpiry} 天`;
  } else {
    dateStatusLabel = `确认到期日：${record.expiryDate}`;
  }

  const sourceText =
    record.expirySource === "SHELF_LIFE_CALC"
      ? `由保质期（${record.shelfLifeDays ?? ""}天）换算并经本人确认`
      : "本人直接填写或修正";

  return {
    hasValidBasis: true,
    isUnconfirmedCalc: false,
    isPriority,
    isNearExpiry,
    isExpired,
    daysUntilExpiry,
    dateStatusLabel,
    basisSummary: `依据${sourceText}的到期日期：${record.expiryDate}（仅反映日期事实）`,
  };
}
