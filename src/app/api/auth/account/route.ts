import { NextResponse } from "next/server";
import { z } from "zod";
import { clearSessionCookie, requireAuthUser } from "@/lib/auth";
import { toErrorResponse, AppError } from "@/lib/errors";
import { parseJsonBody } from "@/lib/http";
import { deleteAccount } from "@/lib/services/account-service";

const deleteAccountSchema = z
  .object({
    password: z.string().min(1, "请输入当前密码以确认注销"),
  })
  .strict();

export async function DELETE(request: Request) {
  try {
    const user = await requireAuthUser();
    const raw = await parseJsonBody(request);
    const parsed = deleteAccountSchema.safeParse(raw);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "参数校验失败"
      );
    }

    await deleteAccount(user.id, parsed.data.password);
    await clearSessionCookie();
    return NextResponse.json(
      { ok: true, message: "账号及关联数据已永久清除" },
      { status: 200 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
