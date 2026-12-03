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
    en: "In the Windswept Grass",
  },
  poem: {
    zh: "青芒随阵风层层伏起，雾霭微光里，有人立于深草凝望。",
    en: "Wild stalks bow in rolling waves of mist and warm light, where a quiet gaze meets the wind.",
  },
  hint: {
    zh: "滚轮走近凝望 · 移鼠拨草生风（上滚回返城廓）",
    en: "SCROLL TO STEP CLOSER · MOVE TO PART THE GRASS",
  },
};
