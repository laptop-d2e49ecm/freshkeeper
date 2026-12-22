import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../prisma";
import { AppError } from "../errors";
import { hashPassword, verifyPassword } from "../auth";

export const authCredentialsSchema = z
  .object({
    username: z
      .string({ required_error: "请填写用户名" })
      .trim()
      .min(2, "用户名至少需要 2 个字符")
      .max(32, "用户名最多 32 个字符")
      .regex(/^[\u4e00-\u9fa5a-zA-Z0-9_-]+$/, "用户名仅支持中文、字母、数字、下划线或短横线"),
    password: z
      .string({ required_error: "请填写登录密码" })
      .min(6, "登录密码至少需要 6 位")
      .max(72, "登录密码最多 72 位"),
  })
  .strict();

export async function registerUser(
  rawInput: unknown,
  db: PrismaClient = prisma
) {
  const { username, password } = authCredentialsSchema.parse(rawInput);

  const existing = await db.user.findUnique({
    where: { username },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, "USERNAME_TAKEN", "该用户名已存在，请直接登录或更换用户名");
  }

  const passwordHash = hashPassword(password);
  const user = await db.user.create({
    data: { username, passwordHash },
    select: { id: true, username: true },
  });
  return user;
}

export async function authenticateUser(
  rawInput: unknown,
  db: PrismaClient = prisma
) {
  const { username, password } = authCredentialsSchema.parse(rawInput);

  const user = await db.user.findUnique({
    where: { username },
    select: { id: true, username: true, passwordHash: true },
  });

  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new AppError(401, "INVALID_CREDENTIALS", "用户名或密码不正确");
  }

  return { id: user.id, username: user.username };
}
