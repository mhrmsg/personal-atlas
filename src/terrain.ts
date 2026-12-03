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
    name: { zh: "启程", en: "Departure" },
    subtitle: {
      zh: "序章 · 钟楼与长风",
      en: "PROLOGUE · UNDER THE CLOCKTOWER",
    },
    english: "WHERE CURIOSITY BEGAN",
    caption: {
      zh: "钟声落定，向更辽阔的街巷出发。",
      en: "When the bell fades, the wider road opens.",
    },
  },
  {
    id: "flight",
    number: "02",
    x: 23,
    z: -21,
    name: { zh: "逐风", en: "Ascent" },
    subtitle: {
      zh: "外场 · 航测与遥测",
      en: "FIELDWORK · FLIGHT & TELEMETRY",
    },
    english: "ABOVE THE HORIZON",
    caption: {
      zh: "把视线交给高空，让构想稳稳落地。",
      en: "Lift the vantage high; bring precision back to earth.",
    },
  },
  {
    id: "workday",
    number: "03",
    x: -27,
    z: -17,
    name: { zh: "朝夕", en: "Cadence" },
    subtitle: {
      zh: "案头 · 推演与共创",
      en: "ATELIER · THOUGHT & COLLABORATION",
    },
    english: "THE QUIET ARCHITECTURE",
    caption: {
      zh: "灯下推敲与桌畔碰撞，终会沉淀为笃定。",
      en: "Quiet rigor and shared debate settle into clarity.",
    },
  },
  {
    id: "studio",
    number: "04",
    x: 24,
    z: 25,
    name: { zh: "入镜", en: "In Frame" },
    subtitle: {
      zh: "片场 · 光影与剪辑",
      en: "STUDIO · LENS & MONTAGE",
    },
    english: "STORIES IN MOTION",
    caption: {
      zh: "取景框收拢光影，时间线缝合余温。",
      en: "The viewfinder gathers light; the timeline weaves the story.",
    },
  },
] as const;
