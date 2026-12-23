export type Locale = "zh" | "en";
export type Localized = Record<Locale, string>;

// Public identity only: no education, employers, dates or contact details.
export const profile = {
  name: { zh: "MHR", en: "MHR" },
  homeTitle: { zh: "MHR", en: "MHR" },
  tagline: "A Life’s Journey",
};

// Curated narrative chapters: natural, grounded copy free of personal identifiers or dates.
export const journey = [
  {
    title: {
      zh: "收拾书包，\n走出校门。",
      en: "Pack the bag.\nWalk out the gate.",
    },
    intro: {
      zh: "在图书馆和教学楼之间待了几年，临走那天下午反而很安静。课本上的公式慢慢记不清了，留下来的是查资料、拆问题和自己动手的习惯。",
      en: "After years between the library and lecture halls, the last afternoon felt surprisingly quiet. Formulas fade, but the habit of digging into problems stays.",
    },
    memory: {
      zh: "钟楼的影子拉得很长，抛起来的学士帽停在半空。台阶边靠着常骑的单车，长椅上放着翻旧的书，拍完照就该去下一站了。",
      en: "Long shadows stretch from the clocktower while mortarboards hang mid-air. My old bike leans by the steps beside a worn paperback—one last photo before moving on.",
    },
    objects: {
      zh: [
        "钟楼拱廊、庭院水池与台阶树影",
        "抛在半空的学士帽与毕业卷轴",
        "长椅上的旧书、街灯与单车",
      ],
      en: [
        "Clocktower arcade, courtyard pool & step shadows",
        "Tossed mortarboards & rolled diplomas",
        "Worn paperback, streetlamps & bicycle",
      ],
    },
    action: { zh: "抛起学士帽", en: "TOSS THE CAPS" },
    replay: { zh: "再抛一次", en: "TOSS AGAIN" },
    activity: {
      zh: "学士帽抛向半空，校园这一站告一段落。",
      en: "Caps in the air—time for the next stop.",
    },
    footnote: { zh: "01 / 校园 · 启程", en: "01 / DEPARTURE" },
  },
  {
    title: {
      zh: "带上设备，\n去户外试飞。",
      en: "Pack the gear.\nTest it in the wind.",
    },
    intro: {
      zh: "真正去现场跑测试才发现，桌上调通的参数到了风里完全是两回事。改代码、调飞控、盯着波形一遍遍重飞，慢慢才把航线跑稳。",
      en: "Field testing teaches quickly that numbers working on a desk behave differently in real wind—rewriting code, tuning flight loops, and flying the route again until it holds.",
    },
    memory: {
      zh: "起降坪上桨叶一直在响，四旋翼顶着侧风悬在半空。地面的便携屏跳着回传数据，旁边的风向袋被吹得笔直。",
      en: "Rotors hum over the pad as the quadcopter holds against a crosswind. Live telemetry scrolls across the field screen while the windsock pulls straight.",
    },
    objects: {
      zh: [
        "悬停的四旋翼与地面扫描光束",
        "外场便携终端、信标灯与设备箱",
        "H 字起降坪、风速计与风向袋",
      ],
      en: [
        "Hovering quadcopter & ground scan beam",
        "Field laptop, beacons & equipment case",
        "Helipad markings, anemometer & windsock",
      ],
    },
    action: { zh: "起飞测试", en: "START FLIGHT" },
    replay: { zh: "再飞一圈", en: "FLY AGAIN" },
    activity: {
      zh: "无人机迎风升空，开始沿着街区跑航线。",
      en: "Lifting off into the breeze to run the survey pass.",
    },
    footnote: { zh: "02 / 外场 · 试飞", en: "02 / FIELDWORK" },
  },
  {
    title: {
      zh: "守着长桌，\n把事做扎实。",
      en: "At the long table,\nbuilding things right.",
    },
    intro: {
      zh: "大多数能留下来的东西，都是平时一天天磨出来的：自己对着棘手故障一行行排查，或者几个人围在白板前把方案推翻重来。",
      en: "Most things worth keeping come from ordinary workdays—tracing stubborn bugs line by line alone, or reworking a design together around the whiteboard.",
    },
    memory: {
      zh: "白板上画满了框图和数据，长桌两边全是敲键盘的声音。手边放着记了一半的本子和凉掉的咖啡，台灯一直亮到傍晚。",
      en: "Diagrams fill the whiteboard while keyboards clatter along the table. Half-filled notebooks, cooled coffee, and warm desk lamps carry the room toward evening.",
    },
    objects: {
      zh: [
        "白板手绘框图与动态柱状图",
        "长桌边的笔记本电脑与咖啡杯",
        "木书架、暖黄台灯与墙上挂钟",
      ],
      en: [
        "Whiteboard diagrams & live bar charts",
        "Shared table, laptops & coffee mugs",
        "Wooden bookshelves, warm desk lamps & wall clock",
      ],
    },
    action: { zh: "推演白板", en: "RUN THE BOARD" },
    replay: { zh: "再推演一遍", en: "RUN AGAIN" },
    activity: {
      zh: "白板上的图表刷新了一轮，思路终于顺了。",
      en: "Charts update on the board as the pieces click together.",
    },
    footnote: { zh: "03 / 案头 · 日常", en: "03 / WORKDAY" },
  },
  {
    title: {
      zh: "架好灯光，\n拍几段短片。",
      en: "Set the lights.\nCut a short reel.",
    },
    intro: {
      zh: "写代码之余也喜欢折腾相机和剪辑。从写脚本、布光收音，到半夜对着时间线卡准每一处换气和切点，导出成片那一刻总是最开心。",
      en: "Outside of code, I spend nights with cameras and timelines—setting up lights, recording clean audio, and trimming every cut until the rhythm feels right.",
    },
    memory: {
      zh: "柔光箱把背景照得暖洋洋的，场记板啪地合上。滑轨慢慢往前推，旁边屏幕上音轨波形和画面正好卡在同一拍上。",
      en: "Softboxes warm the backdrop as the clapperboard snaps shut. The slider glides forward while audio peaks and clips line up under the playhead.",
    },
    objects: {
      zh: [
        "竖屏相机云台、滑轨与柔光灯",
        "合拢的场记板与分镜卡片",
        "双屏剪辑桌与监听音箱",
      ],
      en: [
        "Vertical camera rig, slider & softboxes",
        "Clapperboard & pinned storyboard cards",
        "Dual-screen editing desk & studio monitors",
      ],
    },
    action: { zh: "打板开拍", en: "SNAP THE SLATE" },
    replay: { zh: "再拍一条", en: "ROLL AGAIN" },
    activity: {
      zh: "场记板落下，摄影滑轨开始往前推。",
      en: "Slate down—the camera dolly begins its roll.",
    },
    footnote: { zh: "04 / 片场 · 拍片", en: "04 / STUDIO" },
  },
] as const;
