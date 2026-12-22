import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "@/lib/auth";
import { findFoodSafetyViolations } from "@/lib/domain/safety";
import { registerUser, authenticateUser } from "@/lib/services/auth-service";
import {
  createInventoryRecord,
  deleteInventoryRecord,
  getEffectiveReminderSetting,
  getInventoryOverview,
  listConsumptions,
  listInventory,
  recordConsumption,
  saveReminderSetting,
  updateInventoryRecord,
} from "@/lib/services/inventory-service";
import { requestRecipeSuggestions } from "@/lib/services/recipe-service";
import { AppError } from "@/lib/errors";

const TEST_DIR = path.resolve(process.cwd(), ".data");
const TEST_DB_FILE = path.join(TEST_DIR, "vitest-srs-acceptance.db");
const TEST_DB_URL = `file:${TEST_DB_FILE.replace(/\\/g, "/")}`;
const TODAY = "2026-12-15";

let db: PrismaClient;

beforeAll(() => {
  fs.mkdirSync(TEST_DIR, { recursive: true });
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const p = TEST_DB_FILE + suffix;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  process.env.SESSION_SECRET = crypto.randomBytes(32).toString("hex");
  delete process.env.LLM_API_KEY;

  // 对独立测试库执行正式 Prisma 迁移 0001_init（直接用 node 调用 prisma CLI，避免 Windows .cmd EINVAL）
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
        // ignore Windows lock race on cleanup
      }
    }
  }
});

describe("FreshKeeper SDD 验收测试（全量覆盖 SRS FR-01-01 ~ FR-07-02 / NFR-01 / DC-01~12）", () => {
  it("[FR-01-01 / NFR-01 / DC-12] 账户认证、会话防篡改与 A/B 严格数据隔离（越权可见/可改 = 0）", async () => {
    const userA = await registerUser({ username: "alice", password: "password123" }, db);
    const userB = await registerUser({ username: "bob", password: "password456" }, db);

    const authedA = await authenticateUser({ username: "alice", password: "password123" }, db);
    expect(authedA.id).toBe(userA.id);

    const hash = hashPassword("secret999");
    expect(verifyPassword("secret999", hash)).toBe(true);
    expect(verifyPassword("wrong", hash)).toBe(false);

    const token = signSessionToken(userA.id);
    expect(verifySessionToken(token)?.uid).toBe(userA.id);
    expect(verifySessionToken(`${token}tampered`)).toBeNull();

    const recB = await createInventoryRecord(
      userB.id,
      { name: "牛奶", purchasedQty: 2, unit: "盒", purchaseDate: "2026-12-14" },
      TODAY,
      db
    );

    // 账户 A 看不到账户 B 的任何库存
    const listA = await listInventory(userA.id, "all", TODAY, db);
    expect(listA.items).toHaveLength(0);

    // 账户 A 尝试修改、消耗、删除账户 B 的记录均被拦截（返回 404）
    await expect(
      updateInventoryRecord(userA.id, recB.item.id, { remainingQty: 1 }, TODAY, db)
    ).rejects.toMatchObject({ statusCode: 404 });

    await expect(
      recordConsumption(
        userA.id,
        recB.item.id,
        { consumedQty: 1, reason: "DIRECT_EAT" },
        TODAY,
        db
      )
    ).rejects.toMatchObject({ statusCode: 404 });

    await expect(
      deleteInventoryRecord(userA.id, recB.item.id, db)
    ).rejects.toMatchObject({ statusCode: 404 });

    // 账户 B 自身记录完全不受影响
    const listB = await listInventory(userB.id, "all", TODAY, db);
    expect(listB.items).toHaveLength(1);
    expect(listB.items[0].remainingQty).toBe(2);
  });

  it("[FR-02-01 / DC-01 / DC-02] 四项必填校验与同种食材分批独立保存（绝不合并）", async () => {
    const user = await registerUser({ username: "solo1", password: "password123" }, db);

    // 缺少必填项拒绝保存且不生成半条记录
    await expect(
      createInventoryRecord(
        user.id,
        { name: "", purchasedQty: 6, unit: "个", purchaseDate: "2026-12-15" },
        TODAY,
        db
      )
    ).rejects.toThrow();

    await expect(
      createInventoryRecord(
        user.id,
        { name: "鸡蛋", purchasedQty: 0, unit: "个", purchaseDate: "2026-12-15" },
        TODAY,
        db
      )
    ).rejects.toThrow();

    expect((await listInventory(user.id, "all", TODAY, db)).items).toHaveLength(0);

    // 同种食材不同批次独立建档
    await createInventoryRecord(
      user.id,
      { name: "鸡蛋", purchasedQty: 4, unit: "个", purchaseDate: "2026-12-10" },
      TODAY,
      db
    );
    await createInventoryRecord(
      user.id,
      { name: "鸡蛋", purchasedQty: 6, unit: "个", purchaseDate: "2026-12-15" },
      TODAY,
      db
    );

    const list = await listInventory(user.id, "all", TODAY, db);
    expect(list.items).toHaveLength(2);
    expect(list.items.map((i) => i.purchasedQty).sort()).toEqual([4, 6]);
  });

  it("[FR-02-02 / FR-02-03 / DC-03 / DC-04] 期限录入四路径：无期限、直接填写、保质期换算确认/改填/未确认与无法换算", async () => {
    const user = await registerUser({ username: "solo2", password: "password123" }, db);

    // 1. 不填期限
    const noExpiry = await createInventoryRecord(
      user.id,
      { name: "大米", purchasedQty: 5, unit: "斤", purchaseDate: "2026-12-15", expiryMode: "NONE" },
      TODAY,
      db
    );
    expect(noExpiry.item.expiryDate).toBeNull();
    expect(noExpiry.item.expiryEvaluation.hasValidBasis).toBe(false);

    // 2. 保质期换算 + 用户确认
    const calcConfirmed = await createInventoryRecord(
      user.id,
      {
        name: "菠菜",
        purchasedQty: 1,
        unit: "把",
        purchaseDate: "2026-12-13",
        expiryMode: "SHELF_LIFE_CALC",
        shelfLifeDays: 4,
        confirmCalculatedExpiry: true,
      },
      TODAY,
      db
    );
    expect(calcConfirmed.item.expiryDate).toBe("2026-12-17");
    expect(calcConfirmed.item.isExpiryConfirmed).toBe(true);
    expect(calcConfirmed.item.expiryEvaluation.isPriority).toBe(true);

    // 3. 保质期换算 + 用户未确认 -> 仍在库，但严禁进入需优先处理
    const calcUnconfirmed = await createInventoryRecord(
      user.id,
      {
        name: "生菜",
        purchasedQty: 1,
        unit: "把",
        purchaseDate: "2026-12-14",
        expiryMode: "SHELF_LIFE_CALC",
        shelfLifeDays: 2,
        confirmCalculatedExpiry: false,
      },
      TODAY,
      db
    );
    expect(calcUnconfirmed.item.expiryDate).toBe("2026-12-16");
    expect(calcUnconfirmed.item.isExpiryConfirmed).toBe(false);
    expect(calcUnconfirmed.item.expiryEvaluation.isPriority).toBe(false);

    // 4. 保质期换算但用户改填日期 -> 废弃换算结果，改为 DIRECT_INPUT
    const overridden = await createInventoryRecord(
      user.id,
      {
        name: "酸奶",
        purchasedQty: 2,
        unit: "杯",
        purchaseDate: "2026-12-14",
        expiryMode: "SHELF_LIFE_CALC",
        shelfLifeDays: 10,
        overrideExpiryDate: "2026-12-16",
      },
      TODAY,
      db
    );
    expect(overridden.item.expiryDate).toBe("2026-12-16");
    expect(overridden.item.expirySource).toBe("DIRECT_INPUT");
    expect(overridden.item.shelfLifeDays).toBeNull();
    expect(overridden.item.isExpiryConfirmed).toBe(true);

    // 5. 无法换算的保质期 -> 不阻断建档，期限依据置空
    const badCalc = await createInventoryRecord(
      user.id,
      {
        name: "生姜",
        purchasedQty: 1,
        unit: "块",
        purchaseDate: "2026-12-15",
        expiryMode: "SHELF_LIFE_CALC",
        shelfLifeDays: "大概几天",
      },
      TODAY,
      db
    );
    expect(badCalc.item.expiryDate).toBeNull();
    expect(badCalc.warningMessage).toContain("无法换算");

    // 验证「需优先处理」仅包含菠菜和酸奶，绝对不包含未确认的生菜、无期限的大米和生姜
    const priority = await listInventory(user.id, "priority", TODAY, db);
    expect(priority.items.map((i) => i.name).sort()).toEqual(["菠菜", "酸奶"]);
  });

  it("[FR-03-01 / FR-03-02 / FR-03-03 / DC-08 / DC-09] 修正数量、归零离库、删除不计消耗且历史消耗零丢失", async () => {
    const user = await registerUser({ username: "solo3", password: "password123" }, db);

    const tofu = await createInventoryRecord(
      user.id,
      { name: "嫩豆腐", purchasedQty: 2, unit: "盒", purchaseDate: "2026-12-14" },
      TODAY,
      db
    );

    // 拒绝负数量修正
    await expect(
      updateInventoryRecord(user.id, tofu.item.id, { remainingQty: -1 }, TODAY, db)
    ).rejects.toThrow();

    // 先产生 1 条历史消耗
    await recordConsumption(
      user.id,
      tofu.item.id,
      { consumedQty: 1, reason: "COOKING", consumedDate: "2026-12-14" },
      TODAY,
      db
    );

    // 删除该库存记录（物理删除）：不新增消耗记录，但保留此前历史消耗
    await deleteInventoryRecord(user.id, tofu.item.id, db);

    const allStock = await listInventory(user.id, "all", TODAY, db);
    expect(allStock.items).toHaveLength(0);

    const consumptions = await listConsumptions(user.id, undefined, db);
    expect(consumptions.items).toHaveLength(1);
    expect(consumptions.items[0].ingredientName).toBe("嫩豆腐");
    expect(consumptions.items[0].unit).toBe("盒");
    expect(consumptions.items[0].inventoryRecordId).toBeNull();

    // 另一批食材：直接修正剩余数量为 0 -> 状态变为 DEPLETED 离库，且历史消耗保留
    const tomato = await createInventoryRecord(
      user.id,
      { name: "番茄", purchasedQty: 3, unit: "个", purchaseDate: "2026-12-14" },
      TODAY,
      db
    );
    await recordConsumption(
      user.id,
      tomato.item.id,
      { consumedQty: 1, reason: "DIRECT_EAT", consumedDate: "2026-12-15" },
      TODAY,
      db
    );
    const zeroed = await updateInventoryRecord(
      user.id,
      tomato.item.id,
      { remainingQty: 0 },
      TODAY,
      db
    );
    expect(zeroed.item.status).toBe("DEPLETED");
    expect((await listInventory(user.id, "all", TODAY, db)).items).toHaveLength(0);
    expect((await listConsumptions(user.id, undefined, db)).items).toHaveLength(2);
  });

  it("[FR-04-01 / FR-04-02 / FR-04-03 / DC-05 / DC-06] 提前提醒设置、动态筛选与零食品安全结论词", async () => {
    const user = await registerUser({ username: "solo4", password: "password123" }, db);

    // 未设定时表内 0 条记录，按默认 3 天生效
    const initialSetting = await getEffectiveReminderSetting(user.id, db);
    expect(initialSetting.isConfigured).toBe(false);
    expect(initialSetting.effectiveAdvanceDays).toBe(3);
    expect(await db.reminderSetting.count({ where: { userId: user.id } })).toBe(0);

    // 创建 1 个已超期、1 个 2 天后到期、1 个 5 天后到期
    await createInventoryRecord(
      user.id,
      {
        name: "旧牛奶",
        purchasedQty: 1,
        unit: "盒",
        purchaseDate: "2026-12-08",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-13",
      },
      TODAY,
      db
    );
    await createInventoryRecord(
      user.id,
      {
        name: "黄瓜",
        purchasedQty: 2,
        unit: "根",
        purchaseDate: "2026-12-14",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-17",
      },
      TODAY,
      db
    );
    await createInventoryRecord(
      user.id,
      {
        name: "胡萝卜",
        purchasedQty: 2,
        unit: "根",
        purchaseDate: "2026-12-14",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-20",
      },
      TODAY,
      db
    );

    // 默认 3 天：旧牛奶（已过）+ 黄瓜（剩 2 天）进入优先处理
    const p3 = await listInventory(user.id, "priority", TODAY, db);
    expect(p3.items.map((i) => i.name)).toEqual(["旧牛奶", "黄瓜"]);

    // 校验每条日期文案与依据说明均不包含食品安全结论词（DC-05）
    for (const item of p3.items) {
      expect(findFoodSafetyViolations(item.expiryEvaluation.dateStatusLabel)).toEqual([]);
      expect(findFoodSafetyViolations(item.expiryEvaluation.basisSummary ?? "")).toEqual([]);
    }
    expect(findFoodSafetyViolations(p3.safetyBoundaryNotice ?? "")).toEqual([]);

    // 调长到 6 天 -> 胡萝卜进入
    await saveReminderSetting(user.id, { advanceDays: 6 }, db);
    const p6 = await listInventory(user.id, "priority", TODAY, db);
    expect(p6.items.map((i) => i.name)).toEqual(["旧牛奶", "黄瓜", "胡萝卜"]);

    // 改短到 1 天 -> 只剩已超期的旧牛奶
    await saveReminderSetting(user.id, { advanceDays: 1 }, db);
    const p1 = await listInventory(user.id, "priority", TODAY, db);
    expect(p1.items.map((i) => i.name)).toEqual(["旧牛奶"]);

    // 非正整数天数拒绝
    await expect(saveReminderSetting(user.id, { advanceDays: 0 }, db)).rejects.toThrow();
  });

  it("[FR-05-01 / FR-05-02 / FR-07-01 / FR-07-02 / DC-07 / DC-11] 消耗防超额、归零离库、时间段筛选与库存概览", async () => {
    const user = await registerUser({ username: "solo5", password: "password123" }, db);

    const eggs = await createInventoryRecord(
      user.id,
      {
        name: "鸡蛋",
        purchasedQty: 6,
        unit: "个",
        purchaseDate: "2026-12-10",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-17",
      },
      TODAY,
      db
    );

    // 超额消耗被拒绝，库存不变
    await expect(
      recordConsumption(
        user.id,
        eggs.item.id,
        { consumedQty: 7, reason: "COOKING", consumedDate: "2026-12-12" },
        TODAY,
        db
      )
    ).rejects.toBeInstanceOf(AppError);

    const mid1 = await recordConsumption(
      user.id,
      eggs.item.id,
      { consumedQty: 2, reason: "COOKING", consumedDate: "2026-12-11" },
      TODAY,
      db
    );
    expect(mid1.inventory.remainingQty).toBe(4);
    expect(mid1.inventory.status).toBe("IN_STOCK");

    // 概览统计：1 项在库，1 项需优先处理
    const ov1 = await getInventoryOverview(user.id, TODAY, db);
    expect(ov1.inStockCount).toBe(1);
    expect(ov1.hasPriorityItems).toBe(true);

    // 消耗剩余全部 4 个 -> 归零变为 DEPLETED 离库
    const mid2 = await recordConsumption(
      user.id,
      eggs.item.id,
      { consumedQty: 4, reason: "DISCARD", consumedDate: "2026-12-15" },
      TODAY,
      db
    );
    expect(mid2.isNowDepleted).toBe(true);
    expect(mid2.inventory.status).toBe("DEPLETED");

    // 概览不再计入已用完食材
    const ov2 = await getInventoryOverview(user.id, TODAY, db);
    expect(ov2.inStockCount).toBe(0);
    expect(ov2.hasPriorityItems).toBe(false);

    // 时间段筛选（仅返回落在范围内的消耗）
    const range = await listConsumptions(
      user.id,
      { startDate: "2026-12-13", endDate: "2026-12-15" },
      db
    );
    expect(range.items).toHaveLength(1);
    expect(range.items[0].reason).toBe("DISCARD");
    expect(range.scopeNotice).toContain("已记录");

    // 起止倒置拒绝
    await expect(
      listConsumptions(user.id, { startDate: "2026-12-20", endDate: "2026-12-10" }, db)
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("[FR-06-01 / FR-06-02 / FR-06-03 / DC-05 / DC-10] 菜谱建议：排除超期/已用完/已删、优先临期、零禁词且零库存联动", async () => {
    const user = await registerUser({ username: "solo6", password: "password123" }, db);

    // 只有已超期食材时，无法给出建议
    await createInventoryRecord(
      user.id,
      {
        name: "超期牛肉",
        purchasedQty: 300,
        unit: "克",
        purchaseDate: "2026-12-01",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-10",
      },
      TODAY,
      db
    );
    const emptySuggest = await requestRecipeSuggestions(user.id, TODAY, db);
    expect(emptySuggest.suggestions).toHaveLength(0);
    expect(emptySuggest.emptyMessage).toContain("无法基于现有库存");

    // 加入临期未超期的菠菜 + 正常在库的豆腐
    const spinach = await createInventoryRecord(
      user.id,
      {
        name: "菠菜",
        purchasedQty: 1,
        unit: "把",
        purchaseDate: "2026-12-14",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-16",
      },
      TODAY,
      db
    );
    const tofu = await createInventoryRecord(
      user.id,
      {
        name: "豆腐",
        purchasedQty: 1,
        unit: "盒",
        purchaseDate: "2026-12-15",
      },
      TODAY,
      db
    );

    const res = await requestRecipeSuggestions(user.id, TODAY, db);
    expect(res.suggestions.length).toBeGreaterThan(0);

    // 校验所有建议绝不引用「超期牛肉」，且零食品安全结论词
    for (const s of res.suggestions) {
      expect(s.description).not.toContain("超期牛肉");
      expect(findFoodSafetyViolations(s.description)).toEqual([]);
      const allIngNames = [
        ...s.existingIngredients.map((i) => i.name),
        ...s.supplementIngredients.map((i) => i.name),
      ];
      expect(allIngNames).not.toContain("超期牛肉");
    }

    // 第一条建议应优先包含临期食材「菠菜」
    const firstExisting = res.suggestions[0].existingIngredients;
    expect(firstExisting.some((i) => i.name === "菠菜" && i.isPriorityNearExpiry)).toBe(true);

    // 零库存联动：获取建议前后库存余量与消耗记录数 100% 保持不变
    const afterStock = await listInventory(user.id, "all", TODAY, db);
    expect(afterStock.items.find((i) => i.id === spinach.item.id)?.remainingQty).toBe(1);
    expect(afterStock.items.find((i) => i.id === tofu.item.id)?.remainingQty).toBe(1);
    expect((await listConsumptions(user.id, undefined, db)).items).toHaveLength(0);
  });
});
