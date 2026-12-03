import type { Locale } from "./content";

export interface CloudPalaceVista {
  id: string;
  seal: Record<Locale, string>;
  title: Record<Locale, string>;
  poem: Record<Locale, string>;
  image: string;
  depth: string;
  focusX: number;
}

export const cloudPalaceVistas: ReadonlyArray<CloudPalaceVista> = [
  {
    id: "jade-pillars",
    seal: { zh: "太虚云宫 · 壹", en: "CLOUD PALACE · I" },
    title: { zh: "玉柱临渊", en: "Pillars Above the Cloud Sea" },
    poem: {
      zh: "通天白玉立云渊，一袭长风望琼楼。",
      en: "Carved white-jade columns tower into light; a lone traveler walks beside the endless cloud sea.",
    },
    image: "./assets/cloud-palace/vista-1.webp",
    depth: "./assets/cloud-palace/vista-1-depth.webp",
    focusX: 0.46,
  },
  {
    id: "snow-eaves",
    seal: { zh: "太虚云宫 · 贰", en: "CLOUD PALACE · II" },
    title: { zh: "苍檐听雪", en: "Beneath the Sweeping Eaves" },
    poem: {
      zh: "千仞玄檐横绝壁，孤身立雪对苍茫。",
      en: "A colossal eave sweeps like a mountain ridge through wind-whipped snow; one figure stands in silence.",
    },
    image: "./assets/cloud-palace/vista-2.webp",
    depth: "./assets/cloud-palace/vista-2-depth.webp",
    focusX: 0.54,
  },
  {
    id: "celestial-gate",
    seal: { zh: "太虚云宫 · 叁", en: "CLOUD PALACE · III" },
    title: { zh: "天门瞻龙", en: "Beyond the Celestial Ring" },
    poem: {
      zh: "松崖凭栏观太虚，金环破雾见潜龙。",
      en: "From the white-jade terrace, golden heavens part as a silver dragon stirs the sea of clouds.",
    },
    image: "./assets/cloud-palace/vista-3.webp",
    depth: "./assets/cloud-palace/vista-3-depth.webp",
    focusX: 0.5,
  },
];
