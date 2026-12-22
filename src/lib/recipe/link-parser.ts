import { AppError } from "../errors";

export type RecipePlatform = "DOUYIN" | "XIAOHONGSHU" | "OTHER";

export interface ParsedShareResult {
  platform: RecipePlatform;
  sourceUrl: string | null;
  suggestedTitle: string;
  suggestedIngredients: string[];
}

const URL_REGEX = /https?:\/\/[^\s\u4e00-\u9fa5"'<>]+/i;

const COMMON_INGREDIENTS = [
  "番茄",
  "西红柿",
  "鸡蛋",
  "肥牛",
  "牛肉",
  "猪肉",
  "五花肉",
  "鸡胸肉",
  "鸡翅",
  "鸡肉",
  "虾仁",
  "大虾",
  "鱼",
  "豆腐",
  "菠菜",
  "西兰花",
  "青菜",
  "生菜",
  "白菜",
  "黄瓜",
  "土豆",
  "胡萝卜",
  "青椒",
  "香菇",
  "蘑菇",
  "金针菇",
  "洋葱",
  "面条",
  "米饭",
  "牛奶",
  "面包",
  "吐司",
  "牛油果",
  "芝士",
  "酸奶",
  "排骨",
  "冬瓜",
  "虾皮",
];

export function detectPlatform(url: string): RecipePlatform {
  const lower = url.toLowerCase();
  if (
    lower.includes("douyin.com") ||
    lower.includes("iesdouyin.com") ||
    lower.includes("tiktok.com")
  ) {
    return "DOUYIN";
  }
  if (lower.includes("xiaohongshu.com") || lower.includes("xhslink.com")) {
    return "XIAOHONGSHU";
  }
  return "OTHER";
}

export function validateHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new AppError(400, "INVALID_URL", "请粘贴有效的视频或菜谱链接");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(
      400,
      "INVALID_URL",
      "链接格式不正确，请输入以 http:// 或 https:// 开头的链接"
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError(
      400,
      "INVALID_URL",
      "仅支持 http:// 或 https:// 协议的菜谱链接"
    );
  }
  return parsed.toString();
}

export function parseRecipeShareText(rawText: string): ParsedShareResult {
  const text = rawText.trim();
  const match = text.match(URL_REGEX);
  const cleanedUrl = match
    ? match[0].replace(/[，。,.;；!！?？)）\]】]+$/, "")
    : null;

  let platform: RecipePlatform = "OTHER";
  if (cleanedUrl) {
    platform = detectPlatform(cleanedUrl);
  } else if (text.includes("抖音")) {
    platform = "DOUYIN";
  } else if (text.includes("小红书")) {
    platform = "XIAOHONGSHU";
  }

  let suggestedTitle = "";
  const bracketMatch =
    text.match(/【([^】]{2,40})】/) ?? text.match(/《([^》]{2,40})》/);
  const bracketCandidate = bracketMatch?.[1]?.trim() ?? "";
  const isAuthorAttribution = /(?:的图文作品|的作品|的视频|的笔记|的合集)$/.test(
    bracketCandidate
  );

  if (bracketCandidate && !isAuthorAttribution) {
    suggestedTitle = bracketCandidate;
  } else {
    let cleaned = text;
    if (cleanedUrl) {
      cleaned = cleaned.replace(cleanedUrl, " ");
    }
    cleaned = cleaned
      .replace(/【[^】]*?(?:的图文作品|的作品|的视频|的笔记|的合集)】/g, " ")
      .replace(/^\d+(\.\d+)?\s+/, "")
      .replace(/\b[A-Za-z0-9@._+-]{1,12}:\/\s*/g, " ")
      .replace(/\b[A-Za-z]@[A-Za-z0-9.]+\b/g, " ")
      .replace(/\b\d{1,2}(?:am|pm)\b/gi, " ")
      .replace(/\b\d{2}\/\d{2}\b/g, " ")
      .replace(/复制打开抖音[^，,。]*/g, " ")
      .replace(/复制本条信息打开小红书[^，,。]*/g, " ")
      .replace(/打开小红书[^，,。]*/g, " ")
      .replace(/打开抖音[^，,。]*/g, " ")
      .replace(/看看/g, " ")
      .replace(/#\S+/g, " ")
      .replace(/\s+/g, " ")
      .replace(/^[，,。.!！?？:：;；\s-]+/, "")
      .replace(/[，,。.!！?？:：;；\s-]+$/, "")
      .replace(/\s+[A-Za-z]{1,3}$/, "")
      .trim();
    suggestedTitle = cleaned.slice(0, 32).trim();
  }

  const suggestedIngredients: string[] = [];
  for (const ing of COMMON_INGREDIENTS) {
    if (text.includes(ing) && !suggestedIngredients.includes(ing)) {
      suggestedIngredients.push(ing);
    }
  }

  return {
    platform,
    sourceUrl: cleanedUrl,
    suggestedTitle,
    suggestedIngredients: suggestedIngredients.slice(0, 8),
  };
}
