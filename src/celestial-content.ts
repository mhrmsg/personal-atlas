import type { Locale } from "./content";

export interface WildernessMeta {
  id: string;
  seal: Record<Locale, string>;
  title: Record<Locale, string>;
  poem: Record<Locale, string>;
  hint: Record<Locale, string>;
}

export const wildernessMeta: WildernessMeta = {
  id: "wilderness",
  seal: {
    zh: "下卷 · 太虚圣境",
    en: "BEYOND THE CITY · SACRED PROMONTORY",
  },
  title: {
    zh: "圣环临渊",
    en: "Beneath the Divine Halo",
  },
  poem: {
    zh: "万顷金芒迎风伏起，循神道直抵断崖，仰望破云而降的漫天圣辉。",
    en: "Golden plumes bow across the cliff promontory; step onto the abyssal altar beneath the blazing celestial halo.",
  },
  hint: {
    zh: "滚轮或点圣环直抵断崖祭坛 · 移鼠拨草 · 拖拽仰望",
    en: "SCROLL OR CLICK HALO TO APPROACH · MOVE TO PART GRASS",
  },
};
