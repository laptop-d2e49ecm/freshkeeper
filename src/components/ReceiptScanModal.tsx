"use client";

import { useState } from "react";
import { X, Camera, Sparkles, Check, Trash2, PencilLine } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

interface DraftItem {
  id: string;
  selected: boolean;
  name: string;
  purchasedQty: string;
  unit: string;
  purchasePrice: string;
  shelfLifeDays: string;
}

function compressImageFile(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("图片解码失败"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function ReceiptScanModal({
  open,
  onClose,
  onSwitchManual,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onSwitchManual: () => void;
  onImported: (count: number) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [confirmExpiry, setConfirmExpiry] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScanning(true);
    try {
      const compressed = await compressImageFile(file, 1280);
      setPreview(compressed);

      const resp = await apiFetch("/api/vision/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: compressed }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error?.message ?? "识图失败，请换一张更清晰的照片");
        return;
      }

      const parsed: DraftItem[] = (data.items ?? []).map(
        (
          it: {
            name: string;
            purchasedQty: number;
            unit: string;
            purchasePrice: number | null;
            suggestedShelfLifeDays: number | null;
          },
          idx: number
        ) => ({
          id: `${Date.now()}_${idx}`,
          selected: true,
          name: it.name,
          purchasedQty: String(it.purchasedQty ?? 1),
          unit: it.unit || "份",
          purchasePrice:
            it.purchasePrice !== null && it.purchasePrice !== undefined
              ? String(it.purchasePrice)
              : "",
          shelfLifeDays:
            it.suggestedShelfLifeDays !== null &&
            it.suggestedShelfLifeDays !== undefined
              ? String(it.suggestedShelfLifeDays)
              : "",
        })
      );
      setItems(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传识图失败，请重试");
    } finally {
      setScanning(false);
    }
  }

  function updateItem(id: string, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((it) => it.id !== id));
  }

  async function handleConfirmBatch() {
    const chosen = items.filter((it) => it.selected && it.name.trim());
    if (chosen.length === 0) {
      setError("请至少勾选 1 项食材");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = chosen.map((it) => ({
        name: it.name.trim(),
        purchasedQty: Number(it.purchasedQty) || 1,
        unit: it.unit.trim() || "份",
        purchasePrice: it.purchasePrice.trim()
          ? Number(it.purchasePrice)
          : null,
        shelfLifeDays: it.shelfLifeDays.trim()
          ? parseInt(it.shelfLifeDays, 10)
          : null,
        confirmCalculatedExpiry: confirmExpiry,
      }));

      const resp = await apiFetch("/api/inventory/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payload }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error?.message ?? "批量入库失败，请检查数值");
        return;
      }

      setPreview(null);
      setItems([]);
      onImported(data.count ?? chosen.length);
      onClose();
    } catch {
      setError("网络异常，批量入库失败");
    } finally {
      setSubmitting(false);
    }
  }

  const selectedTotal = items
    .filter((i) => i.selected)
    .reduce((sum, i) => sum + (Number(i.purchasePrice) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2b2520]/45 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="animate-modal-rise w-full max-w-[440px] max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] shadow-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-[18px] font-semibold text-[#2b2520]">
              拍小票 / 拍菜一键入库
            </h3>
            <p className="text-xs text-[#6f645b] mt-0.5">
              智谱视觉 AI 自动识别食材、保质期并同步记账
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-[rgba(120,92,68,0.12)] flex items-center justify-center text-[#6f645b]"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 上传区 */}
        <label className="block cursor-pointer rounded-3xl border-2 border-dashed border-[#c96a3b]/35 bg-white hover:bg-[#fbf0e8]/40 p-5 text-center transition">
          {preview ? (
            <div className="space-y-2">
              <img
                src={preview}
                alt="已上传图片"
                className="w-full max-h-40 object-contain rounded-2xl mx-auto"
              />
              <span className="inline-block text-xs text-[#c96a3b] font-medium">
                {scanning ? "AI 正在识图提取食材与金额..." : "点击重新选一张照片"}
              </span>
            </div>
          ) : (
            <div className="space-y-2 py-2">
              <div className="w-12 h-12 rounded-2xl bg-[#fbf0e8] text-[#c96a3b] mx-auto flex items-center justify-center">
                <Camera className="w-6 h-6" />
              </div>
              <div className="text-sm font-semibold text-[#2b2520]">
                上传超市小票 / 买菜订单 / 散落食材照
              </div>
              <p className="text-xs text-[#9e9388]">
                支持拍照或相册选图，识别后可核对再入库
              </p>
            </div>
          )}
          <input
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            disabled={scanning}
            className="hidden"
          />
        </label>

        {scanning && (
          <div className="mt-4 rounded-2xl bg-[#fbf0e8] text-[#c96a3b] text-xs px-4 py-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 animate-spin shrink-0" />
            正在用视觉大模型识别图片中的食材、数量和金额，大约需要 3–8 秒...
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-2xl bg-[#fdeceb] text-[#c24130] text-xs px-3.5 py-2.5">
            {error}
          </div>
        )}

        {/* 识别结果核对清单 */}
        {items.length > 0 && !scanning && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#2b2520]">
                识别到 {items.length} 项食材（核对后一键入库）
              </span>
              {selectedTotal > 0 && (
                <span className="text-xs font-bold text-[#c96a3b] tabular-nums">
                  合计 ¥{selectedTotal.toFixed(2)}
                </span>
              )}
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
              {items.map((it) => (
                <div
                  key={it.id}
                  className={`rounded-2xl bg-white border p-3 space-y-2 transition ${
                    it.selected
                      ? "border-[#c96a3b]/30"
                      : "border-[rgba(120,92,68,0.1)] opacity-55"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateItem(it.id, { selected: !it.selected })}
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition ${
                        it.selected
                          ? "bg-[#c96a3b] text-white"
                          : "border border-[#9e9388]/40 bg-white"
                      }`}
                    >
                      {it.selected && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <input
                      type="text"
                      value={it.name}
                      onChange={(e) => updateItem(it.id, { name: e.target.value })}
                      className="flex-1 text-sm font-semibold text-[#2b2520] bg-transparent focus:outline-none border-b border-transparent focus:border-[#c96a3b]"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="text-[#9e9388] hover:text-[#c24130] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-xs">
                    <input
                      type="number"
                      step="any"
                      value={it.purchasedQty}
                      onChange={(e) =>
                        updateItem(it.id, { purchasedQty: e.target.value })
                      }
                      placeholder="数量"
                      className="rounded-lg bg-[#faf7f2] px-2 py-1 text-[#2b2520] tabular-nums"
                    />
                    <input
                      type="text"
                      value={it.unit}
                      onChange={(e) => updateItem(it.id, { unit: e.target.value })}
                      placeholder="单位"
                      className="rounded-lg bg-[#faf7f2] px-2 py-1 text-[#2b2520]"
                    />
                    <div className="relative">
                      <span className="absolute left-1.5 top-1 text-[#9e9388]">¥</span>
                      <input
                        type="number"
                        step="0.01"
                        value={it.purchasePrice}
                        onChange={(e) =>
                          updateItem(it.id, { purchasePrice: e.target.value })
                        }
                        placeholder="金额"
                        className="w-full rounded-lg bg-[#faf7f2] pl-4 pr-1.5 py-1 text-[#2b2520] tabular-nums"
                      />
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        value={it.shelfLifeDays}
                        onChange={(e) =>
                          updateItem(it.id, { shelfLifeDays: e.target.value })
                        }
                        placeholder="天数"
                        className="w-full rounded-lg bg-[#faf7f2] px-2 py-1 text-[#2b2520] tabular-nums"
                      />
                      <span className="absolute right-1.5 top-1 text-[10px] text-[#9e9388]">
                        天
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#6f645b] cursor-pointer">
              <input
                type="checkbox"
                checked={confirmExpiry}
                onChange={(e) => setConfirmExpiry(e.target.checked)}
                className="accent-[#c96a3b] rounded"
              />
              同时确认以上参考保质期天数（开启临期自动提醒）
            </label>

            <button
              type="button"
              onClick={handleConfirmBatch}
              disabled={submitting}
              className="w-full py-3.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-sm font-semibold shadow-md disabled:opacity-50 transition"
            >
              {submitting
                ? "正在批量入库..."
                : `确认入库（${items.filter((i) => i.selected).length} 项）`}
            </button>
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-[rgba(120,92,68,0.1)] text-center">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchManual();
            }}
            className="text-xs text-[#6f645b] hover:text-[#c96a3b] inline-flex items-center gap-1"
          >
            <PencilLine className="w-3.5 h-3.5" />
            改用手动单条录入
          </button>
        </div>
      </div>
    </div>
  );
}
