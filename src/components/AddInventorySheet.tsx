"use client";

import { useMemo, useState } from "react";
import { X, CalendarCheck2, AlertCircle, Camera } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

const COMMON_UNITS = ["个", "把", "盒", "袋", "根", "克", "斤", "瓶"];

function todayLocalISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function calcAddedDate(baseDate: string, daysStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) return null;
  if (!/^\s*\d+\s*$/.test(daysStr)) return null;
  const days = Number(daysStr.trim());
  if (!Number.isInteger(days) || days <= 0 || days > 3650) return null;
  const [y, m, d] = baseDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

interface AddInventorySheetProps {
  open: boolean;
  onClose: () => void;
  onCreated: (message: string) => void;
  onSwitchScan?: () => void;
}

export function AddInventorySheet({
  open,
  onClose,
  onCreated,
  onSwitchScan,
}: AddInventorySheetProps) {
  const [name, setName] = useState("");
  const [purchasedQty, setPurchasedQty] = useState("1");
  const [unit, setUnit] = useState("个");
  const [purchaseDate, setPurchaseDate] = useState(todayLocalISO);
  const [purchasePrice, setPurchasePrice] = useState("");
  const [expiryMode, setExpiryMode] = useState<
    "NONE" | "DIRECT_INPUT" | "SHELF_LIFE_CALC"
  >("NONE");
  const [expiryDate, setExpiryDate] = useState("");
  const [shelfLifeDays, setShelfLifeDays] = useState("");
  const [confirmCalc, setConfirmCalc] = useState(false);
  const [manualOverride, setManualOverride] = useState(false);
  const [overrideDate, setOverrideDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const calculatedDate = useMemo(
    () => calcAddedDate(purchaseDate, shelfLifeDays),
    [purchaseDate, shelfLifeDays]
  );

  if (!open) return null;

  function resetForm() {
    setName("");
    setPurchasedQty("1");
    setUnit("个");
    setPurchaseDate(todayLocalISO());
    setPurchasePrice("");
    setExpiryMode("NONE");
    setExpiryDate("");
    setShelfLifeDays("");
    setConfirmCalc(false);
    setManualOverride(false);
    setOverrideDate("");
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("请填写食材名称");
      return;
    }
    const qtyNum = Number(purchasedQty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      setError("请填写大于 0 的购入数量");
      return;
    }
    if (!unit.trim()) {
      setError("请填写计量单位");
      return;
    }
    if (!purchaseDate) {
      setError("请选择购买日期");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        purchasedQty: qtyNum,
        unit: unit.trim(),
        purchaseDate,
        expiryMode,
      };
      if (purchasePrice.trim() !== "") {
        const priceNum = Number(purchasePrice);
        if (!Number.isFinite(priceNum) || priceNum < 0) {
          setError("购入金额不能为负数");
          setSubmitting(false);
          return;
        }
        payload.purchasePrice = priceNum;
      }

      if (expiryMode === "DIRECT_INPUT") {
        payload.expiryDate = expiryDate || null;
      } else if (expiryMode === "SHELF_LIFE_CALC") {
        payload.shelfLifeDays = shelfLifeDays;
        if (manualOverride && overrideDate) {
          payload.overrideExpiryDate = overrideDate;
        } else {
          payload.confirmCalculatedExpiry = confirmCalc;
        }
      }

      const resp = await apiFetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) {
        setError(data?.error?.message || "保存失败，请检查填写内容");
        return;
      }

      const msg = data?.warningMessage
        ? `已入库「${name.trim()}」（${data.warningMessage}）`
        : `已记录新购食材「${name.trim()}」`;
      resetForm();
      onCreated(msg);
      onClose();
    } catch {
      setError("网络异常，表单已保留，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2b2520]/45 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="animate-modal-rise w-full max-w-[440px] bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto p-5 shadow-2xl">
        <div className="flex items-start justify-between pb-3.5 border-b border-[rgba(120,92,68,0.1)]">
          <div>
            <p className="font-mono-num text-[10px] tracking-[0.18em] uppercase text-[#9e9388]">
              NEW ENTRY
            </p>
            <h2 className="font-bold text-xl text-[#2b2520] mt-0.5">
              手动记录新购食材
            </h2>
            <p className="text-xs text-[#6f645b] mt-0.5">
              仅 4 项必填，同种食材不同购买批次独立保存
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white border border-[rgba(120,92,68,0.12)] flex items-center justify-center text-[#6f645b] hover:text-[#2b2520] cursor-pointer"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {onSwitchScan && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchScan();
            }}
            className="mt-3.5 w-full py-2.5 px-3.5 rounded-2xl bg-[#fbf0e8] border border-[#c96a3b]/20 text-xs font-medium text-[#c96a3b] hover:bg-[#f7e4d6] flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            嫌打字麻烦？切换「拍小票 / 拍菜一键批量入库」
          </button>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
              食材名称 <span className="text-[#c24130]">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：菠菜、鸡蛋、牛奶、番茄"
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm text-[#2b2520] placeholder:text-[#9e9388] focus:outline-none focus:border-[#c96a3b]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
                数量 <span className="text-[#c24130]">*</span>
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                value={purchasedQty}
                onChange={(e) => setPurchasedQty(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520] focus:outline-none focus:border-[#c96a3b]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
                单位 <span className="text-[#c24130]">*</span>
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="个 / 把 / 盒 / 克"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm text-[#2b2520] placeholder:text-[#9e9388] focus:outline-none focus:border-[#c96a3b]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {COMMON_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUnit(u)}
                className={`px-3 py-1 rounded-full text-xs border transition cursor-pointer ${
                  unit === u
                    ? "bg-[#c96a3b] text-white border-[#c96a3b]"
                    : "bg-white text-[#6f645b] border-[rgba(120,92,68,0.14)] hover:border-[#c96a3b]/40"
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
                购买日期 <span className="text-[#c24130]">*</span>
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520] focus:outline-none focus:border-[#c96a3b]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6f645b] mb-1.5">
                购入金额（¥，选填）
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                placeholder="计入本月账本"
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520] placeholder:text-[#9e9388] focus:outline-none focus:border-[#c96a3b]"
              />
            </div>
          </div>

          {/* 期限信息区（选填） */}
          <div className="pt-4 border-t border-dashed border-[rgba(120,92,68,0.15)]">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold text-[#2b2520]">
                期限信息
              </span>
              <span className="text-[11px] font-mono-num text-[#9e9388]">
                OPTIONAL · 选填
              </span>
            </div>

            <div className="grid grid-cols-3 bg-[#f3ede4] p-1 rounded-2xl gap-1">
              {(
                [
                  ["NONE", "暂不填写"],
                  ["DIRECT_INPUT", "填到期日期"],
                  ["SHELF_LIFE_CALC", "填保质期"],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setExpiryMode(val);
                    setManualOverride(false);
                  }}
                  className={`py-2 text-xs font-medium rounded-xl transition cursor-pointer ${
                    expiryMode === val
                      ? "bg-white text-[#2b2520] shadow-xs"
                      : "text-[#6f645b]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {expiryMode === "DIRECT_INPUT" && (
              <div className="mt-3">
                <label className="block text-xs text-[#6f645b] mb-1">
                  直接选择到期日期（将作为期限关注依据）
                </label>
                <input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520]"
                />
              </div>
            )}

            {expiryMode === "SHELF_LIFE_CALC" && (
              <div className="mt-3 space-y-3">
                <div>
                  <label className="block text-xs text-[#6f645b] mb-1">
                    保质期天数（按购买日期推算）
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={shelfLifeDays}
                      onChange={(e) => {
                        setShelfLifeDays(e.target.value);
                        setConfirmCalc(false);
                      }}
                      placeholder="例如：5"
                      className="flex-1 px-3.5 py-2.5 rounded-2xl border border-[rgba(120,92,68,0.14)] bg-white text-sm font-mono-num text-[#2b2520]"
                    />
                    <span className="text-sm text-[#6f645b]">天</span>
                  </div>
                </div>

                {calculatedDate ? (
                  <div className="rounded-2xl border border-[#4f6f52]/25 bg-[#eef4ec] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[#4f6f52] font-mono-num">
                        <CalendarCheck2 className="w-4 h-4" />
                        <span>推算到期日：{calculatedDate}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setManualOverride(!manualOverride);
                          setOverrideDate(calculatedDate);
                        }}
                        className="text-xs text-[#c96a3b] underline cursor-pointer"
                      >
                        {manualOverride ? "恢复换算结果" : "手动改填"}
                      </button>
                    </div>

                    {manualOverride ? (
                      <div>
                        <label className="block text-xs text-[#6f645b] mb-1">
                          改填您确认的到期日期（将废弃原换算结果）
                        </label>
                        <input
                          type="date"
                          value={overrideDate}
                          onChange={(e) => setOverrideDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[rgba(120,92,68,0.16)] bg-white text-sm font-mono-num"
                        />
                      </div>
                    ) : (
                      <>
                        <label className="flex items-start gap-2 text-xs text-[#2b2520] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmCalc}
                            onChange={(e) => setConfirmCalc(e.target.checked)}
                            className="mt-0.5 rounded accent-[#c96a3b]"
                          />
                          <span>
                            我已核对并确认此推算到期日期（确认后才纳入「需优先处理」提醒）
                          </span>
                        </label>
                        {!confirmCalc && (
                          <p className="text-xs text-[#8c4b14] bg-[#fff4df] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              未勾选确认也可保存，但不作为临期提醒依据
                            </span>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                ) : (
                  shelfLifeDays.trim() !== "" && (
                    <p className="text-xs text-[#8c4b14] bg-[#fff4df] rounded-xl px-3 py-2">
                      当前输入无法换算明确到期日；直接保存时将仅保留基本信息，不产生期限依据。
                    </p>
                  )
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="text-xs text-[#c24130] bg-[#fdeceb] border border-[#f2c4c0] rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-[0_6px_18px_rgba(201,106,59,0.28)] cursor-pointer"
          >
            {submitting ? "正在放进冰箱..." : "放进冰箱库存"}
          </button>
        </form>
      </div>
    </div>
  );
}
