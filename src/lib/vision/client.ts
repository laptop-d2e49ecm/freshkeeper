import { z } from "zod";
import { AppError } from "../errors";
import { sanitizeFoodSafetyText } from "../domain/safety";

export interface ParsedReceiptItem {
  name: string;
  purchasedQty: number;
  unit: string;
  purchasePrice: number | null;
  suggestedShelfLifeDays: number | null;
}

export interface ParsedRecipeScreenshot {
  title: string;
  cookMinutes: number | null;
  difficulty: "简单" | "中等" | "进阶";
  ingredients: string[];
  steps: string[];
}

const receiptResponseSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(30),
        purchasedQty: z.number().positive().default(1),
        unit: z.string().trim().min(1).max(10).default("份"),
        purchasePrice: z.number().min(0).nullable().optional(),
        suggestedShelfLifeDays: z.number().int().min(1).max(3650).nullable().optional(),
      })
    )
    .max(30),
});

const recipeResponseSchema = z.object({
  title: z.string().trim().min(1).max(60),
  cookMinutes: z.number().int().min(1).max(600).nullable().optional(),
  difficulty: z.enum(["简单", "中等", "进阶"]).default("简单"),
  ingredients: z.array(z.string().trim().min(1).max(24)).max(15).default([]),
  steps: z.array(z.string().trim().min(1).max(200)).max(15).default([]),
});

function getVisionConfig() {
  const apiKey = process.env.LLM_API_KEY?.trim() ?? "";
  const baseUrl = (
    process.env.LLM_BASE_URL?.trim() || "https://open.bigmodel.cn/api/paas/v4"
  ).replace(/\/+$/, "");
  const model = process.env.LLM_MODEL?.trim() || "glm-4.6v-flash";

  if (!apiKey) {
    throw new AppError(
      503,
      "VISION_NOT_CONFIGURED",
      "尚未配置视觉大模型 API Key，请在 .env 中配置 LLM_API_KEY 后重试"
    );
  }
  return { apiKey, baseUrl, model };
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new AppError(502, "VISION_PARSE_ERROR", "视觉模型未返回有效的结构化结果，请换一张更清晰的图片重试");
  }
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new AppError(502, "VISION_PARSE_ERROR", "视觉模型返回的 JSON 格式解析失败，请重试");
  }
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callVisionModel(prompt: string, imageDataUrl: string): Promise<unknown> {
  if (
    !imageDataUrl.startsWith("data:image/") &&
    !imageDataUrl.startsWith("https://") &&
    !imageDataUrl.startsWith("http://")
  ) {
    throw new AppError(400, "INVALID_IMAGE", "请上传有效的图片文件");
  }

  const { apiKey, baseUrl, model } = getVisionConfig();
  const fallbackModel =
    process.env.LLM_FALLBACK_MODEL?.trim() ||
    (model === "glm-4.6v-flash" ? "glm-4v-flash" : "");
  const modelsToTry = fallbackModel && fallbackModel !== model ? [model, fallbackModel] : [model];

  let lastStatus = 0;
  let lastErrText = "";

  for (const currentModel of modelsToTry) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45_000);

      try {
        const resp = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: currentModel,
            temperature: 0.2,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: prompt },
                  {
                    type: "image_url",
                    image_url: { url: imageDataUrl },
                  },
                ],
              },
            ],
          }),
          signal: controller.signal,
        });

        if (resp.ok) {
          const data = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const content = data.choices?.[0]?.message?.content;
          if (!content || typeof content !== "string") {
            throw new AppError(502, "VISION_EMPTY", "视觉模型返回内容为空，请重试");
          }
          return extractJsonObject(content);
        }

        lastStatus = resp.status;
        lastErrText = await resp.text().catch(() => "");
        const isRateLimit =
          resp.status === 429 ||
          resp.status === 503 ||
          lastErrText.includes("1302") ||
          lastErrText.includes("访问量过大") ||
          lastErrText.includes("并发");

        if (isRateLimit && attempt < 2) {
          await sleep(1500 * (attempt + 1));
          continue;
        }
        // 如果是限流且当前模型重试完仍失败，切到备用模型继续试
        if (isRateLimit) {
          break;
        }

        throw new AppError(
          502,
          "VISION_API_ERROR",
          `视觉模型调用失败（HTTP ${resp.status}），请检查 .env 中的 API Key 或模型名${
            lastErrText ? `：${lastErrText.slice(0, 120)}` : ""
          }`
        );
      } catch (err) {
        if (err instanceof AppError) throw err;
        if (err instanceof Error && err.name === "AbortError") {
          throw new AppError(504, "VISION_TIMEOUT", "识图超时，请压缩图片或稍后重试");
        }
        throw new AppError(502, "VISION_NETWORK_ERROR", "连接视觉大模型失败，请检查网络");
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new AppError(
    429,
    "VISION_RATE_LIMITED",
    `当前免费视觉模型（${modelsToTry.join(" / ")}）晚高峰访问量过大，已自动重试仍限流（HTTP ${lastStatus}）。请过 10 秒再点一次，或在 .env 中将 LLM_MODEL 换成低价高速版 glm-4.6v-flashx`
  );
}

export async function parseReceiptImage(
  imageDataUrl: string
): Promise<ParsedReceiptItem[]> {
  const prompt = [
    "你是专业的食材台账与超市小票识别助手。",
    "请识别这张图片（可能是超市小票、外卖买菜订单截图，或桌面上/冰箱里的散落食材照片）中的所有食品/食材项。",
    "忽略购物袋、配送费、满减优惠、纸巾等非食材项。",
    "请严格只输出一个 JSON 对象，不要输出任何解释文字，格式如下：",
    `{"items":[{"name":"食材名称(简洁中文，如番茄、鲜牛奶)","purchasedQty":1,"unit":"常用单位(个/盒/把/袋/斤/克/瓶/份)","purchasePrice":12.5,"suggestedShelfLifeDays":7}]}`,
    "要求：",
    "1. purchasePrice 为该项总价（人民币数字），如果图片里看不到价格（比如拍的是散落蔬菜），设为 null；",
    "2. suggestedShelfLifeDays 为常见冷藏参考天数（整数，如叶菜3、牛奶7、鸡蛋14），不确定则设为 null；",
    "3. 严禁输出任何食品安全绝对化结论词。",
  ].join("\n");

  const rawJson = await callVisionModel(prompt, imageDataUrl);
  const parsed = receiptResponseSchema.safeParse(rawJson);
  if (!parsed.success || parsed.data.items.length === 0) {
    throw new AppError(
      422,
      "NO_ITEMS_FOUND",
      "未能从图片中识别出食材，请确保图片清晰且包含食材或超市小票"
    );
  }

  return parsed.data.items.map((item) => ({
    name: sanitizeFoodSafetyText(item.name),
    purchasedQty: Math.round(item.purchasedQty * 100) / 100,
    unit: item.unit,
    purchasePrice:
      item.purchasePrice !== undefined && item.purchasePrice !== null
        ? Math.round(item.purchasePrice * 100) / 100
        : null,
    suggestedShelfLifeDays: item.suggestedShelfLifeDays ?? null,
  }));
}

export async function parseRecipeScreenshot(
  imageDataUrl: string
): Promise<ParsedRecipeScreenshot> {
  const prompt = [
    "你是独居一人食菜谱识别助手。",
    "请识别这张抖音/小红书/下厨房的菜谱图文截图（或成品美食图），提取这道菜的结构化信息。",
    "请严格只输出一个 JSON 对象，不要输出任何额外说明文字，格式如下：",
    `{"title":"菜名(不超过20字)","cookMinutes":15,"difficulty":"简单","ingredients":["番茄","鸡蛋"],"steps":["步骤1...","步骤2..."]}`,
    "要求：",
    "1. difficulty 只能是 简单、中等、进阶 三选一；",
    "2. ingredients 列出核心食材名称（简洁中文，不带克数，方便与冰箱库存匹配）；",
    "3. steps 提炼 3-6 步清晰简短的做法（如果截图只有成品图没有文字步骤，请根据菜品给出简洁家常一人食做法）；",
    "4. 严禁输出“绝对安全”“可以放心吃”等食品安全结论词。",
  ].join("\n");

  const rawJson = await callVisionModel(prompt, imageDataUrl);
  const parsed = recipeResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new AppError(
      422,
      "RECIPE_OCR_FAILED",
      "未能从截图中识别出菜谱信息，请换一张清晰的菜谱图重试"
    );
  }

  return {
    title: sanitizeFoodSafetyText(parsed.data.title),
    cookMinutes: parsed.data.cookMinutes ?? 15,
    difficulty: parsed.data.difficulty,
    ingredients: parsed.data.ingredients.map((i) => sanitizeFoodSafetyText(i)),
    steps: parsed.data.steps.map((s) => sanitizeFoodSafetyText(s)),
  };
}

const shareTextRefineSchema = z.object({
  title: z.string().trim().min(1).max(30),
  ingredients: z.array(z.string().trim().min(1).max(20)).max(12).default([]),
});

/**
 * 可选增强：利用已配置的大模型把营销感重的抖音/小红书分享文案提炼为干净菜名与食材清单。
 * 失败或限流时静默返回 null，由本地正则结果兜底，绝不阻塞用户一键收藏。
 */
export async function refineShareTextWithLlm(
  rawText: string
): Promise<{ title: string; ingredients: string[] } | null> {
  const apiKey = process.env.LLM_API_KEY?.trim() ?? "";
  if (!apiKey) return null;

  const baseUrl = (
    process.env.LLM_BASE_URL?.trim() || "https://open.bigmodel.cn/api/paas/v4"
  ).replace(/\/+$/, "");
  const primaryModel = process.env.LLM_MODEL?.trim() || "glm-4.6v-flash";
  const candidates = Array.from(
    new Set([primaryModel, "glm-4-flash", "glm-4.5-flash"])
  );

  const prompt = [
    "请从下面这段抖音或小红书的菜谱分享文案中，提取干净的菜名和文案里出现的食材。",
    "要求：",
    "1. title：只保留核心菜名（不超过 16 字），去掉“只用学会这2步”“属实被拿捏”“在家花3.6元”“xxx的图文作品”等营销前缀和作者名；如果文案确实没写具体菜名，就提炼一个简短清晰的菜品概括（不超过 14 字）。",
    "2. ingredients：提取文案里明确提到的主要食材名称（简洁中文，无则空数组）。",
    "3. 严格只输出 JSON 对象，不要任何解释文字：",
    `{"title":"番茄滑蛋","ingredients":["番茄","鸡蛋"]}`,
    "",
    `分享文案：${rawText.slice(0, 500)}`,
  ].join("\n");

  for (const model of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          messages: [{ role: "user", content: prompt }],
        }),
        signal: controller.signal,
      });
      if (!resp.ok) continue;

      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) continue;

      const rawJson = extractJsonObject(content);
      const parsed = shareTextRefineSchema.safeParse(rawJson);
      if (parsed.success) {
        return {
          title: sanitizeFoodSafetyText(parsed.data.title),
          ingredients: parsed.data.ingredients.map((i) =>
            sanitizeFoodSafetyText(i)
          ),
        };
      }
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
