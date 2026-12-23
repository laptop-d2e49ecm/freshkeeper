"use client";

const TOKEN_STORAGE_KEY = "fk_mobile_session_token";

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_ORIGIN?.trim() ?? "";
  return configured.replace(/\/+$/, "");
}

export function isNativeApp(): boolean {
  if (getApiBaseUrl().length > 0) return true;
  if (typeof window !== "undefined") {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
      .Capacitor;
    if (cap?.isNativePlatform?.()) return true;
  }
  return false;
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null | undefined): void {
  if (typeof window === "undefined" || !token) return;
  try {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage quota errors
  }
}

export function clearAuthToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * 统一请求封装：
 * - Web 端走同域相对路径 `/api/...` + HttpOnly Cookie；
 * - Android 原生 App 端自动指向云端 API 域名并附带 Bearer Token。
 */
export async function apiFetch(
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const base = getApiBaseUrl();
  const url = path.startsWith("http") ? path : `${base}${path}`;

  const headers = new Headers(init.headers ?? {});
  const token = getAuthToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(url, {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
  });
}
