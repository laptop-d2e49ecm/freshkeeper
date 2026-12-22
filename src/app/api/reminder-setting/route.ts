import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/auth";
import { parseJsonBody } from "@/lib/http";
import { toErrorResponse } from "@/lib/errors";
import {
  getEffectiveReminderSetting,
  saveReminderSetting,
} from "@/lib/services/inventory-service";

export async function GET() {
  try {
    const user = await requireAuthUser();
    const setting = await getEffectiveReminderSetting(user.id);
    return NextResponse.json({ reminderSetting: setting }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireAuthUser();
    const body = await parseJsonBody(request);
    const setting = await saveReminderSetting(user.id, body);
    return NextResponse.json({ reminderSetting: setting }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
