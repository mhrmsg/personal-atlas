import type { Locale } from "./content";

export const celestialLocations = [
  {
    id: "pine",
    number: "01",
    x: -26,
    y: 2.2,
    z: 24,
    name: { zh: "问松", en: "Cliff Pine" },
    subtitle: {
      zh: "山海卷 · 听涛石亭",
      en: "SANCTUARY · CLIFFSIDE PAVILION",
    },
    english: "ABOVE THE SEA OF CLOUDS",
    caption: {
      zh: "奇松探入云海，独坐石亭听万壑风声。",
      en: "Ancient pines lean over the cloud sea; wind speaks through the valley.",
    },
  },
  {
    id: "bridge",
    number: "02",
    x: 0,
    y: 3.4,
    z: 14,
    name: { zh: "渡云", en: "Jade Bridge" },
    subtitle: {
      zh: "山海卷 · 白玉双阙",
      en: "PASSAGE · WHITE JADE ARCHWAY",
    },
    english: "A SOLITARY STEP IN VASTNESS",
    caption: {
      zh: "双阙立于云渊，一袭素衣踏过白玉长虹。",
      en: "Twin gate towers rise from mist as a lone figure crosses the jade arch.",
    },
  },
  {
    id: "cascade",
    number: "03",
    x: 29,
    y: 4.5,
    z: 6,
    name: { zh: "听瀑", en: "Cloud Cascade" },
    subtitle: {
      zh: "山海卷 · 悬山清音",
      en: "FLOATING PEAK · SILVER WATERFALL",
    },
    english: "WHERE RIVERS FALL INTO SKY",
    caption: {
      zh: "浮峰悬于天际，千尺银瀑直落无尽流云。",
      en: "A floating crag hangs in clear air, pouring silver waters into the clouds.",
    },
  },
  {
    id: "palace",
    number: "04",
    x: 0,
    y: 8.6,
    z: -24,
    name: { zh: "栖光", en: "Celestial Hall" },
    subtitle: {
      zh: "山海卷 · 云顶天阙",
      en: "SUMMIT · HALL OF RESTING LIGHT",
    },
    english: "STILLNESS AT THE EDGE OF HEAVEN",
    caption: {
      zh: "重檐沐天光而立，白鹤掠过万顷晴空。",
      en: "Sweeping eaves catch the clear light of heaven while cranes circle in silence.",
    },
  },
] as const;

export const celestialJourney: ReadonlyArray<{
  title: Record<Locale, string>;
  intro: Record<Locale, string>;
  memory: Record<Locale, string>;
  objects: Record<Locale, string[]>;
  action: Record<Locale, string>;
  activity: Record<Locale, string>;
  footnote: Record<Locale, string>;
}> = [
  {
    title: {
      zh: "行至水穷处，\n坐看云起时。",
      en: "Walk to where waters end.\nSit as the clouds arise.",
    },
    intro: {
      zh: "驶离繁忙规整的现代街巷，推开取景框的另一侧，是一片留给内心的山海旷野。没有日程与喧嚣，只有山风拂过苍松的呼吸。",
      en: "Beyond the structured avenues of the city lies an open sanctuary of mountain and mist—a quiet expanse kept free of schedules and noise.",
    },
    memory: {
      zh: "孤峰自万顷云涛中探出，苍劲古松斜伸向无底云渊。六角石亭下石桌微凉，白鹤收拢长羽立于崖畔，天地辽阔而心绪澄明。",
      en: "A solitary crag rises out of rolling mist while an ancient pine reaches over the abyss. Beneath the stone pavilion, a crane rests by the cliff edge in tranquil clarity.",
    },
    objects: {
      zh: [
        "探云迎客奇松与青黛山岩",
        "飞檐六角观云亭与石枰",
        "崖畔栖鹤与石灯暖火",
      ],
      en: [
        "Cliff-leaning ancient pines & celadon rock",
        "Hexagonal cloud-viewing pavilion & stone table",
        "Cliffside white crane & warm stone lantern",
      ],
    },
    action: { zh: "惊起崖畔白鹤", en: "BECKON THE CRANE" },
    activity: {
      zh: "白鹤振翅掠过松梢，没入茫茫云海。",
      en: "Wings unfurl above the pine boughs, gliding out over the mist.",
    },
    footnote: { zh: "01 / 山海 · 问松", en: "01 / ON STILLNESS" },
  },
  {
    title: {
      zh: "寄蜉蝣于天地，\n踏白玉而渡云。",
      en: "A brief spark in vastness,\ncrossing the white-jade arch.",
    },
    intro: {
      zh: "东方仙境最动人的意象，从来不是繁复堆砌，而是宏大尺度下的克制与留白——人在天地之间极小，却因此生出澄澈的定力。",
      en: "The quiet power of eastern celestial art lies in scale and restraint—a tiny traveler framed against boundless sky, serene rather than overwhelmed.",
    },
    memory: {
      zh: "汉白玉双阙静立于翻涌的云海之上，长虹般的石拱桥连接彼岸。驻足桥心回望，流云从桥洞间缓缓穿行，衣袂随清风微扬。",
      en: "Twin white-jade gate towers stand silent above the surging mist as an arched bridge spans the chasm. Clouds drift beneath the arch while wind stirs a traveler’s sleeves.",
    },
    objects: {
      zh: [
        "汉白玉重檐双阙（南天石阙）",
        "跨渊长虹石拱桥与雕栏望柱",
        "驻足望远的素衣行者与长明宫灯",
      ],
      en: [
        "Twin white-jade Que gate towers",
        "Arched cloud bridge & carved balustrades",
        "Solitary robed figure & glowing bridge lanterns",
      ],
    },
    action: { zh: "点亮长桥宫灯", en: "LIGHT THE BRIDGE" },
    activity: {
      zh: "白玉栏畔灯火微明，映照桥下流云。",
      en: "Warm lantern light ripples across white jade and drifting mist.",
    },
    footnote: { zh: "02 / 山海 · 渡云", en: "02 / ON VASTNESS" },
  },
  {
    title: {
      zh: "悬山浮碧落，\n清音入太虚。",
      en: "Peaks afloat in azure air,\nsilver waters falling into mist.",
    },
    intro: {
      zh: "以青绿山水之骨，构筑凌空悬停的奇峰水榭。刚硬的山石棱角与柔顺的无尽云水在此相逢，动与静互为注脚。",
      en: "Sculpted in the spirit of blue-and-green landscape scrolls, floating crags meet endlessly flowing water and cloud—stone and vapor in quiet balance.",
    },
    memory: {
      zh: "数座青黛浮峰悬于半空，临渊水榭飞廊依山势蜿蜒。一道银白飞瀑自峰顶倾泻而下，未及触底便化作漫天水雾，融进云海深处。",
      en: "Celadon peaks hover mid-air where a waterside gallery clings to the cliff. A silver waterfall plunges from the crest, dissolving into billowing cloud before touching earth.",
    },
    objects: {
      zh: [
        "凌空青绿主峰与伴生浮石",
        "千尺垂云银瀑与临渊水榭",
        "山腰栈道与崖畔奇松",
      ],
      en: [
        "Floating celadon crags & satellite stones",
        "Plunging silver cascade & cliffside gallery",
        "Mountain terrace & ancient pines",
      ],
    },
    action: { zh: "激起飞瀑云澜", en: "SURGE THE CASCADE" },
    activity: {
      zh: "飞瀑奔涌而下，浮石随山气轻移。",
      en: "Waters surge down the cliff face as floating stones gently breathe.",
    },
    footnote: { zh: "03 / 山海 · 听瀑", en: "03 / ON FLOW" },
  },
  {
    title: {
      zh: "云顶筑琼阙，\n心安即是归处。",
      en: "A hall of resting light,\nwherever the heart finds peace.",
    },
    intro: {
      zh: "登过长阶，穿过流云，最高处是一座静谧通透的白玉宫阙。它不代表终点，而是留给想象力、未来创作与自由栖居的精神原乡。",
      en: "At the summit of the white-jade steps stands a luminous, unhurried hall—not an ending, but an open horizon reserved for imagination and future creation.",
    },
    memory: {
      zh: "三层汉白玉须弥座层层抬升，重檐庑殿飞角向天际轻扬。破云而出的暖金天光洒在广场石阶，仙鹤绕殿徐行，万里河山尽收眼底。",
      en: "Three tiers of white-jade Sumeru terraces lift sweeping double eaves into clear sky. Warm celestial light bathes the grand steps while cranes circle in wide, unhurried arcs.",
    },
    objects: {
      zh: [
        "三层汉白玉须弥台与御道长阶",
        "重檐飞角主殿与鎏金正脊",
        "两侧配殿回廊与盘旋瑞鹤",
      ],
      en: [
        "Three-tiered white-jade Sumeru terrace & grand stairs",
        "Double-eave main hall with upturned corners",
        "Flanking cloisters & circling white cranes",
      ],
    },
    action: { zh: "开启云顶天门", en: "OPEN THE CELESTIAL GATE" },
    activity: {
      zh: "殿门微启，一缕暖金天光自阙内流淌而出。",
      en: "The palace doors part softly, spilling warm golden light across the jade terrace.",
    },
    footnote: { zh: "04 / 山海 · 栖光", en: "04 / ON HORIZONS" },
  },
];
