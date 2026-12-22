export interface DishVisual {
  primaryIcon: string;
  secondaryIcon?: string;
  plateBg: string;
  accentBg: string;
  cookMinutes: number;
  tag: string;
}

const DISH_VISUAL_RULES: Array<{
  keywords: string[];
  visual: DishVisual;
}> = [
  {
    keywords: ["番茄", "西红柿", "蛋"],
    visual: {
      primaryIcon: "/food/tomato.png",
      secondaryIcon: "/food/egg.png",
      plateBg: "from-[#FFF4EB] to-[#FDE4D2]",
      accentBg: "#E67E45",
      cookMinutes: 10,
      tag: "一人食快手",
    },
  },
  {
    keywords: ["菠菜", "青菜", "生菜", "油麦菜", "豆腐"],
    visual: {
      primaryIcon: "/food/leafy_green.png",
      secondaryIcon: "/food/carrot.png",
      plateBg: "from-[#F2F7F0] to-[#E2EFE0]",
      accentBg: "#5B7E58",
      cookMinutes: 12,
      tag: "清爽低负担",
    },
  },
  {
    keywords: ["黄瓜", "青瓜"],
    visual: {
      primaryIcon: "/food/cucumber.png",
      secondaryIcon: "/food/egg.png",
      plateBg: "from-[#F1F8F2] to-[#DCF0DF]",
      accentBg: "#4F8A64",
      cookMinutes: 8,
      tag: "8分钟搞定",
    },
  },
  {
    keywords: ["西兰花", "菜花", "花椰菜"],
    visual: {
      primaryIcon: "/food/broccoli.png",
      secondaryIcon: "/food/carrot.png",
      plateBg: "from-[#EFF7F1] to-[#DCECE0]",
      accentBg: "#4C7A57",
      cookMinutes: 10,
      tag: "减脂友好",
    },
  },
  {
    keywords: ["土豆", "马铃薯"],
    visual: {
      primaryIcon: "/food/potato.png",
      secondaryIcon: "/food/carrot.png",
      plateBg: "from-[#FDF6EA] to-[#F7E7CA]",
      accentBg: "#C7823B",
      cookMinutes: 12,
      tag: "下饭神器",
    },
  },
  {
    keywords: ["牛", "肥牛", "猪", "肉", "排骨"],
    visual: {
      primaryIcon: "/food/cut_of_meat.png",
      secondaryIcon: "/food/tomato.png",
      plateBg: "from-[#FDF1EC] to-[#F7DBD0]",
      accentBg: "#C95D3A",
      cookMinutes: 15,
      tag: "一人食硬菜",
    },
  },
  {
    keywords: ["鸡", "鸡翅", "鸡胸"],
    visual: {
      primaryIcon: "/food/poultry_leg.png",
      secondaryIcon: "/food/broccoli.png",
      plateBg: "from-[#FEF4E8] to-[#F9E1C4]",
      accentBg: "#D17B36",
      cookMinutes: 15,
      tag: "高蛋白快手",
    },
  },
  {
    keywords: ["鱼", "虾"],
    visual: {
      primaryIcon: "/food/fish.png",
      secondaryIcon: "/food/lemon.png",
      plateBg: "from-[#EEF6FA] to-[#D9ECF6]",
      accentBg: "#46829E",
      cookMinutes: 15,
      tag: "鲜嫩一人餐",
    },
  },
  {
    keywords: ["牛奶", "面包", "吐司", "燕麦", "早餐"],
    visual: {
      primaryIcon: "/food/glass_of_milk.png",
      secondaryIcon: "/food/bread.png",
      plateBg: "from-[#FBF6EE] to-[#F2E5D2]",
      accentBg: "#B6834D",
      cookMinutes: 5,
      tag: "5分钟早餐",
    },
  },
  {
    keywords: ["牛油果", "沙拉", "轻食"],
    visual: {
      primaryIcon: "/food/avocado.png",
      secondaryIcon: "/food/egg.png",
      plateBg: "from-[#F2F7EE] to-[#E1EED8]",
      accentBg: "#5B8449",
      cookMinutes: 8,
      tag: "轻食减脂",
    },
  },
];

const DEFAULT_VISUAL: DishVisual = {
  primaryIcon: "/food/tomato.png",
  secondaryIcon: "/food/leafy_green.png",
  plateBg: "from-[#FBF4EC] to-[#F3E2D0]",
  accentBg: "#C96A3B",
  cookMinutes: 15,
  tag: "一人食快手",
};

export function pickDishVisual(text: string): DishVisual {
  for (const rule of DISH_VISUAL_RULES) {
    if (rule.keywords.some((k) => text.includes(k))) {
      return rule.visual;
    }
  }
  return DEFAULT_VISUAL;
}

export function extractDishTitle(description: string): string {
  const clean = description.trim();
  const colonIdx = clean.indexOf("：");
  if (colonIdx > 1 && colonIdx <= 18) {
    return clean.slice(0, colonIdx);
  }
  const match = clean.match(/制作([^，,。]{2,14})/);
  if (match?.[1]) {
    return match[1].replace(/经典快手|清淡家常|清爽小炒|家常快手/g, "").trim() || match[1];
  }
  return clean.slice(0, 14);
}
