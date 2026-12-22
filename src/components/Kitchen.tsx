"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  List,
  Refrigerator,
  ShoppingBag,
  X,
  Pencil,
  Trash2,
  Utensils,
  Leaf,
  Bell,
} from "lucide-react";
import type { InventoryItemDTO as Item } from "./types";
import "./kitchen.css";

const produce: [RegExp, string][] = [
  [/番茄|西红柿/, "tomato"],
  [/西兰花|花椰菜/, "broccoli"],
  [/胡萝卜/, "carrot"],
  [/黄瓜/, "cucumber"],
  [/草莓/, "strawberry"],
  [/葡萄/, "grapes"],
  [/牛油果/, "avocado"],
  [/苹果/, "red_apple"],
  [/香蕉/, "banana"],
  [/土豆|马铃薯/, "potato"],
  [/橙|桔|橘/, "tangerine"],
  [/柠檬/, "lemon"],
  [/菜|葱|蔬/, "leafy_green"],
];
const pantry: [RegExp, string][] = [
  [/鸡蛋|鸭蛋|^蛋$/, "egg"],
  [/黄油/, "butter"],
  [/奶酪|芝士/, "cheese_wedge"],
  [/奶/, "glass_of_milk"],
  [/吐司|面包/, "bread"],
  [/鸡腿|鸡肉/, "poultry_leg"],
  [/肉|牛排/, "cut_of_meat"],
  [/鱼/, "fish"],
  [/汁|饮/, "beverage_box"],
];
function art(name: string) {
  const packaged = pantry.find(([pattern]) => pattern.test(name));
  const fruit = !packaged && produce.find(([pattern]) => pattern.test(name));
  const file = packaged ?? (fruit || undefined);
  return { src: `/food/${file?.[1] ?? "canned_food"}.png`, fruit: !!fruit };
}

type Action = (item: Item) => void;
type Props = {
  items: Item[];
  busy?: boolean;
  error?: string | null;
  retry?: () => void;
  add: () => void;
  edit?: Action;
  consume: Action;
  remove?: Action;
  list?: () => void;
};

export function Kitchen({
  items,
  busy,
  error,
  retry,
  add,
  edit,
  consume,
  remove,
  list,
}: Props) {
  const [priority, setPriority] = useState(false);
  const [open, setOpen] = useState(false);
  const [flat, setFlat] = useState(false);
  const [selected, select] = useState<Item | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);
  const urgent = items.filter((i) => i.expiryEvaluation.isPriority);
  const visible = priority ? urgent : items;
  const fruit = visible.filter((i) => art(i.name).fruit);
  const rest = visible.filter((i) => !art(i.name).fruit);
  const rows = Array.from(
    { length: Math.max(2, Math.ceil(rest.length / 4)) },
    (_, n) => rest.slice(n * 4, n * 4 + 4),
  );
  function food(i: Item) {
    const ev = i.expiryEvaluation;
    return (
      <button
        className="fk-food"
        key={i.id}
        onClick={() => select(i)}
        title={`${i.name} · ${ev.dateStatusLabel}`}
      >
        <img src={art(i.name).src} alt="" />
        <span>
          <b>{i.name}</b> {i.remainingQty}
          {i.unit}
        </span>
        {(flat || ev.isPriority || !ev.hasValidBasis) && (
          <small
            className={ev.isExpired ? "late" : ev.isPriority ? "soon" : ""}
          >
            {flat
              ? ev.dateStatusLabel
              : ev.isExpired
                ? "已超期"
                : !ev.hasValidBasis
                  ? "日期待定"
                  : ev.daysUntilExpiry === 0
                    ? "今天到期"
                    : `剩 ${ev.daysUntilExpiry} 天`}
          </small>
        )}
      </button>
    );
  }
  function act(fn: Action) {
    if (selected) {
      dialog.current?.close();
      fn(selected);
    }
  }
  return (
    <section className="fk">
      <div className="fk-controls">
        <h1>
          我的冰箱 <small>{busy ? "…" : `${items.length} 项`}</small>
        </h1>
        <button
          title={flat ? "冰箱视图" : "列表视图"}
          onClick={list ?? (() => setFlat(!flat))}
        >
          {flat ? <Refrigerator /> : <List />}
        </button>
        <button className="fk-add" onClick={add}>
          <ShoppingBag size={18} />
          记录新购
        </button>
      </div>
      {priority && (
        <div className="mb-3 rounded-xl bg-[#fff3c4]/90 border border-[#ecd07a] px-3.5 py-2 text-xs text-[#7a3809] flex items-center justify-between gap-2">
          <span>
            日期状态仅供参考，是否需要处理请结合实物自行判断（仅筛选您亲自填写或确认过到期日的食材）
          </span>
          <button
            type="button"
            onClick={() => setPriority(false)}
            className="shrink-0 underline font-semibold"
          >
            查看全部
          </button>
        </div>
      )}
      {error ? (
        <button onClick={retry}>{error} · 重新加载</button>
      ) : (
        <>
        <div className="fk-body">
          <aside>
            <em>FreshKeeper</em>
            <button
              className="fk-note"
              aria-pressed={priority}
              onClick={() => setPriority(!priority)}
            >
              <strong>
                <Bell size={17} />
                优先处理 · {urgent.length}
              </strong>
              {urgent.slice(0, 3).map((i) => (
                <span key={i.id}>
                  {i.name} ·{" "}
                  {i.expiryEvaluation.isExpired
                    ? "超期"
                    : `${i.expiryEvaluation.daysUntilExpiry} 天`}
                </span>
              ))}
              <b>
                {priority
                  ? "查看全部 ↗"
                  : urgent.length
                    ? "查看提醒 ↗"
                    : "暂无提醒"}
              </b>
            </button>
            <button className="fk-bag" onClick={add} title="记录新购">
              <img src="/food/shopping_bags.png" alt="购物袋" />
            </button>
          </aside>
          <div className="fk-inside" aria-busy={busy}>
            {busy ? (
              <p className="fk-empty-overlay">正在整理冰箱…</p>
            ) : flat ? (
              !visible.length ? (
                <p className="fk-empty-overlay">
                  {priority ? "暂无需优先处理的食材" : "冰箱还是空的"}
                  <button onClick={priority ? () => setPriority(false) : add}>
                    {priority ? "查看全部" : "添加第一份食材"}
                  </button>
                </p>
              ) : (
                <div className="fk-flat">{visible.map(food)}</div>
              )
            ) : (
              <>
                {!visible.length && (
                  <div className="fk-empty-float">
                    <div className="fk-empty-card">
                      <span>
                        {priority ? "暂无需优先处理的食材" : "冰箱里还是空的"}
                      </span>
                      <button
                        onClick={priority ? () => setPriority(false) : add}
                      >
                        {priority ? "查看全部" : "添加第一份食材"}
                      </button>
                    </div>
                  </div>
                )}
                {rows.map((row, n) => (
                  <div className="fk-row" key={n}>
                    <span className="fk-shelf-tag" aria-hidden="true">
                      {n === 0 ? "冷藏上层 · 4°C" : `冷藏第 ${n + 1} 层`}
                    </span>
                    {row.map(food)}
                  </div>
                ))}
                <div className={`fk-bin ${open ? "pulled" : ""}`}>
                  <div className="fk-row">
                    {(open ? fruit : fruit.slice(0, 4)).map(food)}
                  </div>
                  <button
                    className="fk-handle"
                    aria-expanded={open}
                    onClick={() => setOpen(!open)}
                  >
                    <Leaf size={16} />
                    果蔬保鲜 · {fruit.length}
                    <ChevronDown size={16} />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        </>
      )}
      <dialog
        ref={dialog}
        className="fk-details"
        aria-label="食材详情"
        onClose={() => select(null)}
      >
        {selected && (
          <>
            <button
              className="absolute right-3 top-3"
              title="关闭"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </button>
            <img src={art(selected.name).src} alt="" />
            <h2>
              {selected.name} · {selected.remainingQty}
              {selected.unit}
            </h2>
            <p>{selected.expiryEvaluation.dateStatusLabel}</p>
            <p>
              购于 {selected.purchaseDate}{" "}
              {selected.expiryEvaluation.basisSummary}
            </p>
            <div className="flex gap-2 justify-center mt-5">
              <button className="fk-add" onClick={() => act(consume)}>
                <Utensils size={16} />
                {edit ? "记录消耗" : "消耗一份"}
              </button>
              {edit && (
                <button title="编辑" onClick={() => act(edit)}>
                  <Pencil />
                </button>
              )}
              {remove && (
                <button title="删除" onClick={() => act(remove)}>
                  <Trash2 />
                </button>
              )}
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
