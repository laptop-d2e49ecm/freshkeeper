import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthUser } from "@/lib/auth";
import { AppError, toErrorResponse } from "@/lib/errors";
import { parseJsonBody } from "@/lib/http";
import { batchCreateInventory } from "@/lib/services/ledger-service";

const batchSchema = z
  .object({
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(40),
          purchasedQty: z.number().positive(),
          unit: z.string().trim().min(1).max(12),
          purchaseDate: z.string().optional(),
          purchasePrice: z.number().min(0).nullable().optional(),
          shelfLifeDays: z.number().int().min(1).max(3650).nullable().optional(),
          confirmCalculatedExpiry: z.boolean().optional(),
        })
      )
      .min(1, "请至少保留 1 项食材")
      .max(30),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const user = await requireAuthUser();
    const body = await parseJsonBody(request);
    const parsed = batchSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "批量入库参数无效"
      );
    }
    const result = await batchCreateInventory(user.id, parsed.data.items);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
