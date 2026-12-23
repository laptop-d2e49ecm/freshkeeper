"use client";

import { useState } from "react";
import { X, Link2, Sparkles, Camera, Clock } from "lucide-react";
import { apiFetch } from "@/lib/api-client";

function compressImageFile(file: File, maxDim = 960): Promise<string> {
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
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

interface OcrRecipeDraft {
  title: string;
  cookMinutes: number | null;
  difficulty: string;
  ingredients: string[];
  steps: string[];
}

export function ImportRecipeModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [mode, setMode] = useState<"screenshot" | "link">("screenshot");

  // 截图识谱状态
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [draft, setDraft] = useState<OcrRecipeDraft | null>(null);
  const [optionalLink, setOptionalLink] = useState("");

  // 1 秒贴链接状态
  const [shareText, setShareText] = useState("");
  const [customTitle, setCustomTitle] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSelectScreenshot(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScanning(true);
    try {
      const compressed = await compressImageFile(file, 960);
      setCoverImage(compressed);

      const resp = await apiFetch("/api/vision/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: compressed }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error?.message ?? "识图提取菜谱失败，请换一张清晰的截图");
        return;
      }
      setDraft(data.recipe);
    } catch (err) {
      setError(err instanceof Error ? err.message : "上传识图失败");
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveScreenshotRecipe() {
    if (!draft || !coverImage) return;
    setSubmitting(true);
    setError(null);
    try {
      let cleanUrl = "";
      let platform: "DOUYIN" | "XIAOHONGSHU" | "OTHER" = "OTHER";
      if (optionalLink.trim()) {
        const parseResp = await apiFetch("/api/saved-recipes/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: optionalLink.trim() }),
        });
        const parsed = await parseResp.json();
        if (parseResp.ok && parsed.sourceUrl) {
          cleanUrl = parsed.sourceUrl;
          platform = parsed.platform ?? "OTHER";
        }
      }

      const resp = await apiFetch("/api/saved-recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title,
          sourceUrl: cleanUrl,
          platform,
          coverImage,
          cookMinutes: draft.cookMinutes,
          difficulty: draft.difficulty,
          ingredients: draft.ingredients,
          steps: draft.steps,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error?.message ?? "保存菜谱失败");
        return;
      }
      setCoverImage(null);
      setDraft(null);
      setOptionalLink("");
      onCreated();
      onClose();
    } catch {
      setError("网络异常，保存失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickLinkImport(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!shareText.trim()) {
      setError("请先粘贴抖音或小红书的分享文案 / 链接");
      return;
    }

    setSubmitting(true);
    try {
      const parseResp = await apiFetch("/api/saved-recipes/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: shareText.trim() }),
      });
      const parsed = await parseResp.json();
      if (!parseResp.ok || !parsed.sourceUrl) {
        setError(parsed?.error?.message ?? "未检测到有效的 http/https 链接");
        return;
      }

      const finalTitle =
        customTitle.trim() ||
        parsed.suggestedTitle?.trim() ||
        (parsed.platform === "DOUYIN"
          ? "抖音收藏菜谱"
          : parsed.platform === "XIAOHONGSHU"
          ? "小红书收藏菜谱"
          : "收藏的菜谱");

      const saveResp = await apiFetch("/api/saved-recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalTitle.slice(0, 60),
          sourceUrl: parsed.sourceUrl,
          platform: parsed.platform ?? "OTHER",
          ingredients: Array.isArray(parsed.suggestedIngredients)
            ? parsed.suggestedIngredients
            : [],
        }),
      });
      const saved = await saveResp.json();
      if (!saveResp.ok) {
        setError(saved?.error?.message ?? "保存失败");
        return;
      }

      setShareText("");
      setCustomTitle("");
      onCreated();
      onClose();
    } catch {
      setError("网络异常，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2b2520]/45 backdrop-blur-[2px] p-0 sm:p-4">
      <div className="animate-modal-rise w-full max-w-[440px] max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#faf7f2] border border-[rgba(120,92,68,0.14)] shadow-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-[18px] font-semibold text-[#2b2520]">
              收藏私房菜谱
            </h3>
            <p className="text-xs text-[#6f645b] mt-0.5">
              传菜谱截图 AI 自动抽食材做法，或 1 秒贴链接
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

        {/* 2 模式切换 */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white border border-[rgba(120,92,68,0.1)] mb-4">
          <button
            type="button"
            onClick={() => {
              setMode("screenshot");
              setError(null);
            }}
            className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === "screenshot"
                ? "bg-[#c96a3b] text-white shadow-sm"
                : "text-[#6f645b]"
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            传菜谱截图（AI提取）
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("link");
              setError(null);
            }}
            className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === "link"
                ? "bg-[#2b2520] text-white shadow-sm"
                : "text-[#6f645b]"
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            1 秒贴链接
          </button>
        </div>

        {mode === "screenshot" ? (
          <div className="space-y-3.5">
            <label className="block cursor-pointer rounded-3xl border-2 border-dashed border-[#c96a3b]/35 bg-white hover:bg-[#fbf0e8]/40 p-4 text-center transition">
              {coverImage ? (
                <div className="space-y-2">
                  <img
                    src={coverImage}
                    alt="菜谱截图"
                    className="w-full max-h-44 object-cover rounded-2xl mx-auto"
                  />
                  <span className="inline-block text-xs text-[#c96a3b] font-medium">
                    {scanning ? "AI 正在读取菜名、食材与步骤..." : "点击更换菜谱截图"}
                  </span>
                </div>
              ) : (
                <div className="space-y-2 py-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#fbf0e8] text-[#c96a3b] mx-auto flex items-center justify-center">
                    <Camera className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-semibold text-[#2b2520]">
                    上传抖音 / 小红书菜谱截图
                  </div>
                  <p className="text-xs text-[#9e9388]">
                    自动提取菜名、成品图、食材、耗时、难易度与做法步骤
                  </p>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handleSelectScreenshot}
                disabled={scanning}
                className="hidden"
              />
            </label>

            {scanning && (
              <div className="rounded-2xl bg-[#fbf0e8] text-[#c96a3b] text-xs px-4 py-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4 animate-spin shrink-0" />
                正在用智谱视觉模型解析这道菜的食材、耗时和做法步骤...
              </div>
            )}

            {draft && !scanning && (
              <div className="rounded-3xl bg-white border border-[rgba(120,92,68,0.12)] p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-base font-bold text-[#2b2520]">
                    {draft.title}
                  </h4>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#fbf0e8] text-[#c96a3b] font-medium">
                      {draft.difficulty}
                    </span>
                    {draft.cookMinutes && (
                      <span className="text-[11px] text-[#6f645b] inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3" />
                        {draft.cookMinutes}分
                      </span>
                    )}
                  </div>
                </div>

                {draft.ingredients.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {draft.ingredients.map((ing) => (
                      <span
                        key={ing}
                        className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#eef4ec] text-[#4f6f52]"
                      >
                        {ing}
                      </span>
                    ))}
                  </div>
                )}

                {draft.steps.length > 0 && (
                  <ol className="space-y-1 text-xs text-[#6f645b] list-decimal list-inside bg-[#faf7f2] rounded-2xl p-3">
                    {draft.steps.map((s, i) => (
                      <li key={i} className="leading-relaxed">
                        {s}
                      </li>
                    ))}
                  </ol>
                )}

                <input
                  type="text"
                  value={optionalLink}
                  onChange={(e) => setOptionalLink(e.target.value)}
                  placeholder="可选：顺手贴上原视频链接（留空也能直接存）"
                  className="w-full rounded-xl bg-[#faf7f2] px-3 py-2 text-xs text-[#2b2520] placeholder:text-[#9e9388] focus:outline-none"
                />

                <button
                  type="button"
                  onClick={handleSaveScreenshotRecipe}
                  disabled={submitting}
                  className="w-full py-3 rounded-full bg-[#c96a3b] hover:bg-[#b2582c] text-white text-sm font-semibold shadow-sm disabled:opacity-50 transition"
                >
                  {submitting ? "保存中..." : "一键保存到私房菜谱"}
                </button>
              </div>
            )}

            {error && (
              <p className="text-xs text-[#c24130] bg-[#fdeceb] rounded-xl px-3 py-2">
                {error}
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={handleQuickLinkImport} className="space-y-3.5">
            <div className="rounded-2xl bg-white border border-[rgba(120,92,68,0.12)] p-3.5">
              <textarea
                value={shareText}
                onChange={(e) => setShareText(e.target.value)}
                rows={4}
                placeholder="把抖音、小红书复制出来的分享文案直接粘贴到这里..."
                className="w-full text-sm bg-[#faf7f2] rounded-xl px-3 py-2.5 text-[#2b2520] placeholder:text-[#9e9388] border border-transparent focus:border-[#c96a3b]/40 focus:bg-white focus:outline-none resize-none"
              />
            </div>

            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="自定义菜名（可选，留空自动提取）"
              className="w-full rounded-2xl bg-white border border-[rgba(120,92,68,0.14)] px-3.5 py-2.5 text-sm text-[#2b2520] placeholder:text-[#9e9388] focus:border-[#c96a3b] focus:outline-none"
            />

            {error && (
              <p className="text-xs text-[#c24130] bg-[#fdeceb] rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-full bg-[#2b2520] hover:bg-[#3f3730] text-white text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4" />
              {submitting ? "正在保存..." : "一键收藏链接"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
