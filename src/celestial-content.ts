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
    zh: "青芒随阵风层层伏起；穿草走近时，她自雾光里轻轻俯身，垂眸向你盈盈眨眼。",
    en: "Wild stalks part as you step low through the grass; she leans gently down through the mist, blinking softly into your gaze.",
  },
  hint: {
    zh: "滚轮低身拨草走近 · 点击看她俯身垂眸眨眼与碎发随风（上滚回返城廓）",
    en: "SCROLL TO CROUCH CLOSER IN THE GRASS · CLICK TO STIR HER GAZE",
  },
};
