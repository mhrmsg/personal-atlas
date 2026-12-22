export function seededRandom(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}
// Streets and plazas share one elevation so cars, curbs and scenes meet cleanly.
export function elevation(_x: number, _z: number) {
  return 0;
}
export const locations = [
  {
    id: "campus",
    number: "01",
    x: -16,
    z: 12,
    name: { zh: "启程", en: "Campus" },
    subtitle: {
      zh: "校园 · 钟楼与单车",
      en: "CAMPUS · UNDER THE CLOCKTOWER",
    },
    english: "CAMPUS DAYS",
    caption: {
      zh: "拍完钟楼前的毕业照，收拾行李去下一站。",
      en: "One last photo by the clocktower before heading out.",
    },
  },
  {
    id: "flight",
    number: "02",
    x: 23,
    z: -21,
    name: { zh: "试飞", en: "Fieldwork" },
    subtitle: {
      zh: "外场 · 飞控与测试",
      en: "FIELDWORK · FLIGHT & TELEMETRY",
    },
    english: "OUTDOOR FLIGHT",
    caption: {
      zh: "在真风里改参数、看回传，把飞机调稳。",
      en: "Tuning flight code against real wind out on the pad.",
    },
  },
  {
    id: "workday",
    number: "03",
    x: -27,
    z: -17,
    name: { zh: "日常", en: "Workday" },
    subtitle: {
      zh: "案头 · 白板与长桌",
      en: "WORKDAY · WHITEBOARD & DESK",
    },
    english: "AT THE LONG TABLE",
    caption: {
      zh: "对着白板拆问题，在键盘声里把东西做出来。",
      en: "Working through problems around a shared table and whiteboard.",
    },
  },
  {
    id: "studio",
    number: "04",
    x: 24,
    z: 25,
    name: { zh: "拍片", en: "Studio" },
    subtitle: {
      zh: "片场 · 灯光与剪辑",
      en: "STUDIO · LIGHTS & TIMELINE",
    },
    english: "CAMERA & CUTS",
    caption: {
      zh: "布好柔光灯打板开拍，晚上回去慢慢剪片子。",
      en: "Setting lights for a take, then cutting the footage at night.",
    },
  },
] as const;
