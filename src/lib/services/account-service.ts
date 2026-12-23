import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/errors";
import { verifyPassword } from "@/lib/auth";

/**
 * FR-08-01（App Store Review Guideline 5.1.1(v)）：
 * 校验当前密码后，在单个事务中永久清除本人全部业务数据与账户记录，严禁波及其他用户。
 */
export async function deleteAccount(
  userId: string,
  password: string,
  db: PrismaClient = prisma
): Promise<void> {
  if (!password || typeof password !== "string") {
    throw new AppError(401, "INVALID_CREDENTIALS", "请输入当前账号密码以确认注销");
  }

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "当前账号不存在或已被注销");
  }

  if (!verifyPassword(password, user.passwordHash)) {
    throw new AppError(401, "INVALID_CREDENTIALS", "当前密码不正确，无法注销账号");
  }

  await db.$transaction([
    db.savedRecipe.deleteMany({ where: { userId } }),
    db.consumptionRecord.deleteMany({ where: { userId } }),
    db.inventoryRecord.deleteMany({ where: { userId } }),
    db.reminderSetting.deleteMany({ where: { userId } }),
    db.user.delete({ where: { id: userId } }),
  ]);
}
