import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";
import { PrismaClient } from "@prisma/client";
import { registerUser } from "@/lib/services/auth-service";
import { createInventoryRecord, recordConsumption } from "@/lib/services/inventory-service";
import { createSavedRecipe } from "@/lib/services/saved-recipe-service";
import { deleteAccount } from "@/lib/services/account-service";
import { signSessionToken, verifySessionToken } from "@/lib/auth";

let tmpDbPath = "";
let db: PrismaClient;

beforeAll(async () => {
  process.env.SESSION_SECRET =
    "test-session-secret-at-least-32-bytes-long-freshkeeper-v23";

  tmpDbPath = path.join(
    os.tmpdir(),
    `freshkeeper-v23-test-${Date.now()}-${Math.random().toString(36).slice(2)}.db`
  );
  const testDbUrl = `file:${tmpDbPath}`;
  const prismaCli = path.join(
    process.cwd(),
    "node_modules",
    "prisma",
    "build",
    "index.js"
  );
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: testDbUrl },
    stdio: "pipe",
  });

  db = new PrismaClient({
    datasources: { db: { url: testDbUrl } },
  });
  await db.$connect();
});

afterAll(async () => {
  await db.$disconnect();
  if (tmpDbPath && fs.existsSync(tmpDbPath)) {
    fs.unlinkSync(tmpDbPath);
  }
});

describe("FreshKeeper v2.3 验收测试（App Store 合规：注销账号与移动端鉴权）", () => {
  it("[TC-23-01 & TC-23-02] 注销账号需校验密码，校验通过后彻底级联清除本人数据且 0 影响其他用户", async () => {
    const userA = await registerUser(
      { username: `del_user_a_${Date.now()}`, password: "PasswordA123!" },
      db
    );
    const userB = await registerUser(
      { username: `del_user_b_${Date.now()}`, password: "PasswordB123!" },
      db
    );

    const TODAY = "2026-12-22";

    const itemA = await createInventoryRecord(
      userA.id,
      {
        name: "A的牛奶",
        purchasedQty: 2,
        unit: "盒",
        purchaseDate: "2026-12-20",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-28",
        purchasePrice: 12,
      },
      TODAY,
      db
    );
    await recordConsumption(
      userA.id,
      itemA.item.id,
      { consumedQty: 1, reason: "DIRECT_EAT", consumedDate: "2026-12-21" },
      TODAY,
      db
    );
    await createSavedRecipe(
      userA.id,
      {
        title: "A的番茄炒蛋",
        sourceUrl: "https://www.xiaohongshu.com/explore/123456",
        ingredients: ["番茄", "鸡蛋"],
        steps: ["炒蛋", "下番茄"],
      },
      db
    );

    await createInventoryRecord(
      userB.id,
      {
        name: "B的鸡蛋",
        purchasedQty: 6,
        unit: "个",
        purchaseDate: "2026-12-20",
        expiryMode: "DIRECT_INPUT",
        expiryDate: "2026-12-30",
      },
      TODAY,
      db
    );

    // TC-23-01: 错误密码必须被拒绝，且不删除数据
    await expect(
      deleteAccount(userA.id, "WrongPassword!", db)
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(await db.user.findUnique({ where: { id: userA.id } })).not.toBeNull();

    // TC-23-02: 正确密码彻底删除 A 的全部关联数据
    await deleteAccount(userA.id, "PasswordA123!", db);

    expect(await db.user.findUnique({ where: { id: userA.id } })).toBeNull();
    expect(await db.inventoryRecord.count({ where: { userId: userA.id } })).toBe(0);
    expect(await db.consumptionRecord.count({ where: { userId: userA.id } })).toBe(0);
    expect(await db.savedRecipe.count({ where: { userId: userA.id } })).toBe(0);
    expect(await db.reminderSetting.count({ where: { userId: userA.id } })).toBe(0);

    // 确认用户 B 的数据完全不受影响
    expect(await db.user.findUnique({ where: { id: userB.id } })).not.toBeNull();
    expect(await db.inventoryRecord.count({ where: { userId: userB.id } })).toBe(1);
  });

  it("[TC-23-03] Bearer Token 签名与防篡改校验", () => {
    const token = signSessionToken("user-mobile-123");
    const parsed = verifySessionToken(token);
    expect(parsed?.uid).toBe("user-mobile-123");

    const tampered = `${token.slice(0, -4)}xxxx`;
    expect(verifySessionToken(tampered)).toBeNull();
  });
});
