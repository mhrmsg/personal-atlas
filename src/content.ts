export type Locale = "zh" | "en";
export type Localized = Record<Locale, string>;

// Public identity only: no education, employers, dates or contact details.
export const profile = {
  name: { zh: "MHR", en: "MHR" },
  homeTitle: { zh: "MHR", en: "MHR" },
  tagline: "A Life’s Journey",
};

// Curated narrative chapters: tactile, literary copy free of personal identifiers.
export const journey = [
  {
    title: {
      zh: "合上书页，\n推开旷野。",
      en: "Close the page.\nStep into the open.",
    },
    intro: {
      zh: "在林荫道与阅览室之间度过的岁月，终会在某个晴朗午后收束成行囊。课本里的定理渐渐退居幕后，留下来的是追问世界的方法。",
      en: "Years spent between quiet reading rooms and tree-lined walks eventually gather into one bright afternoon. Textbooks fade into memory; the habit of questioning stays.",
    },
    memory: {
      zh: "钟楼投下斜长的日影，高抛的学士帽在半空定格。石阶旁斜靠着单车，长椅上的旧书还留着折角——告别无需喧哗，转身便是山海。",
      en: "Long shadows fall from the clocktower as mortarboards rise into clear air. A bicycle rests by the steps, a dog-eared book waits on the bench—a quiet farewell before the horizon widens.",
    },
    objects: {
      zh: [
        "钟楼拱廊、庭院水池与石阶日影",
        "高抛定格的学士礼帽与毕业卷轴",
        "长椅旧书、暖黄街灯与单车",
      ],
      en: [
        "Clocktower arcade, courtyard basin & sunlit steps",
        "Mortarboards tossed skyward & diplomas",
        "Dog-eared book, warm streetlamps & bicycle",
      ],
    },
    action: { zh: "扬起学士帽", en: "TOSS THE CAPS" },
    activity: {
      zh: "帽穗掠过晴空，下一程已然铺展。",
      en: "Tassels catch the wind; the next road unfolds.",
    },
    footnote: { zh: "01 / 序章 · 启程", en: "01 / ON DEPARTURE" },
  },
  {
    title: {
      zh: "借一阵长风，\n丈量未知的尺度。",
      en: "Borrow the wind.\nMeasure a wider sky.",
    },
    intro: {
      zh: "投身工程与技术现场后，思考不再只停留于屏幕。每一组参数都要经受真实风速与地形的检验，在反复校准中，将抽象逻辑化作可靠的航迹。",
      en: "Stepping into engineering fieldwork meant testing every line of logic against real wind and terrain—turning abstract parameters into steady, dependable flight.",
    },
    memory: {
      zh: "起降坪上旋翼轻鸣，四旋翼在测绘光束中稳稳悬停。外场终端跳动着遥测波形，风向袋顺着气流舒展，记录着代码与天空交汇的一瞬。",
      en: "Rotors hum above the pad as the quadcopter holds steady over its survey beam. Telemetry ripples across the field monitor while the windsock leans into the breeze.",
    },
    objects: {
      zh: [
        "四旋翼飞行器与地面测绘扫描光束",
        "外场遥测终端、信标灯与器材箱",
        "H 字起降坪、测风仪与风向袋",
      ],
      en: [
        "Quadcopter & ground survey scan beam",
        "Field telemetry terminal, beacons & flight case",
        "Helipad markings, anemometer & windsock",
      ],
    },
    action: { zh: "升空巡航", en: "LAUNCH SURVEY" },
    activity: {
      zh: "旋翼破风升起，测绘光束掠过街巷经纬。",
      en: "Rising into the slipstream to scan the streets below.",
    },
    footnote: { zh: "02 / 实境 · 逐风", en: "02 / ON ALTITUDE" },
  },
  {
    title: {
      zh: "于寻常朝夕，\n搭起秩序与默契。",
      en: "In daily cadence,\nwe shape what endures.",
    },
    intro: {
      zh: "真正扎实的作品，往往诞生于无数个看似寻常的工作日：独自面对复杂系统时的拆解推演，以及长桌两侧碰撞出的更优解。",
      en: "Lasting work rarely arrives in a flash; it is built across ordinary days—unraveling complex systems alone at a desk, then sharpening ideas around a shared table.",
    },
    memory: {
      zh: "白板前的架构图渐次清晰，立体线框模型在长桌中央缓缓旋转。键盘声错落，马克杯升起微热白雾，墙上的指针不疾不徐地丈量着专注。",
      en: "Diagrams take form on the board while a wireframe model turns softly above the table. Keys click, steam curls from warm mugs, and the wall clock keeps unhurried time.",
    },
    objects: {
      zh: [
        "白板图表与桌面悬浮的立体结构",
        "长桌讨论、便携电脑与热饮微雾",
        "原木书架、暖光台灯与步进挂钟",
      ],
      en: [
        "Whiteboard charts & floating wireframe polyhedron",
        "Shared table, laptops & rising coffee steam",
        "Open bookshelves, warm desk lamps & wall clock",
      ],
    },
    action: { zh: "展开推演", en: "UNFOLD THE MODEL" },
    activity: {
      zh: "散落的构想彼此咬合，化作清晰的脉络。",
      en: "Scattered thoughts align into clean architecture.",
    },
    footnote: { zh: "03 / 案头 · 朝夕", en: "03 / ON CADENCE" },
  },
  {
    title: {
      zh: "取一格光影，\n剪辑生活的热望。",
      en: "Frame the light.\nCut a living story.",
    },
    intro: {
      zh: "工程之外，也曾把表达交给竖屏镜头。从构思分镜、布光收音，到深夜在轨道上反复校准呼吸与切点——理性与叙事在此殊途同归。",
      en: "Beyond engineering, expression found another medium through the vertical lens—sketching storyboards, shaping light, and pacing every cut on the midnight timeline.",
    },
    memory: {
      zh: "柔光箱与环形灯照亮一隅布景，场记板清脆合拢。摄影滑轨平稳推进，不远处的剪辑屏上，波形与画面正沿着游标汇成完整的故事。",
      en: "Softboxes and a ring light warm the backdrop as the clapperboard snaps shut. Nearby, audio peaks and color-graded clips lock together beneath the moving playhead.",
    },
    objects: {
      zh: [
        "竖屏摄影云台、轨道与双灯布光",
        "清脆合拢的场记板与分镜手稿板",
        "多轨非线性剪辑台与监听设备",
      ],
      en: [
        "Vertical camera rig, dolly rail & studio lights",
        "Clapperboard & pinned storyboard cards",
        "Multi-track editing desk & studio monitors",
      ],
    },
    action: { zh: "打板开拍", en: "SNAP THE SLATE" },
    activity: {
      zh: "场记板落声，光影与节奏定格成章。",
      en: "Slate down—light and rhythm lock into frame.",
    },
    footnote: { zh: "04 / 片场 · 入镜", en: "04 / ON MONTAGE" },
  },
] as const;
