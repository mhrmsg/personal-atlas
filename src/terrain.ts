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
    name: { zh: "启程", en: "Beginnings" },
    subtitle: { zh: "学院 · 毕业时分", en: "CAMPUS · GRADUATION" },
    english: "THE FIRST CHAPTER",
    caption: {
      zh: "把书合上，把世界打开。",
      en: "Close a book. Open a world.",
    },
  },
  {
    id: "flight",
    number: "02",
    x: 23,
    z: -21,
    name: { zh: "逐风", en: "Taking flight" },
    subtitle: { zh: "工作 · 无人机现场", en: "WORK · A NEW PERSPECTIVE" },
    english: "A WIDER HORIZON",
    caption: {
      zh: "换一个高度，看见更多可能。",
      en: "A little higher. A little further.",
    },
  },
  {
    id: "workday",
    number: "03",
    x: -27,
    z: -17,
    name: { zh: "日常", en: "Everyday" },
    subtitle: { zh: "协作 · 会议与办公", en: "TOGETHER · THE WORKING DAYS" },
    english: "THINGS WE BUILD TOGETHER",
    caption: {
      zh: "那些普通的日子，也在塑造我。",
      en: "Ordinary days leave their mark, too.",
    },
  },
  {
    id: "studio",
    number: "04",
    x: 24,
    z: 25,
    name: { zh: "入镜", en: "On camera" },
    subtitle: {
      zh: "创作 · 我的短视频时光",
      en: "CREATING · SHORT VIDEO STORIES",
    },
    english: "LIFE, FRAME BY FRAME",
    caption: {
      zh: "从镜头前，到时间线里的每一帧。",
      en: "In front of the lens. Behind every cut.",
    },
  },
] as const;
