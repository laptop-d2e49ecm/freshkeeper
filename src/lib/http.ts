import { AppError } from "./errors";

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "INVALID_JSON", "请求体不是有效的 JSON 格式");
  }
}
