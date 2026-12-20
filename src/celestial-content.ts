import type { Locale } from "./content";

export interface WildernessMeta {
  id: string;
  seal: Record<Locale, string>;
  title: Record<Locale, string>;
  poem: Record<Locale, string>;
  hint: Record<Locale, string>;
  mobileHint: Record<Locale, string>;
}

export const wildernessMeta: WildernessMeta = {
  id: "wilderness",
  seal: {
    zh: "下卷 · 林间旧梦 · 千禧木桌与森林微风",
    en: "VOLUME II · WOODLAND REVERIE · 2004 DESK & FOREST BREEZE",
  },
  title: {
    zh: "林间旧梦 · 2004",
    en: "Woodland Reverie · 2004",
  },
  poem: {
    zh: "穿过光影交织的记忆长廊，午后林间的斜阳越过树冠与蕨叶，落在老木桌与 2004 年的银框显示器上；风声与电钢琴轻响，旧日桌面依然在此守候。",
    en: "Beyond the corridor of memory, afternoon sunlight filters through tall forest canopies onto a weathered oak desk and a 2004 silver-bezel monitor—wind and soft Rhodes drift among the ferns.",
  },
  hint: {
    zh: "双击桌面图标开启千禧应用 · 点击显示器边框退入林间全景 · 滚轮自由推进",
    en: "DOUBLE-CLICK XP ICONS · CLICK MONITOR BEZEL FOR WOODLAND VIEW · SCROLL TO DOLLY",
  },
  mobileHint: {
    zh: "点按图标开启应用 · 点击屏幕边缘退入林间全景",
    en: "TAP XP ICONS · TAP OUTSIDE SCREEN FOR WOODLAND CLEARING",
  },
};
