"use client";

import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";

/**
 * 原生 Android/iOS 启动初始化：
 * - 状态栏统一设为暖奶油背景 (#FAF7F2) + 深色图标文字，不遮挡页面内容
 * - 首屏渲染就绪后平滑隐藏 Splash Screen
 */
export async function initNativeChrome(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: "#FAF7F2" });
    await StatusBar.setStyle({ style: Style.Light });
  } catch {
    // 忽略不支持状态栏 API 的环境
  }
  try {
    await SplashScreen.hide();
  } catch {
    // ignore
  }
}

/**
 * 接管 Android 硬件/手势返回键：
 * onBack() 返回 true 表示已被页面消化（如关闭弹窗或切回首页）；
 * 返回 false 时触发「2 秒内再按一次退出应用」。
 */
export function registerAndroidBackHandler(
  onBack: () => boolean,
  onPromptExit: () => void
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let lastBackAt = 0;
  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  CapApp.addListener("backButton", () => {
    const handled = onBack();
    if (handled) return;

    const now = Date.now();
    if (now - lastBackAt < 2000) {
      CapApp.exitApp();
    } else {
      lastBackAt = now;
      onPromptExit();
    }
  }).then((handle) => {
    if (removed) {
      handle.remove().catch(() => {});
    } else {
      listenerHandle = handle;
    }
  });

  return () => {
    removed = true;
    listenerHandle?.remove().catch(() => {});
  };
}
