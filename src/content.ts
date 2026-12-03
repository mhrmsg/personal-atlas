export type Locale = "zh" | "en";
export type Localized = Record<Locale, string>;

// Public identity only: no education, employers, dates or contact details.
export const profile = {
  name: { zh: "MHR", en: "MHR" },
  homeTitle: { zh: "MHR", en: "MHR" },
  tagline: "A Life’s Journey",
};

// Only experiences mentioned by the owner are represented. Add real details here later.
export const journey = [
  {
    title: {
      zh: "把书合上，\n把世界打开。",
      en: "Close a book.\nOpen a world.",
    },
    intro: {
      zh: "也曾背着书包，走过教室和操场。把书合上以后，对世界的好奇还在继续。",
      en: "Classrooms, books, and paths walked many times. The school days ended; the curiosity stayed.",
    },
    memory: {
      zh: "钟楼前，学士帽被轻轻抛起。一本书、一张长椅、一段走过的路，留在这座小小的学院里。",
      en: "A cap rises in front of the clock tower. A book, a bench, and a familiar path stay behind in this little campus.",
    },
    objects: {
      zh: ["学士帽与毕业卷轴", "钟楼下的合影", "长椅旁的书与单车"],
      en: [
        "Mortarboards & diplomas",
        "A moment by the clock tower",
        "Books, a bench & a bicycle",
      ],
    },
    action: { zh: "抛起学士帽", en: "TOSS THE CAPS" },
    activity: { zh: "毕业了，向下一站出发。", en: "A new chapter is waiting." },
    footnote: { zh: "01 / 关于开始", en: "01 / ON BEGINNING" },
  },
  {
    title: {
      zh: "换一个高度，\n看见另一种可能。",
      en: "A new height.\nA new perspective.",
    },
    intro: {
      zh: "后来，开始参与技术相关的工作。在屏幕与现实之间，把想法一点点变成可以使用的东西。",
      en: "Then came work in technology: turning ideas into things people could use, somewhere between a screen and the wider world.",
    },
    memory: {
      zh: "小人握着遥控器，四旋翼悬停在起降区上方。设备箱、监看电脑和风向袋，记录工作的现场感。",
      en: "A pilot holds the controller as a quadcopter hovers over the landing pad. A field laptop, a flight case, and a windsock complete the scene.",
    },
    objects: {
      zh: ["四旋翼与云台镜头", "遥控器与现场监看", "起降区、器材箱与风向袋"],
      en: [
        "Quadcopter & gimbal camera",
        "Controller & field monitor",
        "Landing pad, case & windsock",
      ],
    },
    action: { zh: "让无人机起飞", en: "TAKE FLIGHT" },
    activity: {
      zh: "从地面出发，向更远处看。",
      en: "A little higher. A little further.",
    },
    footnote: { zh: "02 / 关于探索", en: "02 / ON EXPLORING" },
  },
  {
    title: {
      zh: "普通的日子，\n也有自己的分量。",
      en: "Ordinary days.\nMeaningful moments.",
    },
    intro: {
      zh: "一起开会、讨论，也独自对着电脑想办法。许多普通的日子，就这样在协作与专注中慢慢积累。",
      en: "Conversations around a table, quiet time at a desk, and problems worked through together. Ordinary days gradually became experience.",
    },
    memory: {
      zh: "有人在白板前讲解，有人在键盘上敲下想法。桌边的杯子、摊开的本子和慢慢走动的时针，让日常有了温度。",
      en: "Someone presents at the board while others work at their laptops. Coffee cups, notebooks, and a moving clock add a little life to the room.",
    },
    objects: {
      zh: ["会议桌与四位同事", "白板前的讲解", "笔记本、咖啡和书架"],
      en: [
        "A meeting table & four colleagues",
        "A moment at the whiteboard",
        "Notebooks, coffee & shelves",
      ],
    },
    action: { zh: "开始这场讨论", en: "START THE DISCUSSION" },
    activity: {
      zh: "一个人的想法，在交流中继续生长。",
      en: "An idea grows through conversation.",
    },
    footnote: { zh: "03 / 关于协作", en: "03 / ON WORKING TOGETHER" },
  },
  {
    title: {
      zh: "生活入镜，\n故事由我剪辑。",
      en: "Life on camera.\nA story in every cut.",
    },
    intro: {
      zh: "我也做过短视频。从一个想法开始，在镜头前试着表达，再把零散的素材剪成一段完整的故事。",
      en: "I have made short videos, too. Starting with an idea, finding a way to express it on camera, and shaping the footage into a story.",
    },
    memory: {
      zh: "这是一间小小的创作现场：出镜的小人、竖屏手机、环形灯和打板器。另一边，剪辑师正在时间线上，寻找下一次切点。",
      en: "A miniature set: a person on camera, a portrait phone, a ring light, and a clapperboard. Across the room, an editor finds the next cut on the timeline.",
    },
    objects: {
      zh: [
        "出镜、拍摄与剪辑的小人",
        "竖屏手机、环形灯与柔光灯",
        "分镜板与会移动的剪辑时间线",
      ],
      en: [
        "Performer, camera operator & editor",
        "Portrait phone, ring light & softbox",
        "Storyboards & a moving edit timeline",
      ],
    },
    action: { zh: "开拍这一镜", en: "ROLL THE CAMERA" },
    activity: {
      zh: "三、二、一，记录此刻。",
      en: "Three, two, one. Capture this moment.",
    },
    footnote: { zh: "04 / 关于表达", en: "04 / ON MAKING STORIES" },
  },
] as const;
