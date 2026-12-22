import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthUser } from "@/lib/auth";
import { AppError, toErrorResponse } from "@/lib/errors";
import { parseJsonBody } from "@/lib/http";
import { parseReceiptImage } from "@/lib/vision/client";

const schema = z
  .object({
    image: z.string().min(20, "请上传清晰的小票或食材照片").max(8_000_000),
  })
  .strict();

export async function POST(request: Request) {
  try {
    await requireAuthUser();
    const body = await parseJsonBody(request);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "图片参数无效"
      );
    }
    const items = await parseReceiptImage(parsed.data.image);
    return NextResponse.json({ items }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
