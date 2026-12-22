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
    zh: "第二部分 · 2004 林间木桌与老电脑",
    en: "PART II · 2004 WOODLAND DESK & XP PC",
  },
  title: {
    zh: "林间旧电脑 · 2004",
    en: "2004 Woodland Desk",
  },
  poem: {
    zh: "树林空地上摆着一张老橡木书桌和 2004 年的银框显示器，后台放着老歌，直接敲键盘就能在屏幕记事本里打字。",
    en: "An old oak desk and a 2004 silver-bezel Windows XP monitor set out in a quiet forest clearing, with music playing and a live mechanical keyboard.",
  },
  hint: {
    zh: "双击桌面图标打开程序 · 点显示器银色外框拉远视角 · 滚轮缩放",
    en: "DOUBLE-CLICK XP ICONS · CLICK MONITOR BEZEL FOR WIDE VIEW · SCROLL TO ZOOM",
  },
  mobileHint: {
    zh: "点图标打开程序 · 点屏幕外侧拉远视角",
    en: "TAP XP ICONS · TAP OUTSIDE SCREEN FOR WIDE VIEW",
  },
};
