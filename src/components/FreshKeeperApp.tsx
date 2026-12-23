"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Home,
  Refrigerator,
  BookOpen,
  User,
  Plus,
  Camera,
  Wallet,
  ChevronRight,
  ChevronDown,
  Clock,
  ExternalLink,
  Trash2,
  Pencil,
  Utensils,
  RefreshCw,
  LogOut,
  Info,
  Sparkles,
  Link2,
  CheckCircle2,
  SlidersHorizontal,
  History,
  X,
  ShieldCheck,
  WifiOff,
  UserX,
} from "lucide-react";
import type {
  AuthUserDTO,
  ConsumptionItemDTO,
  InventoryItemDTO,
  MonthlyLedgerDTO,
  OverviewDTO,
  RecipeSuggestionDTO,
  SavedRecipeDTO,
} from "./types";
import { AuthGate } from "./AuthGate";
import { AddInventorySheet } from "./AddInventorySheet";
import { ConsumeModal } from "./ConsumeModal";
import { EditInventoryModal } from "./EditInventoryModal";
import { ImportRecipeModal } from "./ImportRecipeModal";
import { ReceiptScanModal } from "./ReceiptScanModal";
import { PrivacyPolicyModal } from "./PrivacyPolicyModal";
import { extractDishTitle, pickDishVisual } from "@/lib/recipe/dish-visuals";
import { apiFetch, clearAuthToken, isNativeApp } from "@/lib/api-client";
import { initNativeChrome, registerAndroidBackHandler } from "@/lib/native-bridge";

type ActiveTab = "home" | "fridge" | "recipes" | "me";

function formatOffsetDate(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getGreetingAndDate() {
  const now = new Date();
  const hour = now.getHours();
  const greeting =
    hour < 6
      ? "夜深了"
      : hour < 11
      ? "早上好"
      : hour < 14
      ? "中午好"
      : hour < 18
      ? "下午好"
      : "晚上好";
  const weekdays = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 ${weekdays[now.getDay()]}`;
  return { greeting, dateLabel };
}

function pickFoodIcon(name: string): string {
  const map: Array<[string[], string]> = [
    [["番茄", "西红柿"], "/food/tomato.png"],
    [["蛋", "鸡蛋"], "/food/egg.png"],
    [["牛奶", "鲜奶", "酸奶"], "/food/glass_of_milk.png"],
    [["苹果"], "/food/red_apple.png"],
    [["香蕉"], "/food/banana.png"],
    [["牛油果"], "/food/avocado.png"],
    [["西兰花", "菜花"], "/food/broccoli.png"],
    [["胡萝卜", "萝卜"], "/food/carrot.png"],
    [["黄瓜", "青瓜"], "/food/cucumber.png"],
    [["土豆", "马铃薯"], "/food/potato.png"],
    [["菠菜", "青菜", "生菜", "白菜", "油麦菜"], "/food/leafy_green.png"],
    [["牛", "猪", "肉", "排骨", "肥牛"], "/food/cut_of_meat.png"],
    [["鸡", "鸡翅", "鸡胸"], "/food/poultry_leg.png"],
    [["鱼", "虾"], "/food/fish.png"],
    [["面包", "吐司"], "/food/bread.png"],
    [["黄油"], "/food/butter.png"],
    [["芝士", "奶酪"], "/food/cheese_wedge.png"],
    [["葡萄"], "/food/grapes.png"],
    [["草莓"], "/food/strawberry.png"],
    [["柠檬"], "/food/lemon.png"],
    [["橘", "橙"], "/food/tangerine.png"],
    [["饮", "汁", "茶"], "/food/beverage_box.png"],
  ];
  for (const [keys, icon] of map) {
    if (keys.some((k) => name.includes(k))) return icon;
  }
  return "/food/shopping_bags.png";
}

function platformBadge(platform: SavedRecipeDTO["platform"]) {
  if (platform === "DOUYIN") {
    return { label: "抖音", cls: "bg-[#2b2520] text-white" };
  }
  if (platform === "XIAOHONGSHU") {
    return { label: "小红书", cls: "bg-[#E04F5F] text-white" };
  }
  return { label: "网页", cls: "bg-[#eef4ec] text-[#4f6f52]" };
}

function DishCover({
  title,
  coverImage,
  size = "md",
}: {
  title: string;
  coverImage?: string | null;
  size?: "sm" | "md";
}) {
  const visual = pickDishVisual(title);
  const hCls = size === "sm" ? "h-24" : "h-32";

  if (coverImage) {
    return (
      <div className={`w-full ${hCls} rounded-2xl overflow-hidden bg-[#f3ede4]`}>
        <img
          src={coverImage}
          alt={title}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`w-full ${hCls} rounded-2xl bg-gradient-to-br ${visual.plateBg} relative overflow-hidden flex items-center justify-center`}
    >
      <div className="w-20 h-20 rounded-full bg-white/85 shadow-sm border border-white flex items-center justify-center relative">
        <img
          src={visual.primaryIcon}
          alt={title}
          className="w-12 h-12 object-contain drop-shadow-sm"
        />
        {visual.secondaryIcon && (
          <img
            src={visual.secondaryIcon}
            alt=""
            className="w-7 h-7 object-contain absolute -right-1 -bottom-1 drop-shadow-sm"
          />
        )}
      </div>
    </div>
  );
}

export function FreshKeeperApp({
  initialUser,
}: {
  initialUser: AuthUserDTO | null;
}) {
  const [user, setUser] = useState<AuthUserDTO | null>(initialUser);
  const [authChecking, setAuthChecking] = useState(initialUser === null);
  const [isOffline, setIsOffline] = useState(false);
  const [nativeMode, setNativeMode] = useState(false);
  const [tab, setTab] = useState<ActiveTab>("home");
  const [toast, setToast] = useState<string | null>(null);

  // Inventory & Overview
  const [fridgeView, setFridgeView] = useState<"all" | "priority">("all");
  const [overview, setOverview] = useState<OverviewDTO | null>(null);
  const [items, setItems] = useState<InventoryItemDTO[]>([]);
  const [homeLoading, setHomeLoading] = useState(false);
  const [homeError, setHomeError] = useState<string | null>(null);
  const [basisOpenId, setBasisOpenId] = useState<string | null>(null);

  // Modals
  const [addOpen, setAddOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [importRecipeOpen, setImportRecipeOpen] = useState(false);
  const [expandedStepsId, setExpandedStepsId] = useState<string | null>(null);
  const [ledger, setLedger] = useState<MonthlyLedgerDTO | null>(null);
  const [consumeTarget, setConsumeTarget] = useState<InventoryItemDTO | null>(null);
  const [editTarget, setEditTarget] = useState<InventoryItemDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItemDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Saved Recipes (v2.1 Douyin / Xiaohongshu import)
  const [savedRecipes, setSavedRecipes] = useState<SavedRecipeDTO[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);

  // System Recipe Suggestions
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [recipeError, setRecipeError] = useState<string | null>(null);
  const [recipes, setRecipes] = useState<RecipeSuggestionDTO[]>([]);
  const [recipeEmptyMsg, setRecipeEmptyMsg] = useState<string | null>(null);
  const [hasRequestedRecipes, setHasRequestedRecipes] = useState(false);

  // History
  const [rangePreset, setRangePreset] = useState<"all" | "7d" | "30d" | "custom">("all");
  const [customStart, setCustomStart] = useState(() => formatOffsetDate(-7));
  const [customEnd, setCustomEnd] = useState(() => formatOffsetDate(0));
  const [consumptions, setConsumptions] = useState<ConsumptionItemDTO[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyEmptyMsg, setHistoryEmptyMsg] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Settings & Compliance
  const [advanceInput, setAdvanceInput] = useState("3");
  const [savingSetting, setSavingSetting] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState("");
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    setNativeMode(isNativeApp());
    initNativeChrome();
    setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  useEffect(() => {
    if (initialUser !== null) return;
    let active = true;
    apiFetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.user) {
          setUser(data.user);
        }
      })
      .catch(() => {
        // 离线或未登录
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, [initialUser]);

  const { greeting, dateLabel } = useMemo(() => getGreetingAndDate(), []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    return registerAndroidBackHandler(
      () => {
        if (deleteAccountOpen) {
          setDeleteAccountOpen(false);
          return true;
        }
        if (privacyOpen) {
          setPrivacyOpen(false);
          return true;
        }
        if (logoutConfirm) {
          setLogoutConfirm(false);
          return true;
        }
        if (deleteTarget) {
          setDeleteTarget(null);
          return true;
        }
        if (editTarget) {
          setEditTarget(null);
          return true;
        }
        if (consumeTarget) {
          setConsumeTarget(null);
          return true;
        }
        if (importRecipeOpen) {
          setImportRecipeOpen(false);
          return true;
        }
        if (scanOpen) {
          setScanOpen(false);
          return true;
        }
        if (addOpen) {
          setAddOpen(false);
          return true;
        }
        if (tab !== "home") {
          setTab("home");
          return true;
        }
        return false;
      },
      () => showToast("再按一次返回键退出鲜食管家")
    );
  }, [
    deleteAccountOpen,
    privacyOpen,
    logoutConfirm,
    deleteTarget,
    editTarget,
    consumeTarget,
    importRecipeOpen,
    scanOpen,
    addOpen,
    tab,
    showToast,
  ]);

  const loadCoreData = useCallback(async () => {
    if (!user) return;
    setHomeLoading(true);
    setHomeError(null);
    try {
      const [ovResp, listResp, ledgerResp] = await Promise.all([
        apiFetch("/api/overview", { cache: "no-store" }),
        apiFetch(`/api/inventory?view=${fridgeView}`, { cache: "no-store" }),
        apiFetch("/api/ledger", { cache: "no-store" }),
      ]);
      if (ovResp.status === 401 || listResp.status === 401) {
        setUser(null);
        return;
      }
      const ovData = await ovResp.json();
      const listData = await listResp.json();
      const ledgerData = ledgerResp.ok ? await ledgerResp.json() : null;
      if (!ovResp.ok) {
        setHomeError(ovData?.error?.message ?? "加载库存概览失败");
        return;
      }
      if (!listResp.ok) {
        setHomeError(listData?.error?.message ?? "加载库存列表失败");
        return;
      }
      setOverview(ovData);
      setItems(listData.items ?? []);
      if (ledgerData) setLedger(ledgerData);
      setAdvanceInput(String(ovData.reminderSetting?.effectiveAdvanceDays ?? 3));
    } catch {
      setHomeError("网络连接异常，请稍后重试");
    } finally {
      setHomeLoading(false);
    }
  }, [user, fridgeView]);

  const loadSavedRecipes = useCallback(async () => {
    if (!user) return;
    setSavedLoading(true);
    try {
      const resp = await apiFetch("/api/saved-recipes", { cache: "no-store" });
      if (resp.status === 401) {
        setUser(null);
        return;
      }
      const data = await resp.json();
      if (resp.ok) {
        setSavedRecipes(data.items ?? []);
      }
    } finally {
      setSavedLoading(false);
    }
  }, [user]);

  const loadConsumptions = useCallback(async () => {
    if (!user) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      let query = "";
      if (rangePreset === "7d") {
        query = `?startDate=${formatOffsetDate(-6)}&endDate=${formatOffsetDate(0)}`;
      } else if (rangePreset === "30d") {
        query = `?startDate=${formatOffsetDate(-29)}&endDate=${formatOffsetDate(0)}`;
      } else if (rangePreset === "custom") {
        query = `?startDate=${customStart}&endDate=${customEnd}`;
      }
      const resp = await apiFetch(`/api/consumptions${query}`, { cache: "no-store" });
      if (resp.status === 401) {
        setUser(null);
        return;
      }
      const data = await resp.json();
      if (!resp.ok) {
        setHistoryError(data?.error?.message ?? "加载消耗记录失败");
        return;
      }
      setConsumptions(data.items ?? []);
      setHistoryEmptyMsg(data.emptyMessage ?? null);
    } catch {
      setHistoryError("网络连接异常，请稍后重试");
    } finally {
      setHistoryLoading(false);
    }
  }, [user, rangePreset, customStart, customEnd]);

  const fetchRecipeSuggestions = useCallback(async () => {
    if (!user) return;
    setRecipeLoading(true);
    setRecipeError(null);
    setHasRequestedRecipes(true);
    try {
      const resp = await apiFetch("/api/recipes/suggest", { method: "POST" });
      if (resp.status === 401) {
        setUser(null);
        return;
      }
      const data = await resp.json();
      if (!resp.ok) {
        setRecipeError(data?.error?.message ?? "获取菜谱建议失败");
        return;
      }
      setRecipes(data.suggestions ?? []);
      setRecipeEmptyMsg(data.emptyMessage ?? null);
    } catch {
      setRecipeError("网络连接异常，请稍后重试");
    } finally {
      setRecipeLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadCoreData();
      loadSavedRecipes();
      loadConsumptions();
    }
  }, [user, loadCoreData, loadSavedRecipes, loadConsumptions]);

  useEffect(() => {
    if (user && (tab === "recipes" || tab === "home") && !hasRequestedRecipes) {
      fetchRecipeSuggestions();
    }
  }, [user, tab, hasRequestedRecipes, fetchRecipeSuggestions]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const resp = await apiFetch(`/api/inventory/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data?.error?.message ?? "删除失败");
        return;
      }
      setDeleteTarget(null);
      showToast("已删除该食材记录（历史消耗已保留）");
      loadCoreData();
      loadSavedRecipes();
    } finally {
      setDeleting(false);
    }
  }

  async function handleDeleteSavedRecipe(id: string) {
    const resp = await apiFetch(`/api/saved-recipes/${id}`, { method: "DELETE" });
    if (resp.ok) {
      showToast("已移除该私房菜谱");
      loadSavedRecipes();
    } else {
      showToast("移除失败，请重试");
    }
  }

  async function handleSaveReminder(e: React.FormEvent) {
    e.preventDefault();
    const days = Number(advanceInput);
    if (!Number.isInteger(days) || days <= 0 || days > 365) {
      showToast("请输入 1–365 的整数天数");
      return;
    }
    setSavingSetting(true);
    try {
      const resp = await apiFetch("/api/reminder-setting", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ advanceDays: days }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data?.error?.message ?? "保存失败");
        return;
      }
      showToast(`提醒已更新：提前 ${days} 天`);
      loadCoreData();
      loadSavedRecipes();
    } finally {
      setSavingSetting(false);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore offline logout errors
    }
    clearAuthToken();
    setUser(null);
    setLogoutConfirm(false);
    setRecipes([]);
    setSavedRecipes([]);
    setHasRequestedRecipes(false);
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    setDeleteAccountError(null);
    if (!deleteAccountPassword) {
      setDeleteAccountError("请输入当前账号密码以确认注销");
      return;
    }
    setDeletingAccount(true);
    try {
      const resp = await apiFetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deleteAccountPassword }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setDeleteAccountError(data?.error?.message ?? "注销失败，请检查密码");
        return;
      }
      clearAuthToken();
      setDeleteAccountOpen(false);
      setDeleteAccountPassword("");
      setUser(null);
      setRecipes([]);
      setSavedRecipes([]);
      setHasRequestedRecipes(false);
    } catch {
      setDeleteAccountError("网络连接异常，请稍后重试");
    } finally {
      setDeletingAccount(false);
    }
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#faf7f2] flex flex-col items-center justify-center gap-3">
        <div className="text-[26px] font-bold tracking-tight text-[#c96a3b]">
          鲜食管家
        </div>
        <p className="text-xs text-[#9e9388]">正在进入你的独居小厨房...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onSuccess={(u) => {
          setUser(u);
          setTab("home");
          showToast(`欢迎回到独居小厨房，${u.username}`);
        }}
      />
    );
  }

  const inStockCount = overview?.inStockCount ?? 0;
  const priorityCount = overview?.priorityCount ?? 0;
  const consumptionCount = consumptions.length;

  return (
    <div className="min-h-screen bg-[#f2ece3] flex justify-center">
      {/* Mobile-First App Shell */}
      <div
        className="w-full max-w-[440px] min-h-screen bg-[#faf7f2] relative flex flex-col shadow-[0_0_50px_rgba(74,53,37,0.06)]"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        {/* Toast */}
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#2b2520] text-[#faf7f2] text-xs font-medium shadow-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#c96a3b]" />
            {toast}
          </div>
        )}

        {/* Offline Banner (FR-08-03) */}
        {isOffline && (
          <div className="bg-[#fbf0e8] border-b border-[#c96a3b]/20 px-4 py-2 text-xs text-[#c96a3b] flex items-center justify-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            当前网络已断开，恢复连接后可继续同步数据
          </div>
        )}

        {/* ==================== STICKY TOP NAV BAR (WEB MODE) ==================== */}
        {!nativeMode && (
          <nav className="sticky top-0 z-40 bg-[#faf7f2]/95 backdrop-blur-md border-b border-[rgba(120,92,68,0.1)] px-3 py-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 flex-1">
                <button
                  type="button"
                  onClick={() => setTab("home")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-medium transition ${
                    tab === "home"
                      ? "bg-[#2b2520] text-[#faf7f2] shadow-sm"
                      : "text-[#6f645b] hover:bg-white/70"
                  }`}
                >
                  <Home className="w-3.5 h-3.5 shrink-0" />
                  <span>首页</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("fridge")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-medium transition ${
                    tab === "fridge"
                      ? "bg-[#2b2520] text-[#faf7f2] shadow-sm"
                      : "text-[#6f645b] hover:bg-white/70"
                  }`}
                >
                  <Refrigerator className="w-3.5 h-3.5 shrink-0" />
                  <span>冰箱</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("recipes")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-medium transition ${
                    tab === "recipes"
                      ? "bg-[#2b2520] text-[#faf7f2] shadow-sm"
                      : "text-[#6f645b] hover:bg-white/70"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>菜谱</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("me")}
                  className={`flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded-full text-xs font-medium transition ${
                    tab === "me"
                      ? "bg-[#2b2520] text-[#faf7f2] shadow-sm"
                      : "text-[#6f645b] hover:bg-white/70"
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span>我的</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-xs font-medium shadow-[0_4px_12px_rgba(201,106,59,0.3)] transition active:scale-95"
                aria-label="拍小票或食材"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>拍照</span>
              </button>
            </div>
          </nav>
        )}

        {/* Scrollable Content */}
        <main className="flex-1 px-5 pt-4 pb-24 space-y-5">
          {/* ==================== TAB 1: HOME ==================== */}
          {tab === "home" && (
            <div className="space-y-5 animate-card-enter">
              {/* Brand Top Bar */}
              <header className="flex items-start justify-between">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[22px] font-bold tracking-tight text-[#c96a3b]">
                      鲜食管家
                    </span>
                    <span className="font-editorial italic text-sm text-[#9e9388]">
                      FreshKeeper
                    </span>
                  </div>
                  <p className="text-xs text-[#9e9388] mt-0.5">{dateLabel} · 独居一人食</p>
                </div>
                <button
                  type="button"
                  onClick={() => setImportRecipeOpen(true)}
                  className="text-xs px-3 py-1.5 rounded-full bg-white border border-[rgba(120,92,68,0.12)] text-[#6f645b] hover:text-[#c96a3b] hover:border-[#c96a3b]/30 flex items-center gap-1 transition"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#c96a3b]" />
                  存视频菜谱
                </button>
              </header>

              {/* Hero Greeting Block */}
              <section className="flex items-center justify-between gap-3 pt-1">
                <div className="space-y-2.5 flex-1">
                  <div>
                    <h1 className="text-[24px] font-bold text-[#2b2520] leading-snug">
                      {greeting}，{user.username}
                    </h1>
                    <p className="text-[13px] text-[#6f645b] mt-1">
                      {inStockCount === 0
                        ? "你的小冰箱还是空的，先记下第一样食材吧~"
                        : priorityCount > 0
                        ? `有 ${priorityCount} 样食材快到期，今晚先吃掉它们！`
                        : `冰箱里有 ${inStockCount} 样食材，状态都很新鲜`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setScanOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-xs font-medium shadow-[0_6px_16px_rgba(201,106,59,0.28)] transition"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      拍小票 / 拍菜入库
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddOpen(true)}
                      className="text-xs text-[#6f645b] hover:text-[#c96a3b] px-2 py-1.5"
                    >
                      手动记一笔
                    </button>
                  </div>
                </div>

                <div className="w-28 h-28 rounded-3xl bg-gradient-to-br from-[#fbf0e8] to-[#eef4ec] border border-white shadow-sm flex items-center justify-center relative shrink-0">
                  <img
                    src="/food/tomato.png"
                    alt=""
                    className="w-12 h-12 object-contain -translate-x-2 translate-y-1 drop-shadow-sm"
                  />
                  <img
                    src="/food/leafy_green.png"
                    alt=""
                    className="w-11 h-11 object-contain absolute right-2 top-3 drop-shadow-sm"
                  />
                  <img
                    src="/food/egg.png"
                    alt=""
                    className="w-8 h-8 object-contain absolute right-3 bottom-3 drop-shadow-sm"
                  />
                </div>
              </section>

              {/* Fridge Overview Card (3 Big Numbers) */}
              <section className="fk-card rounded-3xl p-4">
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="text-[15px] font-semibold text-[#2b2520]">
                    冰箱概况
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setFridgeView("all");
                      setTab("fridge");
                    }}
                    className="text-xs text-[#9e9388] hover:text-[#c96a3b] flex items-center gap-0.5"
                  >
                    查看冰箱 <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[rgba(120,92,68,0.09)] text-center py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFridgeView("all");
                      setTab("fridge");
                    }}
                    className="px-2"
                  >
                    <div className="text-[28px] font-bold tabular-nums text-[#4f6f52] leading-none">
                      {inStockCount}
                    </div>
                    <div className="text-xs text-[#6f645b] mt-2">在库食材</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFridgeView("priority");
                      setTab("fridge");
                    }}
                    className="px-2"
                  >
                    <div className="text-[28px] font-bold tabular-nums text-[#c96a3b] leading-none">
                      {priorityCount}
                    </div>
                    <div className="text-xs text-[#6f645b] mt-2">临期优先</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("me")}
                    className="px-2"
                  >
                    <div className="text-[28px] font-bold tabular-nums text-[#c7823b] leading-none">
                      {consumptionCount}
                    </div>
                    <div className="text-xs text-[#6f645b] mt-2">已消耗次</div>
                  </button>
                </div>
              </section>

              {/* Monthly Food Ledger Card (v2.2) */}
              <section className="fk-card rounded-3xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[15px] font-semibold text-[#2b2520] flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#c96a3b]" />
                    本月买菜账本
                  </h2>
                  <button
                    type="button"
                    onClick={() => setScanOpen(true)}
                    className="text-xs text-[#c96a3b] hover:underline"
                  >
                    + 拍小票记账
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-[#faf7f2] py-2.5 px-2">
                    <div className="text-base font-bold tabular-nums text-[#2b2520]">
                      ¥{(ledger?.totalSpent ?? 0).toFixed(1)}
                    </div>
                    <div className="text-[11px] text-[#9e9388] mt-0.5">本月买菜</div>
                  </div>
                  <div className="rounded-2xl bg-[#eef4ec]/80 py-2.5 px-2">
                    <div className="text-base font-bold tabular-nums text-[#4f6f52]">
                      ¥{(ledger?.consumedValue ?? 0).toFixed(1)}
                    </div>
                    <div className="text-[11px] text-[#6f645b] mt-0.5">已吃掉</div>
                  </div>
                  <div className="rounded-2xl bg-[#fdeceb]/70 py-2.5 px-2">
                    <div className="text-base font-bold tabular-nums text-[#c24130]">
                      ¥{(ledger?.wastedValue ?? 0).toFixed(1)}
                    </div>
                    <div className="text-[11px] text-[#c24130]/80 mt-0.5">丢弃浪费</div>
                  </div>
                </div>
              </section>

              {/* Tonight's Solo Dishes */}
              <section className="fk-card rounded-3xl p-4">
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="text-[15px] font-semibold text-[#2b2520]">
                    今晚适合吃
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("recipes")}
                    className="text-xs text-[#9e9388] hover:text-[#c96a3b] flex items-center gap-0.5"
                  >
                    查看更多 <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {savedRecipes.length > 0 || recipes.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3">
                    {savedRecipes.slice(0, 1).map((sr) => {
                      const badge = platformBadge(sr.platform);
                      return (
                        <button
                          key={sr.id}
                          type="button"
                          onClick={() => setTab("recipes")}
                          className="text-left rounded-2xl bg-[#faf7f2] p-2.5 border border-[rgba(120,92,68,0.08)] hover:border-[#c96a3b]/30 transition"
                        >
                          <DishCover title={sr.title} coverImage={sr.coverImage} size="sm" />
                          <div className="mt-2 font-semibold text-[13px] text-[#2b2520] truncate">
                            {sr.title}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#eef4ec] text-[#4f6f52]">
                              已有 {sr.matchedCount} 样
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {recipes
                      .slice(0, savedRecipes.length > 0 ? 1 : 2)
                      .map((r) => {
                        const dishName = extractDishTitle(r.description);
                        const visual = pickDishVisual(r.description);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setTab("recipes")}
                            className="text-left rounded-2xl bg-[#faf7f2] p-2.5 border border-[rgba(120,92,68,0.08)] hover:border-[#c96a3b]/30 transition"
                          >
                            <DishCover title={r.description} size="sm" />
                            <div className="mt-2 font-semibold text-[13px] text-[#2b2520] truncate">
                              {dishName}
                            </div>
                            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#fbf0e8] text-[#c96a3b]">
                                {r.allIngredientsAvailable ? "食材齐全" : "优先临期"}
                              </span>
                              <span className="text-[10px] text-[#9e9388]">
                                {visual.cookMinutes}分钟
                              </span>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#faf7f2] p-4 text-center">
                    <p className="text-xs text-[#6f645b]">
                      录入食材或粘贴一条抖音/小红书菜谱链接，解锁今晚一人食灵感
                    </p>
                    <button
                      type="button"
                      onClick={() => setImportRecipeOpen(true)}
                      className="mt-2.5 text-xs font-medium text-[#c96a3b] hover:underline"
                    >
                      + 粘贴我的第一条视频菜谱
                    </button>
                  </div>
                )}
              </section>

              {/* 3 Solo-Kitchen Mini Cards */}
              <section className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTab("recipes")}
                  className="fk-card rounded-2xl p-3 text-left hover:border-[#c96a3b]/30 transition"
                >
                  <div className="text-xs font-semibold text-[#2b2520]">私房菜谱</div>
                  <div className="text-lg font-bold text-[#c96a3b] tabular-nums mt-1">
                    {savedRecipes.length}
                    <span className="text-[11px] font-normal text-[#9e9388] ml-0.5">道</span>
                  </div>
                  <div className="text-[10px] text-[#9e9388] mt-1">抖音/小红书</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("me")}
                  className="fk-card rounded-2xl p-3 text-left hover:border-[#4f6f52]/30 transition"
                >
                  <div className="text-xs font-semibold text-[#2b2520]">提醒阈值</div>
                  <div className="text-lg font-bold text-[#4f6f52] tabular-nums mt-1">
                    {overview?.reminderSetting.effectiveAdvanceDays ?? 3}
                    <span className="text-[11px] font-normal text-[#9e9388] ml-0.5">天</span>
                  </div>
                  <div className="text-[10px] text-[#9e9388] mt-1">提前关注</div>
                </button>

                <button
                  type="button"
                  onClick={() => setTab("me")}
                  className="fk-card rounded-2xl p-3 text-left hover:border-[#c7823b]/30 transition"
                >
                  <div className="text-xs font-semibold text-[#2b2520]">消耗足迹</div>
                  <div className="text-lg font-bold text-[#c7823b] tabular-nums mt-1">
                    {consumptionCount}
                    <span className="text-[11px] font-normal text-[#9e9388] ml-0.5">次</span>
                  </div>
                  <div className="text-[10px] text-[#9e9388] mt-1">不浪费记录</div>
                </button>
              </section>
            </div>
          )}

          {/* ==================== TAB 2: FRIDGE ==================== */}
          {tab === "fridge" && (
            <div className="space-y-4 animate-card-enter">
              <header className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-[22px] font-bold text-[#2b2520]">我的冰箱</h1>
                  <p className="text-xs text-[#6f645b] mt-0.5">
                    掌握食材状态，独居也能吃得新鲜不浪费
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setScanOpen(true)}
                    className="px-3 py-2 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-xs font-medium flex items-center gap-1 shadow-sm transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    拍照录
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddOpen(true)}
                    className="px-3 py-2 rounded-full bg-white border border-[rgba(120,92,68,0.16)] text-[#2b2520] hover:border-[#c96a3b]/40 text-xs font-medium flex items-center gap-1 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    手动
                  </button>
                </div>
              </header>

              {/* Filter Pills */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFridgeView("all")}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition ${
                    fridgeView === "all"
                      ? "bg-[#2b2520] text-white"
                      : "bg-white text-[#6f645b] border border-[rgba(120,92,68,0.12)]"
                  }`}
                >
                  全部在库（{inStockCount}）
                </button>
                <button
                  type="button"
                  onClick={() => setFridgeView("priority")}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition flex items-center gap-1 ${
                    fridgeView === "priority"
                      ? "bg-[#c96a3b] text-white"
                      : "bg-white text-[#6f645b] border border-[rgba(120,92,68,0.12)]"
                  }`}
                >
                  优先处理
                  {priorityCount > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                        fridgeView === "priority"
                          ? "bg-white/25 text-white"
                          : "bg-[#fbf0e8] text-[#c96a3b]"
                      }`}
                    >
                      {priorityCount}
                    </span>
                  )}
                </button>
              </div>

              {homeError && (
                <div className="rounded-2xl bg-[#fdeceb] text-[#c24130] text-xs px-4 py-3">
                  {homeError}
                </div>
              )}

              {homeLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-24 rounded-2xl bg-white/70 animate-pulse border border-[rgba(120,92,68,0.08)]"
                    />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="fk-card rounded-3xl px-6 py-12 text-center space-y-3">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-[#fbf0e8] flex items-center justify-center">
                    <img
                      src="/food/shopping_bags.png"
                      alt=""
                      className="w-10 h-10 object-contain"
                    />
                  </div>
                  <h3 className="text-base font-semibold text-[#2b2520]">
                    {fridgeView === "priority"
                      ? "太棒了，暂时没有临期食材"
                      : "从第一份食材开始"}
                  </h3>
                  <p className="text-xs text-[#6f645b]">
                    {fridgeView === "priority"
                      ? "当前在库食材都在安全期限内，继续保持~"
                      : "记下刚买回来的菜和保质期，鲜食管家帮你盯紧"}
                  </p>
                  <div className="flex flex-col items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setScanOpen(true)}
                      className="w-full max-w-[240px] py-3 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5 transition"
                    >
                      <Camera className="w-4 h-4" />
                      拍照录食材（拍菜 / 小票）
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddOpen(true)}
                      className="text-xs font-medium text-[#6f645b] hover:text-[#c96a3b] py-1"
                    >
                      手动添加
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {items.map((item) => {
                    const ev = item.expiryEvaluation;
                    const urgent = ev.isExpired || ev.isNearExpiry;
                    return (
                      <div
                        key={item.id}
                        className={`fk-card rounded-2xl p-3.5 transition ${
                          ev.isExpired
                            ? "border-[#c24130]/40 bg-[#fffaf9]"
                            : ev.isNearExpiry
                            ? "border-[#c96a3b]/40"
                            : ""
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-[#faf7f2] border border-[rgba(120,92,68,0.08)] flex items-center justify-center shrink-0">
                            <img
                              src={pickFoodIcon(item.name)}
                              alt={item.name}
                              className="w-8 h-8 object-contain"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-[15px] font-semibold text-[#2b2520] truncate">
                                {item.name}
                              </h3>
                              <span className="text-sm font-bold tabular-nums text-[#2b2520] shrink-0">
                                {item.remainingQty} {item.unit}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                                  ev.isExpired
                                    ? "bg-[#fdeceb] text-[#c24130]"
                                    : ev.isNearExpiry
                                    ? "bg-[#fbf0e8] text-[#c96a3b]"
                                    : "bg-[#eef4ec] text-[#4f6f52]"
                                }`}
                              >
                                {ev.dateStatusLabel}
                              </span>
                              <span className="text-[11px] text-[#9e9388]">
                                购于 {item.purchaseDate}
                              </span>
                              {ev.basisSummary && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setBasisOpenId(basisOpenId === item.id ? null : item.id)
                                  }
                                  className="text-[11px] text-[#9e9388] hover:text-[#2b2520] inline-flex items-center gap-0.5"
                                >
                                  <Info className="w-3 h-3" />
                                  依据
                                </button>
                              )}
                            </div>

                            {basisOpenId === item.id && ev.basisSummary && (
                              <p className="mt-2 text-[11px] text-[#6f645b] bg-[#faf7f2] rounded-xl px-2.5 py-1.5">
                                {ev.basisSummary}
                              </p>
                            )}

                            <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[rgba(120,92,68,0.08)]">
                              <button
                                type="button"
                                onClick={() => setConsumeTarget(item)}
                                className={`text-xs font-medium px-3 py-1 rounded-full inline-flex items-center gap-1 transition ${
                                  urgent
                                    ? "bg-[#c96a3b] text-white hover:bg-[#b2582c]"
                                    : "bg-[#eef4ec] text-[#4f6f52] hover:bg-[#e1ecde]"
                                }`}
                              >
                                <Utensils className="w-3 h-3" />
                                记录消耗
                              </button>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setEditTarget(item)}
                                  className="p-1.5 rounded-lg text-[#9e9388] hover:text-[#2b2520] hover:bg-[#faf7f2]"
                                  aria-label="修改"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(item)}
                                  className="p-1.5 rounded-lg text-[#9e9388] hover:text-[#c24130] hover:bg-[#fdeceb]"
                                  aria-label="删除"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== TAB 3: RECIPES ==================== */}
          {tab === "recipes" && (
            <div className="space-y-5 animate-card-enter">
              <header className="flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <h1 className="text-[22px] font-bold text-[#2b2520]">菜谱</h1>
                  <span className="font-editorial italic text-sm text-[#9e9388]">
                    Solo Recipes
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setImportRecipeOpen(true)}
                  className="px-3.5 py-2 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-xs font-medium flex items-center gap-1 shadow-sm transition"
                >
                  <Camera className="w-3.5 h-3.5" />
                  传截图 / 贴链接
                </button>
              </header>

              {/* My Saved Video Recipes (Douyin / Xiaohongshu) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[#2b2520]">
                    我的私房菜谱
                  </h2>
                  <span className="text-[11px] text-[#9e9388]">
                    自动比对当前冰箱库存
                  </span>
                </div>

                {savedLoading ? (
                  <div className="h-32 rounded-3xl bg-white/70 animate-pulse" />
                ) : savedRecipes.length === 0 ? (
                  <div className="fk-card rounded-3xl p-4 flex items-center gap-3.5">
                    <div className="w-16 h-20 rounded-2xl bg-[#fbf0e8] border border-[#c96a3b]/20 flex flex-col items-center justify-center shrink-0 text-center px-1">
                      <span className="text-[10px] font-editorial italic text-[#c96a3b]">
                        solo
                      </span>
                      <span className="text-xs font-bold text-[#2b2520] leading-tight mt-0.5">
                        私房
                        <br />
                        菜谱
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-semibold text-[#2b2520]">
                        把抖音、小红书想做的菜存进来
                      </h3>
                      <p className="text-xs text-[#6f645b] mt-1">
                        粘贴分享口令，自动对照你的冰箱标出已有和缺少的食材
                      </p>
                      <button
                        type="button"
                        onClick={() => setImportRecipeOpen(true)}
                        className="mt-2 text-xs font-semibold text-[#c96a3b] hover:underline"
                      >
                        粘贴第一条视频链接 →
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {savedRecipes.map((sr) => {
                      const badge = platformBadge(sr.platform);
                      return (
                        <div key={sr.id} className="fk-card rounded-3xl p-3.5 space-y-3">
                          <div className="flex gap-3">
                            <div className="w-24 shrink-0">
                              <DishCover
                                title={sr.title}
                                coverImage={sr.coverImage}
                                size="sm"
                              />
                            </div>
                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="text-[15px] font-semibold text-[#2b2520] leading-snug line-clamp-2">
                                    {sr.title}
                                  </h3>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteSavedRecipe(sr.id)}
                                    className="text-[#9e9388] hover:text-[#c24130] p-1 shrink-0"
                                    aria-label="删除私房菜谱"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                  {sr.difficulty && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#f3ede4] text-[#6f645b] font-medium">
                                      {sr.difficulty}
                                    </span>
                                  )}
                                  {sr.cookMinutes && (
                                    <span className="text-[11px] text-[#6f645b] inline-flex items-center gap-0.5">
                                      <Clock className="w-3 h-3" />
                                      {sr.cookMinutes}分钟
                                    </span>
                                  )}
                                  {sr.hasNearExpiryMatch && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#fbf0e8] text-[#c96a3b] font-medium">
                                      可清临期
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between mt-2">
                                <span className="text-[11px] font-medium text-[#4f6f52]">
                                  冰箱已有 {sr.matchedCount} 样
                                  {sr.missingCount > 0 && (
                                    <span className="text-[#9e9388]">
                                      {" "}
                                      · 缺 {sr.missingCount} 样
                                    </span>
                                  )}
                                </span>
                                {sr.sourceUrl && (
                                  <a
                                    href={sr.sourceUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium text-[#c96a3b] hover:underline inline-flex items-center gap-1"
                                  >
                                    看原视频
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          {sr.ingredientMatches.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[rgba(120,92,68,0.08)]">
                              {sr.ingredientMatches.map((ing) => (
                                <span
                                  key={ing.name}
                                  className={`text-[11px] px-2.5 py-0.5 rounded-full ${
                                    ing.isPriorityNearExpiry
                                      ? "bg-[#fbf0e8] text-[#c96a3b] font-medium"
                                      : ing.inStock
                                      ? "bg-[#eef4ec] text-[#4f6f52]"
                                      : "bg-[#f3ede4] text-[#9e9388]"
                                  }`}
                                >
                                  {ing.inStock ? "✓ " : "缺 "}
                                  {ing.name}
                                  {ing.isPriorityNearExpiry ? " (临期)" : ""}
                                </span>
                              ))}
                            </div>
                          )}

                          {sr.steps && sr.steps.length > 0 && (
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedStepsId(
                                    expandedStepsId === sr.id ? null : sr.id
                                  )
                                }
                                className="text-xs font-medium text-[#6f645b] hover:text-[#c96a3b] inline-flex items-center gap-1"
                              >
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition ${
                                    expandedStepsId === sr.id ? "rotate-180" : ""
                                  }`}
                                />
                                {expandedStepsId === sr.id
                                  ? "收起做法步骤"
                                  : `查看做法步骤（${sr.steps.length} 步）`}
                              </button>
                              {expandedStepsId === sr.id && (
                                <ol className="mt-2 space-y-1.5 text-xs text-[#6f645b] list-decimal list-inside bg-[#faf7f2] rounded-2xl p-3">
                                  {sr.steps.map((step, i) => (
                                    <li key={i} className="leading-relaxed">
                                      {step}
                                    </li>
                                  ))}
                                </ol>
                              )}
                            </div>
                          )}

                          {sr.note && (
                            <p className="text-[11px] text-[#6f645b] bg-[#faf7f2] rounded-xl px-3 py-1.5">
                              秘诀：{sr.note}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* System Inventory-Based Recommendations */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-[#2b2520] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#c96a3b]" />
                    清冰箱一人食推荐
                  </h2>
                  <button
                    type="button"
                    onClick={fetchRecipeSuggestions}
                    disabled={recipeLoading}
                    className="text-xs text-[#6f645b] hover:text-[#c96a3b] inline-flex items-center gap-1"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${recipeLoading ? "animate-spin" : ""}`}
                    />
                    换一批
                  </button>
                </div>

                {recipeError && (
                  <div className="rounded-2xl bg-[#fdeceb] text-[#c24130] text-xs px-4 py-3">
                    {recipeError}
                  </div>
                )}

                {recipeLoading ? (
                  <div className="grid grid-cols-2 gap-3">
                    {[1, 2].map((n) => (
                      <div key={n} className="h-52 rounded-3xl bg-white/70 animate-pulse" />
                    ))}
                  </div>
                ) : recipes.length === 0 ? (
                  <div className="fk-card rounded-3xl p-6 text-center space-y-2">
                    <p className="text-xs text-[#6f645b]">
                      {recipeEmptyMsg ?? "先录入几样在库食材，系统就能为你推荐快手一人食"}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {recipes.map((r) => {
                      const dishName = extractDishTitle(r.description);
                      const visual = pickDishVisual(r.description);
                      return (
                        <div
                          key={r.id}
                          className="fk-card rounded-3xl p-3 flex flex-col justify-between space-y-2.5"
                        >
                          <div>
                            <DishCover title={r.description} size="sm" />
                            <h3 className="text-[14px] font-semibold text-[#2b2520] mt-2.5 leading-snug">
                              {dishName}
                            </h3>
                            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#9e9388]">
                              <span>{visual.cookMinutes}分钟</span>
                              <span>·</span>
                              <span>{visual.tag}</span>
                            </div>
                            <p className="text-[11px] text-[#6f645b] mt-1.5 line-clamp-2">
                              {r.description}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-1 pt-2 border-t border-[rgba(120,92,68,0.08)]">
                            {r.existingIngredients.slice(0, 3).map((ing) => (
                              <span
                                key={ing.id}
                                className={`text-[10px] px-2 py-0.5 rounded-full ${
                                  ing.isPriorityNearExpiry
                                    ? "bg-[#fbf0e8] text-[#c96a3b] font-medium"
                                    : "bg-[#eef4ec] text-[#4f6f52]"
                                }`}
                              >
                                {ing.name}
                              </span>
                            ))}
                            {r.supplementIngredients.slice(0, 2).map((ing) => (
                              <span
                                key={ing.id}
                                className="text-[10px] px-2 py-0.5 rounded-full bg-[#f3ede4] text-[#9e9388]"
                              >
                                补:{ing.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-[11px] text-[#9e9388] text-center pt-1">
                  菜谱仅基于未超期在库食材提供参考，不构成食品安全判断，也不会自动扣减库存
                </p>
              </section>
            </div>
          )}

          {/* ==================== TAB 4: ME & HISTORY ==================== */}
          {tab === "me" && (
            <div className="space-y-5 animate-card-enter">
              {/* Consumer-Grade Profile Header Card */}
              <section className="fk-card rounded-3xl p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#c96a3b] to-[#d98a5b] text-white font-bold text-xl flex items-center justify-center shadow-sm shrink-0 uppercase">
                    {user.username.slice(0, 1)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h1 className="text-[20px] font-bold text-[#2b2520] truncate">
                      {user.username}
                    </h1>
                    <p className="text-xs text-[#9e9388] mt-0.5">
                      鲜食管家 · 把独居小厨房照顾好
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 divide-x divide-[rgba(120,92,68,0.09)] pt-3 border-t border-[rgba(120,92,68,0.08)] text-center">
                  <div>
                    <div className="text-base font-bold tabular-nums text-[#2b2520]">
                      {inStockCount}
                    </div>
                    <div className="text-[11px] text-[#9e9388] mt-0.5">在库食材</div>
                  </div>
                  <div>
                    <div className="text-base font-bold tabular-nums text-[#2b2520]">
                      {savedRecipes.length}
                    </div>
                    <div className="text-[11px] text-[#9e9388] mt-0.5">私房菜谱</div>
                  </div>
                  <div>
                    <div className="text-base font-bold tabular-nums text-[#c96a3b]">
                      ¥{(ledger?.totalSpent ?? 0).toFixed(0)}
                    </div>
                    <div className="text-[11px] text-[#9e9388] mt-0.5">本月买菜</div>
                  </div>
                </div>
              </section>

              {/* Reminder Setting Card */}
              <section className="fk-card rounded-3xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#c96a3b]" />
                    <h2 className="text-sm font-semibold text-[#2b2520]">
                      临期提醒设置
                    </h2>
                  </div>
                  <span className="text-[11px] text-[#4f6f52] bg-[#eef4ec] px-2.5 py-0.5 rounded-full font-medium">
                    当前提前 {overview?.reminderSetting.effectiveAdvanceDays ?? 3} 天
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {["1", "3", "5", "7"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setAdvanceInput(d)}
                      className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition ${
                        advanceInput === d
                          ? "bg-[#fbf0e8] text-[#c96a3b] border border-[#c96a3b]/30"
                          : "bg-[#faf7f2] text-[#6f645b] border border-transparent"
                      }`}
                    >
                      提前 {d} 天
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSaveReminder} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={advanceInput}
                    onChange={(e) => setAdvanceInput(e.target.value)}
                    className="w-20 rounded-xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] px-3 py-2 text-sm font-semibold text-[#2b2520] tabular-nums focus:bg-white focus:border-[#c96a3b] focus:outline-none"
                  />
                  <span className="text-xs text-[#6f645b]">天前提醒我</span>
                  <button
                    type="submit"
                    disabled={savingSetting}
                    className="ml-auto px-4 py-2 rounded-full bg-[#2b2520] hover:bg-[#3f3730] text-white text-xs font-medium disabled:opacity-50 transition"
                  >
                    {savingSetting ? "保存中..." : "保存"}
                  </button>
                </form>
                {overview?.reminderSetting.statusNote && (
                  <p className="text-[11px] text-[#9e9388]">
                    {overview.reminderSetting.statusNote}
                  </p>
                )}
              </section>

              {/* Consumption History */}
              <section className="fk-card rounded-3xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#2b2520] flex items-center gap-1.5">
                    <History className="w-4 h-4 text-[#4f6f52]" />
                    消耗记录
                  </h2>
                  <span className="text-[11px] text-[#9e9388]">
                    共 {consumptions.length} 条
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ["all", "全部"],
                      ["7d", "近 7 天"],
                      ["30d", "近 30 天"],
                      ["custom", "自定义"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setRangePreset(val)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                        rangePreset === val
                          ? "bg-[#4f6f52] text-white"
                          : "bg-[#faf7f2] text-[#6f645b]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {rangePreset === "custom" && (
                  <div className="flex items-center gap-2 text-xs">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="flex-1 rounded-xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] px-2.5 py-1.5"
                    />
                    <span className="text-[#9e9388]">至</span>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="flex-1 rounded-xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] px-2.5 py-1.5"
                    />
                  </div>
                )}

                {historyError && (
                  <p className="text-xs text-[#c24130]">{historyError}</p>
                )}

                {historyLoading ? (
                  <div className="h-20 rounded-2xl bg-[#faf7f2] animate-pulse" />
                ) : consumptions.length === 0 ? (
                  <p className="text-xs text-[#9e9388] text-center py-6">
                    {historyEmptyMsg ?? "还没有消耗记录，吃完食材记得来打卡哦"}
                  </p>
                ) : (
                  <div className="divide-y divide-[rgba(120,92,68,0.08)]">
                    {consumptions.map((c) => (
                      <div
                        key={c.id}
                        className="py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-medium text-[#2b2520]">
                            {c.ingredientName}
                          </div>
                          <div className="text-[11px] text-[#9e9388] mt-0.5">
                            {c.consumedDate} · {c.reasonLabel}
                          </div>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[#4f6f52]">
                          -{c.consumedQty} {c.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Privacy & Account Compliance (App Store Guideline 5.1.1(v)) */}
              <section className="fk-card rounded-3xl divide-y divide-[rgba(120,92,68,0.08)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-medium text-[#2b2520] hover:bg-[#faf7f2]/60 transition"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#4f6f52]" />
                    隐私政策与服务说明
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#9e9388]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteAccountPassword("");
                    setDeleteAccountError(null);
                    setDeleteAccountOpen(true);
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-medium text-[#c24130] hover:bg-[#fdeceb]/40 transition"
                >
                  <span className="flex items-center gap-2">
                    <UserX className="w-4 h-4" />
                    注销账号并永久删除数据
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#9e9388]" />
                </button>
              </section>

              {/* Standard Mobile App Logout Button */}
              <button
                type="button"
                onClick={() => setLogoutConfirm(true)}
                className="w-full py-3.5 rounded-2xl bg-white border border-[rgba(120,92,68,0.12)] text-xs font-medium text-[#6f645b] hover:text-[#2b2520] hover:bg-[#faf7f2] flex items-center justify-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                退出当前账号
              </button>
            </div>
          )}
        </main>

        {/* ==================== BOTTOM 5-SLOT NAV BAR (NATIVE ANDROID APP MODE) ==================== */}
        {nativeMode && (
          <nav
            className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] bg-white/95 backdrop-blur-md border-t border-[rgba(120,92,68,0.1)] px-3 pt-2 z-40"
            style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
          >
            <div className="grid grid-cols-5 items-end">
              <button
                type="button"
                onClick={() => setTab("home")}
                className={`flex flex-col items-center gap-1 text-[11px] font-medium transition ${
                  tab === "home" ? "text-[#c96a3b]" : "text-[#9e9388]"
                }`}
              >
                <Home className="w-5 h-5" />
                首页
              </button>

              <button
                type="button"
                onClick={() => setTab("fridge")}
                className={`flex flex-col items-center gap-1 text-[11px] font-medium transition ${
                  tab === "fridge" ? "text-[#c96a3b]" : "text-[#9e9388]"
                }`}
              >
                <Refrigerator className="w-5 h-5" />
                冰箱
              </button>

              <div className="flex justify-center -mt-7">
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  className="w-14 h-14 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white shadow-[0_8px_22px_rgba(201,106,59,0.42)] ring-4 ring-[#faf7f2] flex flex-col items-center justify-center transition active:scale-95"
                  aria-label="拍小票或食材"
                >
                  <Camera className="w-5 h-5" />
                  <span className="text-[10px] font-medium leading-none mt-0.5">
                    拍照录
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setTab("recipes")}
                className={`flex flex-col items-center gap-1 text-[11px] font-medium transition ${
                  tab === "recipes" ? "text-[#c96a3b]" : "text-[#9e9388]"
                }`}
              >
                <BookOpen className="w-5 h-5" />
                菜谱
              </button>

              <button
                type="button"
                onClick={() => setTab("me")}
                className={`flex flex-col items-center gap-1 text-[11px] font-medium transition ${
                  tab === "me" ? "text-[#c96a3b]" : "text-[#9e9388]"
                }`}
              >
                <User className="w-5 h-5" />
                我的
              </button>
            </div>
          </nav>
        )}

        {/* Privacy Policy Modal */}
        <PrivacyPolicyModal
          open={privacyOpen}
          onClose={() => setPrivacyOpen(false)}
        />

        {/* Delete Account Confirm Modal */}
        {deleteAccountOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2520]/45 p-4">
            <form
              onSubmit={handleDeleteAccount}
              className="animate-modal-rise w-full max-w-xs rounded-3xl bg-white p-5 space-y-3.5 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#c24130]">
                  永久注销账号？
                </h3>
                <button
                  type="button"
                  onClick={() => setDeleteAccountOpen(false)}
                  className="text-[#9e9388]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#6f645b] leading-relaxed">
                注销后，你的所有食材库存、消耗历史、买菜账本与私房菜谱将被<strong>永久清除且无法恢复</strong>。请输入当前登录密码确认操作：
              </p>
              <input
                type="password"
                value={deleteAccountPassword}
                onChange={(e) => setDeleteAccountPassword(e.target.value)}
                placeholder="输入当前账号密码"
                className="w-full rounded-xl bg-[#faf7f2] border border-[rgba(120,92,68,0.16)] px-3.5 py-2.5 text-xs text-[#2b2520] focus:bg-white focus:border-[#c24130] focus:outline-none"
              />
              {deleteAccountError && (
                <p className="text-xs text-[#c24130]">{deleteAccountError}</p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteAccountOpen(false)}
                  className="flex-1 py-2.5 rounded-full bg-[#faf7f2] text-xs font-medium text-[#6f645b]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={deletingAccount}
                  className="flex-1 py-2.5 rounded-full bg-[#c24130] text-white text-xs font-medium disabled:opacity-50"
                >
                  {deletingAccount ? "注销中..." : "确认永久注销"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modals */}
        <ReceiptScanModal
          open={scanOpen}
          onClose={() => setScanOpen(false)}
          onSwitchManual={() => setAddOpen(true)}
          onImported={(count) => {
            showToast(`已批量入库 ${count} 项食材，账本已更新！`);
            loadCoreData();
            loadSavedRecipes();
            setTab("fridge");
          }}
        />

        <AddInventorySheet
          open={addOpen}
          onClose={() => setAddOpen(false)}
          onSwitchScan={() => setScanOpen(true)}
          onCreated={(msg) => {
            showToast(msg);
            loadCoreData();
            loadSavedRecipes();
          }}
        />

        <ImportRecipeModal
          open={importRecipeOpen}
          onClose={() => setImportRecipeOpen(false)}
          onCreated={() => {
            showToast("私房菜谱已保存，已自动匹配冰箱库存！");
            loadSavedRecipes();
            setTab("recipes");
          }}
        />

        <ConsumeModal
          item={consumeTarget}
          onClose={() => setConsumeTarget(null)}
          onGoEdit={(it) => {
            setConsumeTarget(null);
            setEditTarget(it);
          }}
          onConsumed={(msg) => {
            showToast(msg);
            loadCoreData();
            loadConsumptions();
            loadSavedRecipes();
          }}
        />

        <EditInventoryModal
          item={editTarget}
          onClose={() => setEditTarget(null)}
          onUpdated={(msg) => {
            showToast(msg);
            loadCoreData();
            loadSavedRecipes();
          }}
        />

        {/* Delete Confirm Modal */}
        {deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2520]/40 p-4">
            <div className="animate-modal-rise w-full max-w-xs rounded-3xl bg-white p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#2b2520]">
                  确认删除食材？
                </h3>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="text-[#9e9388]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-[#6f645b]">
                将永久删除「{deleteTarget.name}」这条在库记录（不计入消耗，此前已记录的历史消耗会保留）。
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 py-2 rounded-full bg-[#faf7f2] text-xs font-medium text-[#6f645b]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="flex-1 py-2 rounded-full bg-[#c24130] text-white text-xs font-medium disabled:opacity-50"
                >
                  {deleting ? "删除中..." : "确认删除"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Logout Confirm Modal */}
        {logoutConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2520]/40 p-4">
            <div className="animate-modal-rise w-full max-w-xs rounded-3xl bg-white p-5 space-y-3 shadow-xl">
              <h3 className="text-base font-semibold text-[#2b2520]">退出当前账号？</h3>
              <p className="text-xs text-[#6f645b]">
                退出后需要重新输入用户名与密码进入你的个人食材台账。
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLogoutConfirm(false)}
                  className="flex-1 py-2 rounded-full bg-[#faf7f2] text-xs font-medium text-[#6f645b]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex-1 py-2 rounded-full bg-[#2b2520] text-white text-xs font-medium"
                >
                  确认退出
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
