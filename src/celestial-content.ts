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
    zh: "下卷 · 千禧书房 · Windows XP 与梦核电台",
    en: "VOLUME II · MILLENNIUM DESK · WINDOWS XP & DREAMCORE FM",
  },
  title: {
    zh: "千禧神经桌面 · 2004",
    en: "Millennium XP · Dreamcore Desk",
  },
  poem: {
    zh: "穿过 NerveGear 跃迁隧道，午后斜阳透过百叶窗落在 2004 年的银框 HP 显示器与衍射光盘上；梦核电钢琴缓缓流淌，大肥鱼、Claude 与 GPT 正从屏幕里探出头来。",
    en: "Beyond the NerveGear warp tunnel, afternoon sunbeams slant across a 2004 silver-bezel HP monitor and holographic CDs—Dreamcore Rhodes drift through the room as Chubby Fish, Claude, and GPT hop out of Windows XP.",
  },
  hint: {
    zh: "双击桌面图标启动应用 · 拖拽三维萌宠站上窗口标题栏 · 滚轮或右上角切换书房环视与专注屏幕",
    en: "DOUBLE-CLICK XP ICONS · DRAG 3D MASCOTS ONTO WINDOWS · TOGGLE 3/4 DESK DIORAMA & MONITOR FOCUS",
  },
  mobileHint: {
    zh: "点按图标打开千禧应用 · 拖拽大肥鱼/Claude/GPT 互动 · 右上角切换书房全景",
    en: "TAP XP ICONS · POKE OR DRAG 3D MASCOTS · TOGGLE 3D BEDROOM VIEW TOP-RIGHT",
  },
};
