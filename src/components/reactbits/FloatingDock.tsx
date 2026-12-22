"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";

export interface DockNavItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface FloatingDockProps<T extends string> {
  items: DockNavItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  onQuickAdd?: () => void;
}

/**
 * 统一薄荷森绿悬浮 Dock（与复古薄荷绿冰箱视觉同源）
 */
export function FloatingDock<T extends string>({
  items,
  activeId,
  onSelect,
  onQuickAdd,
}: FloatingDockProps<T>) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <div className="fixed bottom-4 sm:bottom-6 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
      <nav
        aria-label="主导航"
        onMouseLeave={() => setHoveredIdx(null)}
        className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 px-2 py-2 rounded-full bg-[#163d34]/94 backdrop-blur-xl border border-[#8fc6ae]/30 shadow-[0_18px_40px_rgba(24,63,55,0.24)]"
      >
        {items.map((item, idx) => {
          const Icon = item.icon;
          const isActive = item.id === activeId;
          const dist = hoveredIdx === null ? 99 : Math.abs(hoveredIdx - idx);
          const scaleClass =
            dist === 0
              ? "sm:scale-108 sm:-translate-y-0.5"
              : dist === 1
                ? "sm:scale-103"
                : "scale-100";

          return (
            <button
              key={item.id}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onClick={() => onSelect(item.id)}
              className={`relative group flex items-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-full text-xs font-medium transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${scaleClass} ${
                isActive
                  ? "bg-white text-[#183f37] shadow-xs"
                  : "text-[#cce2d9] hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />
              <span className={isActive ? "inline" : "hidden sm:inline"}>
                {item.label}
              </span>
              {typeof item.badge === "number" && item.badge > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono leading-4 bg-[#ffdc88] text-[#7a3809] font-semibold">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        {onQuickAdd && (
          <>
            <span className="w-px h-5 bg-white/18 mx-0.5" />
            <button
              type="button"
              onClick={onQuickAdd}
              className="px-3.5 sm:px-4 py-2.5 rounded-full bg-[#28745c] hover:bg-[#328c70] text-white text-xs font-medium tracking-wide transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105 active:scale-95 cursor-pointer"
            >
              + 记一笔
            </button>
          </>
        )}
      </nav>
    </div>
  );
}
