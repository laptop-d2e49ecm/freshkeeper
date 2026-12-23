"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { InventoryItemDTO } from "./types";
import { apiFetch } from "@/lib/api-client";

interface EditInventoryModalProps {
  item: InventoryItemDTO | null;
  onClose: () => void;
  onUpdated: (message: string) => void;
}

export function EditInventoryModal({
  item,
  onClose,
  onUpdated,
}: EditInventoryModalProps) {
  const [remainingQty, setRemainingQty] = useState("");
  const [expiryAction, setExpiryAction] = useState<
    "KEEP" | "SET_DIRECT" | "CONFIRM_EXISTING" | "CLEAR"
  >("KEEP");
  const [expiryDate, setExpiryDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (item) {
      setRemainingQty(String(item.remainingQty));
      setExpiryAction("KEEP");
      setExpiryDate(item.expiryDate ?? "");
      setError(null);
    }
  }, [item]);

  if (!item) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setError(null);

    const qtyNum = Number(remainingQty);
    if (!Number.isFinite(qtyNum) || qtyNum < 0) {
      setError("剩余数量不能为负数");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        remainingQty: qtyNum,
        expiryAction,
      };
      if (expiryAction === "SET_DIRECT") {
        payload.expiryDate = expiryDate;
      }

      const resp = await apiFetch(`/api/inventory/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) {
        setError(data?.error?.message || "修正失败，请重试");
        return;
      }
      onUpdated(
        qtyNum === 0
          ? `已将「${item.name}」余量修正为 0 并移出在库，历史消耗已保留`
          : `已更新「${item.name}」的库存记录`
      );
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
              ADJUST BATCH
            </p>
            <h2 className="font-bold text-xl text-[#2b2520] mt-0.5">
              修正 · {item.name}
            </h2>
            <p className="text-xs text-[#6f645b] mt-0.5">
              按实物核对直接修正余量或补充、确认到期日期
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
            <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
              当前剩余数量 ({item.unit})
            </label>
            <input
              type="number"
              step="any"
              min="0"
              value={remainingQty}
              onChange={(e) => setRemainingQty(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520] focus:outline-none focus:border-[#c96a3b]"
            />
            {Number(remainingQty) === 0 && (
              <p className="text-xs text-[#8c4b14] bg-[#fff4df] rounded-xl px-2.5 py-1.5 mt-2">
                数量修正为 0 后，该批次将变为「已用完」并移出在库列表，历史消耗记录仍完整保留。
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-dashed border-[rgba(120,92,68,0.15)] space-y-2.5">
            <label className="block text-xs font-medium text-[#6f645b]">
              到期日期调整
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setExpiryAction("KEEP")}
                className={`px-3 py-1.5 rounded-full text-xs border cursor-pointer transition ${
                  expiryAction === "KEEP"
                    ? "bg-[#c96a3b] text-white border-[#c96a3b]"
                    : "bg-white text-[#6f645b] border-[rgba(120,92,68,0.14)]"
                }`}
              >
                保持不变
              </button>
              <button
                type="button"
                onClick={() => setExpiryAction("SET_DIRECT")}
                className={`px-3 py-1.5 rounded-full text-xs border cursor-pointer transition ${
                  expiryAction === "SET_DIRECT"
                    ? "bg-[#c96a3b] text-white border-[#c96a3b]"
                    : "bg-white text-[#6f645b] border-[rgba(120,92,68,0.14)]"
                }`}
              >
                补充 / 改填日期
              </button>
              {item.expiryEvaluation.isUnconfirmedCalc && (
                <button
                  type="button"
                  onClick={() => setExpiryAction("CONFIRM_EXISTING")}
                  className={`px-3 py-1.5 rounded-full text-xs border cursor-pointer transition ${
                    expiryAction === "CONFIRM_EXISTING"
                      ? "bg-[#4f6f52] text-white border-[#4f6f52]"
                      : "bg-[#fff4df] text-[#8c4b14] border-[#f0d27a]"
                  }`}
                >
                  确认换算日期 ({item.expiryDate})
                </button>
              )}
              {item.expiryDate && (
                <button
                  type="button"
                  onClick={() => setExpiryAction("CLEAR")}
                  className={`px-3 py-1.5 rounded-full text-xs border cursor-pointer transition ${
                    expiryAction === "CLEAR"
                      ? "bg-[#c24130] text-white border-[#c24130]"
                      : "bg-white text-[#6f645b] border-[rgba(120,92,68,0.14)]"
                  }`}
                >
                  清除期限
                </button>
              )}
            </div>

            {expiryAction === "SET_DIRECT" && (
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520]"
              />
            )}
          </div>

          {error && (
            <div className="text-xs text-[#c24130] bg-[#fdeceb] border border-[#f2c4c0] rounded-2xl px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] disabled:opacity-60 text-white font-semibold text-sm shadow-[0_6px_18px_rgba(201,106,59,0.28)] transition-colors cursor-pointer"
          >
            {submitting ? "正在保存..." : "保存修正"}
          </button>
        </form>
      </div>
    </div>
  );
}
