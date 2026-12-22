/**
 * DC-05 / BR-05 / BC-02: 食品安全零结论措辞守卫
 * 期限提示与菜谱建议文本中严禁出现食品安全结论性判断措辞。
 */
export const FORBIDDEN_FOOD_SAFETY_TERMS = [
  "可食用",
  "不可食用",
  "已经变质",
  "已变质",
  "变质",
  "腐败",
  "不能吃",
  "可以安全食用",
  "安全可吃",
  "放心食用",
] as const;

export function findFoodSafetyViolations(text: string): string[] {
  const hits: string[] = [];
  for (const term of FORBIDDEN_FOOD_SAFETY_TERMS) {
    if (text.includes(term)) {
      hits.push(term);
    }
  }
  return hits;
}

export function sanitizeFoodSafetyText(text: string): string {
  let cleaned = text;
  for (const term of FORBIDDEN_FOOD_SAFETY_TERMS) {
    cleaned = cleaned.split(term).join("");
  }
  return cleaned.trim();
}

export function assertNoFoodSafetyClaims(text: string): void {
  const hits = findFoodSafetyViolations(text);
  if (hits.length > 0) {
    throw new Error(
      `DC-05 violation: output contained forbidden food-safety terms: ${hits.join(", ")}`
    );
  }
}
