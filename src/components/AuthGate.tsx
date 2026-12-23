"use client";

import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import type { AuthUserDTO } from "./types";
import { apiFetch, setAuthToken } from "@/lib/api-client";
import { PrivacyPolicyModal } from "./PrivacyPolicyModal";

interface AuthGateProps {
  onSuccess: (user: AuthUserDTO) => void;
}

export function AuthGate({ onSuccess }: AuthGateProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!username.trim()) {
      setError("请输入用户名");
      return;
    }
    if (password.length < 6) {
      setError("密码至少需要 6 位字符");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const resp = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error?.message ?? "登录失败，请检查账号和密码");
        return;
      }
      setAuthToken(data.token);
      onSuccess(data.user);
    } catch {
      setError("网络连接异常，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f2ece3] flex justify-center">
      {/* 与登录后完全统一的 440px 手机优先竖屏壳 */}
      <div
        className="w-full max-w-[440px] min-h-screen bg-[#faf7f2] px-6 pb-10 flex flex-col justify-between shadow-[0_0_50px_rgba(74,53,37,0.06)]"
        style={{ paddingTop: "max(40px, env(safe-area-inset-top))" }}
      >
        <div className="space-y-7 animate-card-enter">
          {/* 顶部品牌 */}
          <header className="flex items-baseline justify-between">
            <div className="flex items-baseline gap-2">
              <span className="text-[24px] font-bold tracking-tight text-[#c96a3b]">
                鲜食管家
              </span>
              <span className="font-editorial italic text-sm text-[#9e9388]">
                FreshKeeper
              </span>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#fbf0e8] text-[#c96a3b] font-medium">
              独居一人食
            </span>
          </header>

          {/* 暖光插画与标语 */}
          <section className="flex items-center justify-between gap-4 pt-2">
            <div className="space-y-2">
              <h1 className="text-[24px] font-bold text-[#2b2520] leading-snug">
                把冰箱里的新鲜，
                <br />
                变成今晚的一人食。
              </h1>
              <p className="text-xs text-[#6f645b] leading-relaxed">
                拍菜记账 · 临期提醒 · 抖音/小红书私房菜谱匹配
              </p>
            </div>
            <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#fbf0e8] to-[#eef4ec] border border-white shadow-sm flex items-center justify-center relative shrink-0">
              <img
                src="/food/tomato.png"
                alt=""
                className="w-11 h-11 object-contain -translate-x-1.5 translate-y-1 drop-shadow-sm"
              />
              <img
                src="/food/leafy_green.png"
                alt=""
                className="w-9 h-9 object-contain absolute right-2 top-2.5 drop-shadow-sm"
              />
              <img
                src="/food/egg.png"
                alt=""
                className="w-7 h-7 object-contain absolute right-2.5 bottom-2.5 drop-shadow-sm"
              />
            </div>
          </section>

          {/* 登录 / 注册纯白圆角卡片 */}
          <section className="fk-card rounded-3xl p-5 space-y-5">
            {/* 切换 Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#faf7f2]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`py-2 rounded-xl text-xs font-semibold transition ${
                  mode === "login"
                    ? "bg-white text-[#2b2520] shadow-sm"
                    : "text-[#9e9388] hover:text-[#6f645b]"
                }`}
              >
                登录小厨房
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`py-2 rounded-xl text-xs font-semibold transition ${
                  mode === "register"
                    ? "bg-white text-[#2b2520] shadow-sm"
                    : "text-[#9e9388] hover:text-[#6f645b]"
                }`}
              >
                新建个人账号
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
                  用户名
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="例如：xiaowang"
                  className="w-full rounded-2xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] px-4 py-3 text-sm text-[#2b2520] placeholder:text-[#9e9388] focus:bg-white focus:border-[#c96a3b] focus:outline-none transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
                  密码
                </label>
                <input
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="至少 6 位字符"
                  className="w-full rounded-2xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] px-4 py-3 text-sm text-[#2b2520] placeholder:text-[#9e9388] focus:bg-white focus:border-[#c96a3b] focus:outline-none transition"
                />
              </div>

              {error && (
                <p className="text-xs text-[#c24130] bg-[#fdeceb] rounded-2xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-sm font-semibold shadow-[0_8px_20px_rgba(201,106,59,0.28)] disabled:opacity-50 flex items-center justify-center gap-1.5 transition active:scale-[0.99]"
              >
                <Sparkles className="w-4 h-4" />
                {submitting
                  ? mode === "login"
                    ? "正在进入..."
                    : "正在创建..."
                  : mode === "login"
                  ? "进入我的冰箱"
                  : "注册并开启小厨房"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </section>

          {/* 3 格轻特性预览 */}
          <section className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-white/80 border border-[rgba(120,92,68,0.08)] p-3">
              <div className="text-xs font-semibold text-[#4f6f52]">分批管余量</div>
              <div className="text-[10px] text-[#9e9388] mt-1">同菜不同天独立记</div>
            </div>
            <div className="rounded-2xl bg-white/80 border border-[rgba(120,92,68,0.08)] p-3">
              <div className="text-xs font-semibold text-[#c96a3b]">临期先提醒</div>
              <div className="text-[10px] text-[#9e9388] mt-1">不再忘在冰箱深处</div>
            </div>
            <div className="rounded-2xl bg-white/80 border border-[rgba(120,92,68,0.08)] p-3">
              <div className="text-xs font-semibold text-[#2b2520]">视频配库存</div>
              <div className="text-[10px] text-[#9e9388] mt-1">抖音小红书一键存</div>
            </div>
          </section>
        </div>

        <footer className="text-center text-[11px] text-[#9e9388] pt-8 space-y-1.5">
          <div>FreshKeeper · 专为独居生活打造的极简食材台账</div>
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="underline underline-offset-2 text-[#6f645b] hover:text-[#c96a3b]"
          >
            隐私政策与服务说明
          </button>
        </footer>
        <PrivacyPolicyModal
          open={privacyOpen}
          onClose={() => setPrivacyOpen(false)}
        />
      </div>
    </div>
  );
}
