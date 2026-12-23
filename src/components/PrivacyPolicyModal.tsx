"use client";

import { X, ShieldCheck } from "lucide-react";

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2b2520]/45 p-0 sm:p-4">
      <div className="animate-modal-rise w-full max-w-[440px] max-h-[85vh] rounded-t-3xl sm:rounded-3xl bg-[#faf7f2] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-[rgba(120,92,68,0.1)]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#4f6f52]" />
            <h3 className="text-[15px] font-semibold text-[#2b2520]">
              隐私政策与服务说明
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[#9e9388] hover:bg-[#faf7f2]"
            aria-label="关闭"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs text-[#6f645b] leading-relaxed">
          <section className="space-y-1">
            <h4 className="font-semibold text-[#2b2520]">1. 我们收集的信息</h4>
            <p>
              鲜食管家（FreshKeeper）仅收集您主动创建的用户名、加密后的密码哈希，以及您自行录入的食材库存、消耗记录、买菜账本与私房菜谱，用于向您提供个人冰箱管理与菜谱匹配服务。
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[#2b2520]">2. 相机与相册权限说明</h4>
            <p>
              当您使用「拍小票 / 拍菜入库」或「菜谱截图识别」功能时，应用仅在您主动选择或拍摄照片时读取图片，并将其发送至视觉识别模型以提取食材与步骤文字，不在服务端长期留存您的原始照片。
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[#2b2520]">3. 食品安全与临期提醒声明</h4>
            <p>
              本应用提供的临期状态、到期提醒与菜谱建议仅供个人家庭日常参考，不构成食品安全或医学检验结论。食用前请务必结合食材实际外观、气味与储存环境自行判断。
            </p>
          </section>

          <section className="space-y-1">
            <h4 className="font-semibold text-[#2b2520]">4. 账号注销与数据删除权</h4>
            <p>
              您可以随时在「我的 → 注销账号」中验证密码并一键永久注销账号。注销完成后，您的账号、食材库存、消耗历史、提醒设置与私房菜谱将被立即且不可逆地彻底清除。
            </p>
          </section>
        </div>

        <div className="px-5 py-3.5 bg-white border-t border-[rgba(120,92,68,0.1)]">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-full bg-[#2b2520] text-[#faf7f2] text-xs font-medium"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}
