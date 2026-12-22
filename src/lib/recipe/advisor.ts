import { z } from "zod";
import {
  assertNoFoodSafetyClaims,
  sanitizeFoodSafetyText,
} from "../domain/safety";

/**
 * IF-01 菜谱建议生成能力接口（输入：已严格排除已用完/已删除/已超期后的有效在库食材）
 */
export interface EligibleInventoryItem {
  name: string;
  remainingQty: number;
  unit: string;
  isNearExpiry: boolean;
  daysUntilExpiry: number | null;
}

export interface GeneratedIngredientItem {
  name: string;
  requiredQty: number;
  unit: string;
  needsSupplement: boolean;
  isPriorityNearExpiry: boolean;
}

export interface GeneratedSuggestion {
  description: string;
  ingredients: GeneratedIngredientItem[];
}

interface PantryRecipeTemplate {
  title: string;
  description: string;
  ingredients: Array<{
    name: string;
    aliases: string[];
    qty: number;
    unit: string;
  }>;
}

const PANTRY_TEMPLATES: PantryRecipeTemplate[] = [
  {
    title: "菠菜豆腐家常汤",
    description: "利用现有菠菜与豆腐制作清淡家常热汤，适合独居快手晚餐",
    ingredients: [
      { name: "菠菜", aliases: ["菠菜", "青菜", "油麦菜", "小白菜"], qty: 1, unit: "把" },
      { name: "豆腐", aliases: ["豆腐", "嫩豆腐", "老豆腐", "内酯豆腐"], qty: 1, unit: "盒" },
      { name: "姜片", aliases: ["姜", "生姜", "姜片"], qty: 2, unit: "片" },
    ],
  },
  {
    title: "番茄炒蛋",
    description: "利用现有番茄与鸡蛋制作经典快手番茄炒蛋，操作简单省时",
    ingredients: [
      { name: "番茄", aliases: ["番茄", "西红柿"], qty: 2, unit: "个" },
      { name: "鸡蛋", aliases: ["鸡蛋", "土鸡蛋", "蛋"], qty: 3, unit: "个" },
      { name: "小葱", aliases: ["葱", "小葱", "香葱"], qty: 1, unit: "根" },
    ],
  },
  {
    title: "黄瓜炒鸡蛋",
    description: "利用现有黄瓜与鸡蛋制作清爽小炒，少油快手适合单人一餐",
    ingredients: [
      { name: "黄瓜", aliases: ["黄瓜", "青瓜"], qty: 1, unit: "根" },
      { name: "鸡蛋", aliases: ["鸡蛋", "土鸡蛋", "蛋"], qty: 2, unit: "个" },
      { name: "蒜瓣", aliases: ["蒜", "大蒜", "蒜瓣"], qty: 2, unit: "瓣" },
    ],
  },
  {
    title: "清炒土豆丝",
    description: "利用现有土豆制作家常快手炒土豆丝，可搭配米饭食用",
    ingredients: [
      { name: "土豆", aliases: ["土豆", "马铃薯"], qty: 1, unit: "个" },
      { name: "青椒", aliases: ["青椒", "尖椒", "彩椒"], qty: 1, unit: "个" },
      { name: "蒜瓣", aliases: ["蒜", "大蒜", "蒜瓣"], qty: 2, unit: "瓣" },
    ],
  },
  {
    title: "蒜蓉西兰花",
    description: "利用现有西兰花焯水后蒜蓉快炒，适合独居清爽配菜",
    ingredients: [
      { name: "西兰花", aliases: ["西兰花", "花椰菜", "菜花"], qty: 1, unit: "颗" },
      { name: "蒜瓣", aliases: ["蒜", "大蒜", "蒜瓣"], qty: 3, unit: "瓣" },
    ],
  },
  {
    title: "香菇青菜",
    description: "利用现有香菇与绿叶青菜快炒，清爽下饭且用料精简",
    ingredients: [
      { name: "香菇", aliases: ["香菇", "蘑菇", "口蘑", "平菇"], qty: 6, unit: "朵" },
      { name: "青菜", aliases: ["青菜", "上海青", "油菜", "菠菜", "生菜"], qty: 1, unit: "把" },
      { name: "蒜瓣", aliases: ["蒜", "大蒜", "蒜瓣"], qty: 2, unit: "瓣" },
    ],
  },
  {
    title: "番茄鸡蛋面",
    description: "利用现有番茄、鸡蛋与面条煮一碗热汤面，适合一人份主食",
    ingredients: [
      { name: "番茄", aliases: ["番茄", "西红柿"], qty: 1, unit: "个" },
      { name: "鸡蛋", aliases: ["鸡蛋", "土鸡蛋"], qty: 1, unit: "个" },
      { name: "面条", aliases: ["面条", "挂面", "拉面", "乌冬面"], qty: 1, unit: "把" },
    ],
  },
  {
    title: "牛奶燕麦吐司简餐",
    description: "利用现有牛奶与主食搭配制作快手早餐或轻食简餐",
    ingredients: [
      { name: "牛奶", aliases: ["牛奶", "纯牛奶", "鲜牛奶"], qty: 1, unit: "盒" },
      { name: "面包", aliases: ["面包", "吐司", "全麦面包", "燕麦"], qty: 2, unit: "片" },
    ],
  },
  {
    title: "家常肉片炒时蔬",
    description: "利用现有肉类与在库蔬菜同炒，一份搞定一人份主菜",
    ingredients: [
      { name: "猪肉", aliases: ["猪肉", "瘦肉", "五花肉", "牛肉", "鸡胸肉", "鸡肉", "肥牛"], qty: 150, unit: "克" },
      { name: "青椒", aliases: ["青椒", "胡萝卜", "洋葱", "芹菜", "西兰花", "白菜"], qty: 1, unit: "个" },
      { name: "蒜瓣", aliases: ["蒜", "大蒜", "姜"], qty: 2, unit: "瓣" },
    ],
  },
];

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

interface AggregatedStock {
  name: string;
  unit: string;
  totalQty: number;
  isNearExpiry: boolean;
}

/**
 * Q-20-02 明确口径：仅对同名称且同单位的在库未超期批次汇总可用余量，绝不做跨单位自动换算
 */
function aggregateSameUnitStock(
  eligible: EligibleInventoryItem[]
): AggregatedStock[] {
  const map = new Map<string, AggregatedStock>();
  for (const item of eligible) {
    const key = `${normalizeName(item.name)}::${item.unit.trim()}`;
    const prev = map.get(key);
    if (prev) {
      prev.totalQty = Math.round((prev.totalQty + item.remainingQty) * 1000) / 1000;
      prev.isNearExpiry = prev.isNearExpiry || item.isNearExpiry;
    } else {
      map.set(key, {
        name: item.name.trim(),
        unit: item.unit.trim(),
        totalQty: item.remainingQty,
        isNearExpiry: item.isNearExpiry,
      });
    }
  }
  return Array.from(map.values());
}

function findMatchingStock(
  stockList: AggregatedStock[],
  aliases: string[]
): AggregatedStock | null {
  let best: AggregatedStock | null = null;
  for (const stock of stockList) {
    const n = normalizeName(stock.name);
    const matched = aliases.some(
      (a) => n === normalizeName(a) || n.includes(normalizeName(a)) || normalizeName(a).includes(n)
    );
    if (matched) {
      if (!best || (stock.isNearExpiry && !best.isNearExpiry)) {
        best = stock;
      }
    }
  }
  return best;
}

/**
 * 内置确定性家常菜谱规则引擎（零成本、离线可用、严格遵循 BR-11/12/13 与 DC-05/10）
 */
export function generateLocalRuleSuggestions(
  eligible: EligibleInventoryItem[]
): GeneratedSuggestion[] {
  if (eligible.length === 0) return [];

  const aggregated = aggregateSameUnitStock(eligible);

  // 1. 尝试匹配常见家常模板（优先得分：命中临期食材加权 +3，命中普通在库食材 +1）
  const scored: Array<{ score: number; suggestion: GeneratedSuggestion }> = [];

  for (const tpl of PANTRY_TEMPLATES) {
    let score = 0;
    let matchedCount = 0;
    const ingItems: GeneratedIngredientItem[] = [];

    for (const req of tpl.ingredients) {
      const matched = findMatchingStock(aggregated, req.aliases);
      if (matched) {
        matchedCount += 1;
        score += matched.isNearExpiry ? 4 : 2;
        // 若同单位比较，判断是否足量；若单位不同（不做跨单位自动换算），使用用户现有单位并按不超过现有余量展示
        if (matched.unit === req.unit) {
          const needsSupplement = matched.totalQty < req.qty;
          ingItems.push({
            name: matched.name,
            requiredQty: req.qty,
            unit: matched.unit,
            needsSupplement,
            isPriorityNearExpiry: matched.isNearExpiry,
          });
        } else {
          const suggestedQty = Math.min(matched.totalQty, Math.max(1, Math.round(matched.totalQty * 0.5 * 10) / 10));
          ingItems.push({
            name: matched.name,
            requiredQty: suggestedQty > 0 ? suggestedQty : matched.totalQty,
            unit: matched.unit,
            needsSupplement: false,
            isPriorityNearExpiry: matched.isNearExpiry,
          });
        }
      } else {
        ingItems.push({
          name: req.name,
          requiredQty: req.qty,
          unit: req.unit,
          needsSupplement: true,
          isPriorityNearExpiry: false,
        });
      }
    }

    if (matchedCount >= 1) {
      // 如果所有在库食材都命中（无补充项），额外加分，方便覆盖“无需补充”场景
      const allCovered = ingItems.every((i) => !i.needsSupplement);
      if (allCovered) score += 2;

      scored.push({
        score,
        suggestion: {
          description: `${tpl.title}：${tpl.description}`,
          ingredients: ingItems,
        },
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, 2).map((s) => s.suggestion);

  // 2. 补充一条完全基于当前在库现有食材（优先临期未超期）的自足快手建议，确保任意输入都能给出贴合库存的方案
  const sortedStock = [...aggregated].sort((a, b) => {
    if (a.isNearExpiry !== b.isNearExpiry) return a.isNearExpiry ? -1 : 1;
    return b.totalQty - a.totalQty;
  });

  const topItems = sortedStock.slice(0, Math.min(3, sortedStock.length));
  const topNames = topItems.map((i) => i.name).join("、");
  const hasNear = topItems.some((i) => i.isNearExpiry);

  const pantryCombo: GeneratedSuggestion = {
    description: hasNear
      ? `临期优先家常快手餐：优先安排临近确认日期的食材，利用现有${topNames}组合清炒或快煮成一餐`
      : `现有库存家常快手餐：直接利用现有${topNames}制作一人份家常简餐，无需额外采买`,
    ingredients: topItems.map((item) => ({
      name: item.name,
      requiredQty: item.totalQty > 1 ? Math.round((item.totalQty / 2) * 10) / 10 : item.totalQty,
      unit: item.unit,
      needsSupplement: false,
      isPriorityNearExpiry: item.isNearExpiry,
    })),
  };

  // 若模板建议不足 2 条，或需要包含优先临期自足方案，则合并去重输出最多 3 条
  const finalList = hasNear ? [pantryCombo, ...picked] : [...picked, pantryCombo];
  const uniqueList = finalList.slice(0, 3);

  for (const s of uniqueList) {
    assertNoFoodSafetyClaims(s.description);
  }

  return uniqueList;
}

const llmResponseSchema = z.object({
  suggestions: z
    .array(
      z.object({
        description: z.string().min(4).max(200),
        ingredients: z
          .array(
            z.object({
              name: z.string().min(1).max(40),
              requiredQty: z.number().positive(),
              unit: z.string().min(1).max(16),
              needsSupplement: z.boolean(),
            })
          )
          .min(1)
          .max(10),
      })
    )
    .min(1)
    .max(3),
});

/**
 * IF-01 统一入口：可选接入 OpenAI 兼容大模型，未配置或调用失败时优雅降级到本地规则引擎
 */
export async function generateRecipeSuggestions(
  eligible: EligibleInventoryItem[]
): Promise<{
  provider: "local-rule" | "llm";
  suggestions: GeneratedSuggestion[];
}> {
  if (eligible.length === 0) {
    return { provider: "local-rule", suggestions: [] };
  }

  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = (
    process.env.LLM_BASE_URL?.trim() || "https://open.bigmodel.cn/api/paas/v4"
  ).replace(/\/$/, "");
  const model = process.env.LLM_MODEL?.trim() || "glm-4-flash";

  if (!apiKey) {
    return {
      provider: "local-rule",
      suggestions: generateLocalRuleSuggestions(eligible),
    };
  }

  const aggregated = aggregateSameUnitStock(eligible);
  const nearSet = new Set(
    aggregated.filter((s) => s.isNearExpiry).map((s) => normalizeName(s.name))
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const prompt = [
      "你是独居食材管理助手的菜谱建议生成器。请严格根据以下【有效在库食材清单】生成 2 条适合独居用户的家常菜谱建议。",
      "硬性规则：",
      "1. 优先使用标记为「临期优先」的食材；",
      "2. 严禁输出任何食品安全判断词汇（严禁出现：可食用、不可食用、已变质、变质、腐败、不能吃）；",
      "3. 仅返回 JSON，格式为 {\"suggestions\":[{\"description\":\"简短建议说明\",\"ingredients\":[{\"name\":\"食材名\",\"requiredQty\":1,\"unit\":\"单位\",\"needsSupplement\":false}]}]}；",
      "4. 仅当所需食材不在清单或同单位余量不足时 needsSupplement 设为 true，不做跨单位换算。",
      `有效在库食材清单：${JSON.stringify(aggregated)}`,
    ].join("\n");

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      throw new Error(`LLM HTTP ${resp.status}`);
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? "";
    const parsedJson = JSON.parse(content);
    const validated = llmResponseSchema.parse(parsedJson);

    const sanitized: GeneratedSuggestion[] = validated.suggestions.map((s) => {
      const desc = sanitizeFoodSafetyText(s.description);
      assertNoFoodSafetyClaims(desc);
      return {
        description: desc,
        ingredients: s.ingredients.map((ing) => ({
          name: ing.name.trim(),
          requiredQty: ing.requiredQty,
          unit: ing.unit.trim(),
          needsSupplement: ing.needsSupplement,
          isPriorityNearExpiry: nearSet.has(normalizeName(ing.name)),
        })),
      };
    });

    return { provider: "llm", suggestions: sanitized };
  } catch {
    return {
      provider: "local-rule",
      suggestions: generateLocalRuleSuggestions(eligible),
    };
  } finally {
    clearTimeout(timer);
  }
}
