import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { registerUser } from "@/lib/services/auth-service";
import { recordConsumption } from "@/lib/services/inventory-service";
import {
  batchCreateInventory,
  getMonthlyLedger,
} from "@/lib/services/ledger-service";
import {
  createSavedRecipe,
  listSavedRecipes,
} from "@/lib/services/saved-recipe-service";

const TEST_DIR = path.resolve(process.cwd(), ".data");
const TEST_DB_FILE = path.join(TEST_DIR, "vitest-v22-vision-ledger.db");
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

describe("FreshKeeper v2.2 Delta Spec 验收测试（小票批量入库、月度买菜记账、浪费统计与菜谱步骤）", () => {
  it("[FR-V22-02] 拒绝负价格的批量入库（返回 400 且零写入）", async () => {
    const user = await registerUser(
      { username: "v22_u1", password: "password123" },
      db
    );

    await expect(
      batchCreateInventory(
        user.id,
        [
          {
            name: "牛奶",
            purchasedQty: 2,
            unit: "盒",
            purchaseDate: TODAY,
            purchasePrice: -5,
          },
        ],
        TODAY,
        db
      )
    ).rejects.toMatchObject({ statusCode: 400 });

    const count = await db.inventoryRecord.count({
      where: { userId: user.id },
    });
    expect(count).toBe(0);
  });

  it("[FR-V22-03] 小票批量入库 + 按比例计算消耗成本 + 丢弃浪费金额统计 + 严格账户隔离", async () => {
    const userA = await registerUser(
      { username: "v22_alice", password: "password123" },
      db
    );
    const userB = await registerUser(
      { username: "v22_bob", password: "password456" },
      db
    );

    const created = await batchCreateInventory(
      userA.id,
      [
        {
          name: "牛奶",
          purchasedQty: 2,
          unit: "盒",
          purchaseDate: TODAY,
          purchasePrice: 20,
        },
        {
          name: "菠菜",
          purchasedQty: 1,
          unit: "把",
          purchaseDate: TODAY,
          purchasePrice: 6,
        },
      ],
      TODAY,
      db
    );

    expect(created.items).toHaveLength(2);
    const milk = created.items.find((i) => i.name === "牛奶")!;
    const spinach = created.items.find((i) => i.name === "菠菜")!;

    // 烹饪消耗 1 盒牛奶（占总价 20 元的 50% = 10 元）
    await recordConsumption(
      userA.id,
      milk.id,
      { consumedQty: 1, reason: "COOKING", consumedDate: TODAY },
      TODAY,
      db
    );

    // 过期丢弃 1 把菠菜（占总价 6 元的 100% = 6 元）
    await recordConsumption(
      userA.id,
      spinach.id,
      { consumedQty: 1, reason: "DISCARD", consumedDate: TODAY },
      TODAY,
      db
    );

    const ledgerA = await getMonthlyLedger(userA.id, "2026-12", db);
    expect(ledgerA.totalSpent).toBe(26);
    expect(ledgerA.consumedValue).toBe(10);
    expect(ledgerA.wastedValue).toBe(6);

    // 账户 B 严格隔离
    const ledgerB = await getMonthlyLedger(userB.id, "2026-12", db);
    expect(ledgerB.totalSpent).toBe(0);
    expect(ledgerB.wastedValue).toBe(0);
  });

  it("[FR-V22-04] 私房菜谱完整保存与返回难易程度及做法步骤", async () => {
    const user = await registerUser(
      { username: "v22_u3", password: "password123" },
      db
    );

    await createSavedRecipe(
      user.id,
      {
        title: "3.6元番茄滑蛋",
        sourceUrl: "https://v.douyin.com/pH2FUCZclo8/",
        cookMinutes: 10,
        difficulty: "简单",
        ingredients: ["番茄", "鸡蛋"],
        steps: ["番茄切块，鸡蛋打散", "炒散鸡蛋盛出", "炒出番茄汁后回锅翻炒出锅"],
      },
      db
    );

    const list = await listSavedRecipes(user.id, TODAY, db);
    expect(list).toHaveLength(1);
    expect(list[0].difficulty).toBe("简单");
    expect(list[0].steps).toHaveLength(3);
    expect(list[0].steps[0]).toContain("番茄切块");
  });
});
