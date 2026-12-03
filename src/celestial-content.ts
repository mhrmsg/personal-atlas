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
    zh: "下卷 · 山海旷野",
    en: "BEYOND THE CITY · MISTY MEADOW",
  },
  title: {
    zh: "草海逢风",
    en: "Wind in Her Hair",
  },
  poem: {
    zh: "青芒随阵风层层伏起，雾青长衣迎风舒卷，她在深草间轻抚鬓边乱发。",
    en: "Wild stalks bow in rolling waves; in flowing celadon linen, she gently tucks a wind-blown lock behind her ear.",
  },
  hint: {
    zh: "滚轮走近凝望 · 点击人物或拨草唤风轻抚发鬓（上滚回返城廓）",
    en: "SCROLL TO STEP CLOSER · CLICK OR MOVE TO STIR THE BREEZE",
  },
};
