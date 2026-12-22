"use client";

import { useRef, useState } from "react";
import { Kitchen } from "../../components/Kitchen";
import type { InventoryItemDTO } from "../../components/types";

const samples = [
  "鲜牛奶",
  "鸡蛋",
  "芝士",
  "吐司",
  "牛排",
  "橙汁",
  "鸡腿",
  "鲜鱼",
  "番茄",
  "西兰花",
  "胡萝卜",
  "草莓",
  "苹果",
  "葡萄",
  "黄瓜",
  "香蕉",
  "柠檬",
];
function sample(name: string, index: number): InventoryItemDTO {
  const days = [0, 4, 8].includes(index) ? index / 4 + 1 : 6;
  const date = (offset: number) =>
    new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  return {
    id: String(index),
    name,
    purchasedQty: 2,
    remainingQty: 2,
    unit: "份",
    purchaseDate: date(-1),
    status: "IN_STOCK",
    expiryDate: date(days),
    expirySource: "DIRECT_INPUT",
    shelfLifeDays: null,
    isExpiryConfirmed: true,
    expiryEvaluation: {
      hasValidBasis: true,
      isUnconfirmedCalc: false,
      isPriority: days <= 3,
      isNearExpiry: days <= 3,
      isExpired: false,
      daysUntilExpiry: days,
      dateStatusLabel: `距到期 ${days} 天`,
      basisSummary: `到期 ${date(days)}`,
    },
  };
}

export default function Demo() {
  const [items, setItems] = useState(() => samples.slice(0, 12).map(sample));
  const bag = useRef<HTMLDialogElement>(null);
  return (
    <main className="kitchen-wall min-h-screen px-4 py-8">
      <header className="max-w-[880px] mx-auto flex justify-between text-sm text-emerald-900 mb-6">
        <span>示例冰箱 · 刷新后重置</span>
        <a href="/">进入我的厨房 ↗</a>
      </header>
      <Kitchen
        items={items}
        add={() => bag.current?.showModal()}
        consume={(item) =>
          setItems(
            items
              .map((i) =>
                i.id === item.id
                  ? { ...i, remainingQty: i.remainingQty - 1 }
                  : i,
              )
              .filter((i) => i.remainingQty > 0),
          )
        }
      />
      <dialog ref={bag} className="fk-details">
        <h2>购物袋</h2>
        <div className="flex flex-wrap justify-center gap-2 my-4">
          {samples.slice(12).map((name) => (
            <button
              className="cursor-pointer"
              key={name}
              onClick={() => {
                setItems([sample(name, Date.now()), ...items]);
                bag.current?.close();
              }}
            >
              ＋ {name}
            </button>
          ))}
        </div>
        <button
          className="cursor-pointer mx-auto"
          onClick={() => bag.current?.close()}
        >
          关闭
        </button>
      </dialog>
    </main>
  );
}
