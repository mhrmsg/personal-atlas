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
    en: "BEYOND THE CITY · MISTY WILDERNESS",
  },
  title: {
    zh: "雾野听风",
    en: "Where Wind Parts the Tall Grass",
  },
  poem: {
    zh: "十万青芒随阵风伏起，循草间流萤风灯，向浓雾深处的太虚残环缓步而行。",
    en: "Wild stalks bow to rolling mountain gusts; follow the reed-dew lanterns toward the misty celestial ring.",
  },
  hint: {
    zh: "移鼠拨草 · 点灯唤光 · 滚轮步入深雾（上滚回返城廓）",
    en: "MOVE TO PART GRASS · CLICK LANTERNS · SCROLL TO WALK DEEPER",
  },
};
