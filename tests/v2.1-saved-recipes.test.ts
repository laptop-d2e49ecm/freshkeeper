import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { registerUser } from "@/lib/services/auth-service";
import {
  createInventoryRecord,
  recordConsumption,
} from "@/lib/services/inventory-service";
import { parseRecipeShareText } from "@/lib/recipe/link-parser";
import {
  createSavedRecipe,
  deleteSavedRecipe,
  listSavedRecipes,
} from "@/lib/services/saved-recipe-service";

const TEST_DIR = path.resolve(process.cwd(), ".data");
const TEST_DB_FILE = path.join(TEST_DIR, "vitest-v21-saved-recipes.db");
const TEST_DB_URL = `file:${TEST_DB_FILE.replace(/\\/g, "/")}`;
const TODAY = "2026-12-22";

let db: PrismaClient;

beforeAll(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const p = TEST_DB_FILE + suffix;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");

  const prismaCli = path.resolve(
    process.cwd(),
    "node_modules",
    "prisma",
    "build",
    "index.js"
  );
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    stdio: "pipe",
  });

  db = new PrismaClient({
    datasources: { db: { url: TEST_DB_URL } },
  });
});

beforeEach(async () => {
  await db.savedRecipe.deleteMany();
  await db.suggestionIngredient.deleteMany();
  await db.recipeSuggestion.deleteMany();
  await db.consumptionRecord.deleteMany();
  await db.inventoryRecord.deleteMany();
  await db.reminderSetting.deleteMany();
  await db.user.deleteMany();
});

afterAll(async () => {
  if (db) {
    await db.$disconnect();
  }
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const p = TEST_DB_FILE + suffix;
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        // ignore Windows lock race
      }
    }
  }
});

describe("FreshKeeper v2.1 Delta Spec 验收测试（私房菜谱链接解析、保存、库存匹配与隔离）", () => {
  it("[FR-V21-01] 自动解析抖音与小红书分享口令（平台、链接、建议菜名）", () => {
    const douyin = parseRecipeShareText(
      "4.89 复制打开抖音，看看【10分钟一人食番茄肥牛】太香了 https://v.douyin.com/iRNB8xQ/"
    );
    expect(douyin.platform).toBe("DOUYIN");
    expect(douyin.sourceUrl).toBe("https://v.douyin.com/iRNB8xQ/");
    expect(douyin.suggestedTitle).toContain("10分钟一人食番茄肥牛");

    const xhs = parseRecipeShareText(
      "快手减脂餐｜蒜蓉西兰花虾仁 http://xhslink.com/a/BcDeFg123 复制本条信息打开小红书"
    );
    expect(xhs.platform).toBe("XIAOHONGSHU");
    expect(xhs.sourceUrl).toBe("http://xhslink.com/a/BcDeFg123");
    expect(xhs.suggestedTitle.length).toBeGreaterThan(0);
  });

  it("[FR-V21-02] 拒绝非法协议链接或空菜名（返回 400 且不写入残缺记录）", async () => {
    const user = await registerUser(
      { username: "v21_u1", password: "password123" },
      db
    );

    await expect(
      createSavedRecipe(
        user.id,
        {
          title: "番茄炒蛋",
          sourceUrl: "javascript:alert(1)",
          ingredients: ["番茄", "鸡蛋"],
        },
        db
      )
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      createSavedRecipe(
        user.id,
        {
          title: "   ",
          sourceUrl: "https://v.douyin.com/abc123/",
          ingredients: ["番茄"],
        },
        db
      )
    ).rejects.toMatchObject({ statusCode: 400 });

    const list = await listSavedRecipes(user.id, TODAY, db);
    expect(list).toHaveLength(0);
  });

  it("[FR-V21-03] 私房菜谱自动匹配在库与临期食材，严格排除已超期与已用完食材", async () => {
    const user = await registerUser(
      { username: "v21_u2", password: "password123" },
      db
    );

    // 1. 临期未超期的番茄（2 天后到期）
    await createInventoryRecord(
      user.id,
      {
        name: "番茄",
        purchasedQty: 2,
        unit: "个",
        purchaseDate: "2026-12-20",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-24",
      },
      TODAY,
      db
    );

    // 2. 已超期的牛肉（昨天过期）
    await createInventoryRecord(
      user.id,
      {
        name: "牛肉",
        purchasedQty: 300,
        unit: "克",
        purchaseDate: "2026-12-15",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-21",
      },
      TODAY,
      db
    );

    // 3. 已用完的鸡蛋（DEPLETED）
    const eggs = await createInventoryRecord(
      user.id,
      {
        name: "鸡蛋",
        purchasedQty: 2,
        unit: "个",
        purchaseDate: "2026-12-20",
      },
      TODAY,
      db
    );
    await recordConsumption(
      user.id,
      eggs.item.id,
      { consumedQty: 2, reason: "COOKING", consumedDate: TODAY },
      TODAY,
      db
    );

    await createSavedRecipe(
      user.id,
      {
        title: "番茄肥牛蛋饭",
        sourceUrl: "https://v.douyin.com/iRNB8xQ/",
        cookMinutes: 15,
        ingredients: ["番茄", "牛肉", "鸡蛋", "米饭"],
      },
      db
    );

    const list = await listSavedRecipes(user.id, TODAY, db);
    expect(list).toHaveLength(1);
    const recipe = list[0];
    expect(recipe.platform).toBe("DOUYIN");
    expect(recipe.matchedCount).toBe(1);
    expect(recipe.missingCount).toBe(3);

    const tomato = recipe.ingredientMatches.find((i) => i.name === "番茄");
    const beef = recipe.ingredientMatches.find((i) => i.name === "牛肉");
    const egg = recipe.ingredientMatches.find((i) => i.name === "鸡蛋");
    const rice = recipe.ingredientMatches.find((i) => i.name === "米饭");

    expect(tomato).toMatchObject({ inStock: true, isPriorityNearExpiry: true });
    expect(beef).toMatchObject({ inStock: false });
    expect(egg).toMatchObject({ inStock: false });
    expect(rice).toMatchObject({ inStock: false });
  });

  it("[FR-V21-04] 私房菜谱跨账户严格隔离（越权不可见、不可删）", async () => {
    const userA = await registerUser(
      { username: "v21_alice", password: "password123" },
      db
    );
    const userB = await registerUser(
      { username: "v21_bob", password: "password456" },
      db
    );

    const recB = await createSavedRecipe(
      userB.id,
      {
        title: "蒜蓉西兰花虾仁",
        sourceUrl: "http://xhslink.com/a/BcDeFg123",
        ingredients: ["西兰花", "虾仁"],
      },
      db
    );

    expect(await listSavedRecipes(userA.id, TODAY, db)).toHaveLength(0);
    await expect(deleteSavedRecipe(userA.id, recB.id, db)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await listSavedRecipes(userB.id, TODAY, db)).toHaveLength(1);
  });
});
