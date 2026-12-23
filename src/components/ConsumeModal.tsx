"use client";

import { useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import type { InventoryItemDTO } from "./types";
import { apiFetch } from "@/lib/api-client";

const REASONS = [
  { code: "COOKING", label: "烹饪取用" },
  { code: "DIRECT_EAT", label: "直接食用" },
  { code: "GIFT", label: "赠送" },
  { code: "DISCARD", label: "丢弃" },
] as const;

interface ConsumeModalProps {
  item: InventoryItemDTO | null;
  onClose: () => void;
  onGoEdit: (item: InventoryItemDTO) => void;
  onConsumed: (message: string) => void;
}

export function ConsumeModal({
  item,
  onClose,
  onGoEdit,
  onConsumed,
}: ConsumeModalProps) {
  const [reason, setReason] = useState<
    "COOKING" | "DIRECT_EAT" | "GIFT" | "DISCARD"
  >("COOKING");
  const [qty, setQty] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!item) return null;

  const qtyNum = Number(qty);
  const exceeds = Number.isFinite(qtyNum) && qtyNum > item.remainingQty;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setError(null);

    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError("请输入大于 0 的消耗数量");
      return;
    }
    if (qtyNum > item.remainingQty) {
      setError(
        `消耗数量不能大于当前剩余数量（当前剩余 ${item.remainingQty} ${item.unit}），请先核对并修正库存`
      );
      return;
    }

    setSubmitting(true);
    try {
      const resp = await apiFetch(`/api/inventory/${item.id}/consume`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consumedQty: qtyNum,
          reason,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) {
        setError(data?.error?.message || "记录消耗失败，请重试");
        return;
      }
      onConsumed(data.message || "已记录消耗");
      onClose();
    } catch {
      setError("网络异常，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2b2520]/45 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="animate-modal-rise w-full max-w-[440px] bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl">
        <div className="flex items-start justify-between pb-3.5 border-b border-[rgba(120,92,68,0.1)]">
          <div>
            <p className="font-mono-num text-[10px] tracking-[0.18em] uppercase text-[#9e9388]">
              LOG CONSUMPTION
            </p>
            <h2 className="font-bold text-xl text-[#2b2520] mt-0.5">
              {item.name}
            </h2>
            <p className="text-xs text-[#6f645b] mt-0.5 font-mono-num">
              当前剩余：{item.remainingQty} {item.unit} · 购于 {item.purchaseDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-[rgba(120,92,68,0.12)] flex items-center justify-center text-[#6f645b] hover:text-[#2b2520] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#6f645b] mb-2">
              消耗情形 <span className="text-[#c24130]">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {REASONS.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  onClick={() => setReason(r.code)}
                  className={`py-2.5 px-3 rounded-2xl text-sm font-medium border transition cursor-pointer ${
                    reason === r.code
                      ? r.code === "DISCARD"
                        ? "bg-[#c24130] text-white border-[#c24130]"
                        : "bg-[#c96a3b] text-white border-[#c96a3b]"
                      : "bg-white text-[#6f645b] border-[rgba(120,92,68,0.14)] hover:border-[#c96a3b]/40"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-[#6f645b]">
                本次消耗数量 ({item.unit}) <span className="text-[#c24130]">*</span>
              </label>
              <button
                type="button"
                onClick={() => setQty(String(item.remainingQty))}
                className="text-xs font-semibold text-[#c96a3b] hover:underline cursor-pointer font-mono-num"
              >
                全部用完 ({item.remainingQty})
              </button>
            </div>
            <input
              type="number"
              step="any"
              min="0.01"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520] focus:outline-none focus:border-[#c96a3b]"
            />

            {exceeds && (
              <div className="mt-2.5 rounded-2xl bg-[#fdeceb] border border-[#f2c4c0] px-3 py-2.5 text-xs text-[#c24130] space-y-1">
                <p className="flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    超过当前剩余（{item.remainingQty} {item.unit}），请先核对并修正库存
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoEdit(item);
                  }}
                  className="underline font-semibold cursor-pointer"
                >
                  去修正库存
                </button>
              </div>
            )}
          </div>

          {error && !exceeds && (
            <div className="text-xs text-[#c24130] bg-[#fdeceb] border border-[#f2c4c0] rounded-2xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || exceeds}
            className="w-full py-3.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] disabled:opacity-45 text-white font-semibold text-sm shadow-[0_6px_18px_rgba(201,106,59,0.28)] transition-colors cursor-pointer"
          >
            {submitting ? "正在记录..." : "确认记录消耗"}
          </button>
        </form>
      </div>
    </div>
  );
}
