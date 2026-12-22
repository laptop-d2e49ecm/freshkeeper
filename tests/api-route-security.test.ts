import crypto from "crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signSessionToken } from "@/lib/auth";

const mockCookieMap = new Map<string, string>();
let mockUserRecord: { id: string; username: string } | null = null;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieMap.get(name);
      return value ? { name, value } : undefined;
    },
    set: (name: string, value: string) => {
      mockCookieMap.set(name, value);
    },
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        if (mockUserRecord && mockUserRecord.id === where.id) {
          return mockUserRecord;
        }
        return null;
      },
    },
  },
}));

import { GET as getInventory, POST as postInventory } from "@/app/api/inventory/route";
import { POST as postInventoryBatch } from "@/app/api/inventory/batch/route";
import { GET as getSavedRecipes, POST as postSavedRecipe } from "@/app/api/saved-recipes/route";
import { GET as getLedger } from "@/app/api/ledger/route";

beforeAll(() => {
  process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
});

beforeEach(() => {
  mockCookieMap.clear();
  mockUserRecord = null;
});

describe("HTTP API 路由层安全与契约门禁测试（401 鉴权拦截 + Zod .strict() 防伪造）", () => {
  it("未登录或携带伪造 Cookie 访问受保护接口，一律返回 HTTP 401", async () => {
    const reqInvGet = new Request("http://localhost:3002/api/inventory?view=all");
    const res1 = await getInventory(reqInvGet);
    expect(res1.status).toBe(401);

    const reqInvPost = new Request("http://localhost:3002/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "牛奶",
        purchasedQty: 1,
        unit: "盒",
        purchaseDate: "2026-12-22",
      }),
    });
    const res2 = await postInventory(reqInvPost);
    expect(res2.status).toBe(401);

    // 伪造/篡改签名 Cookie 也必须返回 401
    mockCookieMap.set("fk_session", "forged.invalid.token");
    const res3 = await getSavedRecipes();
    expect(res3.status).toBe(401);

    const res4 = await getLedger(new Request("http://localhost:3002/api/ledger"));
    expect(res4.status).toBe(401);

    const res5 = await postInventoryBatch(
      new Request("http://localhost:3002/api/inventory/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [] }),
      })
    );
    expect(res5.status).toBe(401);
  });

  it("已登录请求夹带伪造字段（userId / status）时，Zod .strict() 必须在接口层直接拦截返回 400", async () => {
    mockUserRecord = { id: "user_valid_1", username: "alice" };
    mockCookieMap.set("fk_session", signSessionToken("user_valid_1"));

    const forgedReq = new Request("http://localhost:3002/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "菠菜",
        purchasedQty: 1,
        unit: "把",
        purchaseDate: "2026-12-22",
        userId: "user_victim_2",
        status: "DEPLETED",
      }),
    });

    const resp = await postInventory(forgedReq);
    expect(resp.status).toBe(400);
  });

  it("已登录请求提交负金额或非法 JSON 时，接口层必须返回 400", async () => {
    mockUserRecord = { id: "user_valid_1", username: "alice" };
    mockCookieMap.set("fk_session", signSessionToken("user_valid_1"));

    const negPriceReq = new Request("http://localhost:3002/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "番茄",
        purchasedQty: 2,
        unit: "个",
        purchaseDate: "2026-12-22",
        purchasePrice: -10,
      }),
    });
    const resp1 = await postInventory(negPriceReq);
    expect(resp1.status).toBe(400);

    const badJsonReq = new Request("http://localhost:3002/api/saved-recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-valid-json",
    });
    const resp2 = await postSavedRecipe(badJsonReq);
    expect(resp2.status).toBe(400);
  });
});
