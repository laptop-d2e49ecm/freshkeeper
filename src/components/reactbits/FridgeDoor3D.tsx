"use client";

import { useRef, useState } from "react";

interface FridgeDoor3DProps {
  children: React.ReactNode;
  isPeeking: boolean;
  isOpening: boolean;
  isButtonHovered: boolean;
}

/**
 * 3D 复古薄荷绿冰箱门（与登录后 Kitchen.tsx 薄荷绿冰箱完全同色系，拉开门即无缝进入同一台冰箱）
 */
export function FridgeDoor3D({
  children,
  isPeeking,
  isOpening,
  isButtonHovered,
}: FridgeDoor3DProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [glow, setGlow] = useState({ gx: 50, gy: 50, active: false });

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (isOpening || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const gx = ((e.clientX - rect.left) / rect.width) * 100;
    const gy = ((e.clientY - rect.top) / rect.height) * 100;
    setGlow({ gx, gy, active: true });
  }

  function handleMouseLeave() {
    setGlow((prev) => ({ ...prev, active: false }));
  }

  const doorAngle = isOpening ? -108 : isPeeking ? -18 : 0;
  const lightIntensity = isOpening
    ? 1
    : isPeeking
      ? 0.85
      : isButtonHovered
        ? 0.45
        : 0.15;

  return (
    <div
      ref={wrapRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative w-full"
      style={{ perspective: "1500px" }}
    >
      <div
        className="relative rounded-[34px] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          transformStyle: "preserve-3d",
          transform: isOpening ? "scale(1.04)" : "none",
        }}
      >
        {/* ================= 冰箱内胆（与 Kitchen.tsx 同款冰白内胆 + 顶部 LED 灯带） ================= */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 rounded-[34px] overflow-hidden border-[10px] border-[#98cfb6] shadow-inner"
          style={{
            transform: "translateZ(-4px)",
            background:
              "linear-gradient(90deg, #c1d7d6, #f7ffff 12%, #e5f1f0 50%, #f7ffff 88%, #b8d6d6)",
          }}
        >
          {/* 顶部冷白 LED 灯带 */}
          <div
            className="absolute top-2 left-1/3 w-1/3 h-2 rounded-full bg-white transition-opacity duration-500"
            style={{
              opacity: lightIntensity,
              boxShadow: "0 3px 16px 6px rgba(255,255,255,0.95)",
            }}
          />

          <div
            className={`relative h-full p-6 flex flex-col justify-between transition-all duration-700 ${
              isOpening || isPeeking
                ? "opacity-100 scale-100"
                : "opacity-35 scale-95"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono-num tracking-[0.2em] uppercase text-[#55776c] pt-2">
              <span>INTERIOR · 4°C</span>
              <span className="inline-flex items-center gap-1.5 text-[#194e41]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#28745c] animate-pulse" />
                <span>FRESH LIGHT ON</span>
              </span>
            </div>

            <div className="space-y-3.5 my-auto">
              <div className="rounded-2xl bg-white/85 border border-[#c5e3e6] p-3.5 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src="/food/leafy_green.png"
                    alt=""
                    className="w-10 h-10 object-contain"
                  />
                  <div>
                    <p className="font-editorial text-base text-[#183f37]">
                      鲜嫩菠菜
                    </p>
                    <p className="text-[11px] text-[#7a3809] bg-[#ffdc88] inline-block px-1.5 py-0.5 rounded font-medium mt-0.5">
                      剩 2 天
                    </p>
                  </div>
                </div>
                <span className="font-editorial text-xl text-[#194e41] tabular-nums">
                  1 <span className="text-xs text-[#55776c]">把</span>
                </span>
              </div>

              <div className="rounded-2xl bg-white/80 border border-[#c5e3e6] p-3.5 shadow-xs flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src="/food/egg.png"
                    alt=""
                    className="w-10 h-10 object-contain"
                  />
                  <div>
                    <p className="font-editorial text-base text-[#183f37]">
                      农家鸡蛋
                    </p>
                    <p className="text-[11px] text-[#55776c]">独立批次在库中</p>
                  </div>
                </div>
                <span className="font-editorial text-xl text-[#194e41] tabular-nums">
                  6 <span className="text-xs text-[#55776c]">个</span>
                </span>
              </div>

              <div className="rounded-2xl bg-[#e6f4ee] border border-[#98cfb6] px-3.5 py-2.5 text-xs text-[#194e41] text-center font-medium">
                {isOpening
                  ? "正在进入你的薄荷绿冰箱..."
                  : "门缝已开启，登录即可拉开"}
              </div>
            </div>

            <div className="h-1.5 w-20 mx-auto rounded-full bg-[#77ab97]/40" />
          </div>
        </div>

        {/* ================= 3D 复古薄荷绿冰箱门外框 + 瓷白磁吸表单卡 ================= */}
        <div
          className="relative z-20 rounded-[34px] p-3.5 sm:p-4 border border-[#74a793] transition-transform duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transformOrigin: "left center",
            transformStyle: "preserve-3d",
            transform: `translateZ(2px) rotateY(${doorAngle}deg)`,
            background: "linear-gradient(105deg, #b6e6cf, #8fc6ae 60%, #79b49d)",
            boxShadow:
              isButtonHovered && !isPeeking && !isOpening
                ? "inset 3px 4px 4px rgba(255,255,255,0.65), inset -4px -6px 7px rgba(23,91,74,0.34), 12px 22px 45px rgba(25,78,65,0.22)"
                : "inset 3px 4px 4px rgba(255,255,255,0.6), inset -4px -6px 7px rgba(23,91,74,0.34), 0 18px 40px rgba(24,63,55,0.16)",
          }}
        >
          {/* 釉面光泽 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[34px] transition-opacity duration-300"
            style={{
              opacity: glow.active ? 1 : 0,
              background: `radial-gradient(420px circle at ${glow.gx}% ${glow.gy}%, rgba(255,255,255,0.42), transparent 68%)`,
            }}
          />

          {/* 右侧拉丝银白门把手 */}
          <div
            aria-hidden="true"
            className={`pointer-events-none hidden sm:block absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-24 rounded-full transition-all duration-300 ${
              isButtonHovered || isPeeking || isOpening
                ? "bg-gradient-to-b from-white via-[#e5f5ee] to-[#194e41] shadow-[0_4px_14px_rgba(25,78,65,0.35)] scale-y-105"
                : "bg-gradient-to-b from-white via-[#d5ebe2] to-[#6da28d] shadow-[0_3px_8px_rgba(24,63,55,0.2)]"
            }`}
          />

          {/* 门板右侧 3D 厚度边 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-3 bottom-3 -right-[10px] w-[10px] rounded-r-xl bg-gradient-to-r from-[#8fc6ae] to-[#5e9a84] border-y border-r border-[#4f8f7b]"
            style={{
              transformOrigin: "left center",
              transform: "rotateY(90deg)",
            }}
          />

          {/* 门面上层冷冻室小门（经典双门复古冰箱造型） */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-2 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className="font-editorial italic font-bold text-xl text-white"
                style={{ textShadow: "0 2px 2px rgba(32,83,66,0.55)" }}
              >
                FreshKeeper
              </span>
              <span className="font-mono-num text-[10px] tracking-widest uppercase text-white/90 bg-[#194e41]/25 px-2 py-0.5 rounded-full">
                ❄ -18°C
              </span>
            </div>
            {/* 上门小拉丝把手 */}
            <span
              aria-hidden="true"
              className="hidden sm:inline-block w-10 h-1.5 rounded-full bg-gradient-to-r from-white via-[#d5ebe2] to-[#6da28d] shadow-xs"
            />
          </div>

          {/* 上下双门凹陷门缝 */}
          <div
            aria-hidden="true"
            className="relative z-10 -mx-3.5 sm:-mx-4 mb-3.5 h-[5px]"
            style={{
              background: "linear-gradient(180deg, #3c7a67, #68a590 55%, #c5eedb)",
              boxShadow:
                "inset 0 2px 3px rgba(14,52,42,0.5), 0 1px 0 rgba(255,255,255,0.5)",
            }}
          />

          {/* 下层冷藏大门：门面上镶嵌的清爽瓷白表单卡 */}
          <div className="relative z-10 rounded-[24px] bg-white/95 backdrop-blur-xs p-5 sm:p-6 shadow-[0_8px_22px_rgba(23,91,74,0.14)] border border-white">
            {children}
          </div>
        </div>
      </div>

      {/* 底部两只复古冰箱小脚垫 */}
      <div
        aria-hidden="true"
        className="flex justify-between px-10 mt-0.5 pointer-events-none"
      >
        <span className="w-8 h-2 rounded-b-lg bg-gradient-to-b from-[#355950] to-[#16322b] shadow-sm" />
        <span className="w-8 h-2 rounded-b-lg bg-gradient-to-b from-[#355950] to-[#16322b] shadow-sm" />
      </div>
    </div>
  );
}
