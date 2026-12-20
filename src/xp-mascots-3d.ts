import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { MillenniumScreenProjection } from "./wilderness";

/**
 * 3D Pop-Out AI Anime Bishoujo Figures ("千禧 XP 破屏二次元美少女手办")
 * ---------------------------------------------------------------------
 * Loads genuine CC0 1.0 VRoid Studio 3D Anime Bishoujo models compiled in Blender
 * (`/assets/wilderness/xp_anime_girls.glb`), featuring unlit anime cel textures,
 * full humanoid `SkinnedMesh` rigs (`J_Bip_*`), and real facial blendshapes
 * (`Blink`, `Joy`, `Fun`, `MouthOpen`):
 *  1. `fatfish` ("DeepSeek娘 · 蓝色大肥鱼女仆") — Cerulean-blue hair + white maid headband,
 *     royal-navy & white lace pinafore maid apron dress, swaying blue whale tail, and
 *     holding a steaming porcelain bowl of white rice!
 *  2. `claude`  ("Claude娘 · 橘金傲娇大小姐") — Silky orange-gold hair, terracotta-crimson
 *     & ivory high-collar princess dress, white lace thigh-high stockings, crimson tome.
 *  3. `gpt`     ("GPT娘 · 银发白龙大前辈") — Waist-length silver-white hair, pearlescent
 *     dragon horns, lavender eyes, mint-emerald sweater vest, dragon wings & tail.
 *  4. `gemini`  ("Gemini娘 · 双子星双马尾少女") — Dual-tone sapphire/violet high twin-tails,
 *     golden star hair-clips, and celestial sapphire-cyan stargazer outfit.
 */

export type MascotId = "fatfish" | "claude" | "gpt" | "gemini";

export interface XpWindowLedge {
  id: string;
  uLeft: number;
  uRight: number;
  vTop: number;
  focused: boolean;
}

export interface XpMascotModifiers {
  fatfishScale: number;
  gravityScale: number;
  raveMode: boolean;
}

export interface MascotSpeechEvent {
  id: MascotId;
  nameZh: string;
  nameEn: string;
  accent: string;
  textZh: string;
  textEn: string;
  screenX: number;
  screenY: number;
}

export interface MascotStageCallbacks {
  onSpeech: (ev: MascotSpeechEvent) => void;
  onPokeSfx: (id: MascotId, kind: "poke" | "summon" | "land") => void;
}

interface VroidBoneRefs {
  hips?: THREE.Object3D;
  spine?: THREE.Object3D;
  chest?: THREE.Object3D;
  head?: THREE.Object3D;
  lUpperArm?: THREE.Object3D;
  rUpperArm?: THREE.Object3D;
  lLowerArm?: THREE.Object3D;
  rLowerArm?: THREE.Object3D;
  lHand?: THREE.Object3D;
  rHand?: THREE.Object3D;
  lUpperLeg?: THREE.Object3D;
  rUpperLeg?: THREE.Object3D;
  lLowerLeg?: THREE.Object3D;
  rLowerLeg?: THREE.Object3D;
  whaleTail?: THREE.Object3D;
  dragonTail?: THREE.Object3D;
  dragonWings?: THREE.Object3D;
  twinL?: THREE.Object3D;
  twinR?: THREE.Object3D;
}

interface FaceMorphRefs {
  mesh: THREE.Mesh;
  blinkIdx: number;
  joyIdx: number;
  funIdx: number;
  mouthIdx: number;
}

interface MascotActor {
  id: MascotId;
  glbNodeName: string;
  nameZh: string;
  nameEn: string;
  accent: string;
  quotesZh: string[];
  quotesEn: string[];

  root: THREE.Group;
  modelGroup: THREE.Group;
  vrmRoot: THREE.Object3D | null;
  shadowDisc: THREE.Mesh;
  bones: VroidBoneRefs;
  faceMorphs: FaceMorphRefs[];

  u: number;
  v: number;
  vu: number;
  vv: number;
  grounded: boolean;
  onWindowId: string | null;

  state: "hidden" | "popping" | "idle" | "walk" | "sit" | "dance" | "drag";
  stateTimer: number;
  walkDir: 1 | -1;
  facingYaw: number;
  targetYaw: number;
  scalePop: number;
  reactTimer: number;
  talkTimer: number;
  blinkTimer: number;
  blinkDuration: number;
  phase: number;
}

interface BubbleParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class XpMascotStage3D {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 10, 4000);
  private actors: MascotActor[] = [];
  private bubbles: BubbleParticle[] = [];
  private bubbleGeo = new THREE.SphereGeometry(1, 14, 12);
  private bubbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xaee6ff,
    roughness: 0.06,
    metalness: 0.05,
    transmission: 0.72,
    transparent: true,
    opacity: 0.78,
  });

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private draggingActor: MascotActor | null = null;
  private dragStartClient = { x: 0, y: 0 };
  private dragMoved = 0;
  private lastDragPos = { u: 0, v: 0, t: 0 };

  private width = 1280;
  private height = 720;
  private lastScreenRect = { left: 200, top: 80, width: 880, height: 660 };
  private lastLedges: XpWindowLedge[] = [];
  private beatLevel = 0;
  private visible = false;
  private booted = false;
  private glbLoaded = false;
  private cb: MascotStageCallbacks;

  private modifiers: XpMascotModifiers = {
    fatfishScale: 1.0,
    gravityScale: 1.0,
    raveMode: false,
  };

  private disposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
  } = { geos: [this.bubbleGeo], mats: [this.bubbleMat] };

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: MascotStageCallbacks,
  ) {
    this.canvas = canvas;
    this.cb = callbacks;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } catch (e) {
      console.warn("3D Mascot overlay WebGL unavailable", e);
    }

    this._setupLighting();
    this._setupActorSlots();
    this._loadVroidAnimeGirlsGlb();
    this._bindGlobalPointer();
    this.resize(window.innerWidth, window.innerHeight);
  }

  setBeatLevel(level: number): void {
    this.beatLevel = level;
  }

  syncLayout(
    proj: MillenniumScreenProjection,
    ledges: XpWindowLedge[],
  ): void {
    this.lastScreenRect = {
      left: proj.left,
      top: proj.top,
      width: proj.width,
      height: proj.height,
    };
    this.lastLedges = ledges;
  }

  setVisible(vis: boolean): void {
    this.visible = vis;
    this.canvas.style.display = vis ? "block" : "none";
    if (!vis && this.draggingActor) {
      this.draggingActor = null;
      document.body.style.cursor = "";
    }
  }

  getModifiers(): XpMascotModifiers {
    return { ...this.modifiers };
  }

  setModifiers(patch: Partial<XpMascotModifiers>): void {
    Object.assign(this.modifiers, patch);
    if (patch.raveMode) {
      for (const a of this.actors) {
        if (a.state !== "hidden" && a.state !== "drag") {
          a.state = "dance";
          a.stateTimer = 8;
        }
      }
    }
  }

  private _regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.geos.push(g);
    return g;
  }

  private _regMat<T extends THREE.Material>(m: T): T {
    this.disposables.mats.push(m);
    return m;
  }

  private _setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbe6f8, 1.45);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf2, 1.65);
    key.position.set(160, 260, 420);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xaad8ff, 0.85);
    rim.position.set(-240, 160, 260);
    this.scene.add(rim);
  }

  private _makeShadowDisc(): THREE.Mesh {
    const geo = this._regGeo(new THREE.CircleGeometry(0.40, 24));
    geo.rotateX(-Math.PI / 2);
    const mat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0x0a1526,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    return new THREE.Mesh(geo, mat);
  }

  private _setupActorSlots(): void {
    const defs: {
      id: MascotId;
      glbNodeName: string;
      nameZh: string;
      nameEn: string;
      accent: string;
      u: number;
      quotesZh: string[];
      quotesEn: string[];
    }[] = [
      {
        id: "fatfish",
        glbNodeName: "Girl_DeepSeek",
        nameZh: "DeepSeek娘 (大肥鱼女仆)",
        nameEn: "DeepSeek Maid",
        accent: "#1b68d6",
        u: 0.45,
        quotesZh: [
          "主人饿了吗？大肥鱼女仆给您盛好热腾腾的大白米饭啦！",
          "只要三碗大白米饭就能满血开源推理！身后的大鲸鱼尾巴都在摇呢～",
          "偷偷告诉你，我在「我的电脑 -> D盘」发现了隐藏的《刀剑神域·第74层》程序哦！",
          "去「金山游侠V」把女仆手办改成 1.9x，就会变成超大号看板娘啦！",
        ],
        quotesEn: [
          "Master, DeepSeek Maid brought you a steaming bowl of white rice!",
          "Three bowls of white rice = full open-source reasoning power!",
          "Psst! Check My Computer -> Drive D: for the hidden 3D SAO Floor 74 game!",
          "Open Kingsoft Ranger V to scale me up to 1.9x Jumbo Maid Figure!",
        ],
      },
      {
        id: "claude",
        glbNodeName: "Girl_Claude",
        nameZh: "Claude娘 (傲娇大小姐)",
        nameEn: "Claude Ojou-sama",
        accent: "#c4562d",
        u: 0.24,
        quotesZh: [
          "哼，本小姐刚合上怀里的红皮法典，可不是特意跳出来陪你听梦核电台的✳",
          "这台光追烘焙的复古 CRT 电脑加摇臂台灯，品味总算勉强及格了呢！",
          "你可以用鼠标把我们拎到 RealPlayer 或者 OICQ 窗口顶上坐着看风景哦。",
        ],
        quotesEn: [
          "Hmph! I only hopped out after finishing my crimson architecture tome✳",
          "This Cycles-baked CRT workstation and orange desk lamp finally pass my taste check!",
          "Drag any of us onto top of RealPlayer or OICQ windows to sit and dangle our legs!",
        ],
      },
      {
        id: "gpt",
        glbNodeName: "Girl_GPT",
        nameZh: "GPT娘 (银发白龙前辈)",
        nameEn: "Dragon-Senpai GPT",
        accent: "#0e8f6e",
        u: 0.64,
        quotesZh: [
          "午后的千禧梦核微风吹得龙角和龙翼好舒服呀～需要白龙前辈陪你聊聊天吗？",
          "你看桌上的老式磁带随身听、双铃闹钟和冒着热气的咖啡杯，是不是很有千禧夏天的感觉？",
          "打开千千静听或者 RealPlayer 切歌，我们四个会跟着节拍一起摇摆哦！",
        ],
        quotesEn: [
          "This 2004 Dreamcore breeze feels so nice on my dragon horns & wings~",
          "The vintage Walkman, twin-bell clock, and steaming coffee mug feel just like summer 2004!",
          "Switch tracks in TTPlayer or RealPlayer and we'll sway along to the beat!",
        ],
      },
      {
        id: "gemini",
        glbNodeName: "Girl_Gemini",
        nameZh: "Gemini娘 (双子星少女)",
        nameEn: "Gemini Stargazer",
        accent: "#3f5ce0",
        u: 0.82,
        quotesZh: [
          "双子星高双马尾同步完毕✦ 点击右上角「环视梦核书房」可以 360° 欣赏整张复古书桌！",
          "点桌面的 ACDSee 5.0 可以切换千禧星球浮空岛壁纸和经典蓝天草地壁纸哦！",
        ],
        quotesEn: [
          "Twin-tail Gemini synced✦ Click '3D DREAMCORE ROOM' top-right to orbit the full workstation!",
          "Double-click ACDSee 5.0 on the desktop to cycle 2004 Y2K wallpapers!",
        ],
      },
    ];

    defs.forEach((d, idx) => {
      const root = new THREE.Group();
      root.visible = false;
      const shadow = this._makeShadowDisc();
      const modelGroup = new THREE.Group();
      root.add(shadow, modelGroup);
      this.scene.add(root);

      this.actors.push({
        id: d.id,
        glbNodeName: d.glbNodeName,
        nameZh: d.nameZh,
        nameEn: d.nameEn,
        accent: d.accent,
        quotesZh: d.quotesZh,
        quotesEn: d.quotesEn,
        root,
        modelGroup,
        vrmRoot: null,
        shadowDisc: shadow,
        bones: {},
        faceMorphs: [],
        u: d.u,
        v: -0.25,
        vu: 0,
        vv: 0,
        grounded: false,
        onWindowId: null,
        state: "hidden",
        stateTimer: 1.5 + idx * 0.7,
        walkDir: idx % 2 === 0 ? 1 : -1,
        facingYaw: 0,
        targetYaw: 0,
        scalePop: 0.01,
        reactTimer: 0,
        talkTimer: 0,
        blinkTimer: 1.4 + idx * 0.85,
        blinkDuration: 0,
        phase: idx * 1.65,
      });
    });
  }

  private _attachSteamingRiceBowlToHand(handBone: THREE.Object3D): void {
    // Cute 3D Blue-and-White Porcelain Bowl filled with Fluffy White Rice!
    const bowlGroup = new THREE.Group();
    const bowlMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0x265ec2 }),
    );
    const rimMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xf4f8ff }),
    );
    const riceMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
    );

    const bowlGeo = this._regGeo(
      new THREE.CylinderGeometry(0.068, 0.036, 0.052, 18),
    );
    const bowl = new THREE.Mesh(bowlGeo, bowlMat);
    const rim = new THREE.Mesh(
      this._regGeo(new THREE.TorusGeometry(0.067, 0.006, 8, 20)),
      rimMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.025;

    const rice = new THREE.Mesh(
      this._regGeo(
        new THREE.SphereGeometry(0.062, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      ),
      riceMat,
    );
    rice.position.y = 0.020;

    bowlGroup.add(bowl, rim, rice);
    bowlGroup.position.set(-0.04, 0.02, -0.04);
    handBone.add(bowlGroup);
  }

  private _loadVroidAnimeGirlsGlb(): void {
    const loader = new GLTFLoader();
    loader.load(
      "/assets/wilderness/xp_anime_girls.glb?v=2004b",
      (gltf) => {
        for (const actor of this.actors) {
          const girlNode = gltf.scene.getObjectByName(actor.glbNodeName);
          if (!girlNode) continue;

          // Detach directly into our actor's modelGroup (each node is used once!)
          girlNode.position.set(0, 0, 0);
          // Unrotated VRM faces -Z in glTF Y-up space; rotating PI around Y faces +Z directly toward the user!
          girlNode.rotation.set(0, Math.PI, 0);
          girlNode.scale.setScalar(0.95);

          const bones: VroidBoneRefs = {};
          const faceMorphs: FaceMorphRefs[] = [];

          girlNode.traverse((obj) => {
            obj.frustumCulled = false;
            const n = obj.name;
            if (n.startsWith("J_Bip_C_Hips")) bones.hips = obj;
            else if (n.startsWith("J_Bip_C_Spine")) bones.spine = obj;
            else if (n.startsWith("J_Bip_C_Chest")) bones.chest = obj;
            else if (n.startsWith("J_Bip_C_Head")) bones.head = obj;
            else if (n.startsWith("J_Bip_L_UpperArm")) bones.lUpperArm = obj;
            else if (n.startsWith("J_Bip_R_UpperArm")) bones.rUpperArm = obj;
            else if (n.startsWith("J_Bip_L_LowerArm")) bones.lLowerArm = obj;
            else if (n.startsWith("J_Bip_R_LowerArm")) bones.rLowerArm = obj;
            else if (n.startsWith("J_Bip_L_Hand")) bones.lHand = obj;
            else if (n.startsWith("J_Bip_R_Hand")) bones.rHand = obj;
            else if (n.startsWith("J_Bip_L_UpperLeg")) bones.lUpperLeg = obj;
            else if (n.startsWith("J_Bip_R_UpperLeg")) bones.rUpperLeg = obj;
            else if (n.startsWith("J_Bip_L_LowerLeg")) bones.lLowerLeg = obj;
            else if (n.startsWith("J_Bip_R_LowerLeg")) bones.rLowerLeg = obj;
            else if (n.includes("DS_WhaleTail")) bones.whaleTail = obj;
            else if (n.includes("GPT_DragonTail")) bones.dragonTail = obj;
            else if (n.includes("GPT_DragonWings")) bones.dragonWings = obj;
            else if (n.includes("GEM_Twintail_L")) bones.twinL = obj;
            else if (n.includes("GEM_Twintail_R")) bones.twinR = obj;

            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              // Ensure clean alpha handling on eyelashes/brows/hair
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
              mats.forEach((m) => {
                m.side = THREE.DoubleSide;
                if (m.transparent) {
                  m.depthWrite = m.name.toLowerCase().includes("hair") || m.name.toLowerCase().includes("cloth");
                }
              });

              if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
                const dict = mesh.morphTargetDictionary;
                faceMorphs.push({
                  mesh,
                  blinkIdx: dict["Blink"] ?? -1,
                  joyIdx: dict["Joy"] ?? -1,
                  funIdx: dict["Fun"] ?? -1,
                  mouthIdx: dict["MouthOpen"] ?? -1,
                });
              }
            }
          });

          if (actor.id === "fatfish" && bones.lHand) {
            this._attachSteamingRiceBowlToHand(bones.lHand);
          }

          actor.vrmRoot = girlNode;
          actor.bones = bones;
          actor.faceMorphs = faceMorphs;
          actor.modelGroup.add(girlNode);
        }
        this.glbLoaded = true;
      },
      undefined,
      (err) => {
        console.warn("Failed to load xp_anime_girls.glb", err);
      },
    );
  }

  // ==========================================================================
  // Boot Pop-Out Choreography, Summoning & Direct Interaction
  // ==========================================================================

  triggerBootPopOut(force = false): void {
    if (this.booted && !force) return;
    this.booted = true;

    const landingSpots = [0.22, 0.43, 0.63, 0.82];
    this.actors.forEach((a, idx) => {
      a.root.visible = true;
      a.u = landingSpots[idx] ?? 0.3 + idx * 0.16;
      a.v = 0.56 - idx * 0.04;
      a.vu = (idx % 2 === 0 ? 1 : -1) * 0.10;
      a.vv = -0.78 - idx * 0.08;
      a.grounded = false;
      a.onWindowId = null;
      a.state = "popping";
      a.scalePop = 0.08;
      a.reactTimer = 1.6;
      a.talkTimer = 1.6;
      a.stateTimer = 2.0 + idx * 0.4;
    });

    this.cb.onPokeSfx("fatfish", "summon");

    setTimeout(() => {
      if (!this.visible) return;
      const maid = this.actors[0];
      this._speakFromActor(
        maid,
        "欢迎来到 2004 千禧梦核书房！大肥鱼女仆端着白米饭和姐妹们破屏出来陪你啦～",
        "Welcome to the 2004 Dreamcore CRT Study! DeepSeek Maid & the girls hopped out in 3D!",
      );
    }, 650);
  }

  summonOrCelebrateAll(): void {
    this.booted = true;
    this.cb.onPokeSfx("gemini", "summon");
    this.actors.forEach((a, idx) => {
      a.root.visible = true;
      if (a.state === "hidden") {
        a.u = 0.20 + idx * 0.20;
        a.v = 0.5;
        a.scalePop = 0.15;
      }
      a.vv = -0.82 - (idx % 2) * 0.15;
      a.vu = (idx % 2 === 0 ? 1 : -1) * 0.14;
      a.grounded = false;
      a.state = "dance";
      a.stateTimer = 4.6;
      a.reactTimer = 2.4;
      a.talkTimer = 1.8;
      this._spawnBubbleBurst(a, 7);
    });

    const speaker = this.actors[Math.floor(Math.random() * this.actors.length)];
    this._speakFromActor(
      speaker,
      "全员二次元美少女集合！跟着千禧梦核 BGM 的节拍一起起跳咯✦",
      "All 3D Anime Girls assembled! Dancing to the Millennium Dreamcore BGM!",
    );
  }

  pokeMascotById(id: MascotId, customZh?: string, customEn?: string): void {
    const a = this.actors.find((x) => x.id === id);
    if (!a) return;
    a.root.visible = true;
    if (a.state === "hidden") {
      a.state = "idle";
      a.u = 0.5;
      a.v = 0.7;
      a.scalePop = 1;
    }
    a.vv = -0.68;
    a.grounded = false;
    a.reactTimer = 2.2;
    a.talkTimer = 2.0;
    a.state = "dance";
    a.stateTimer = 3.2;
    this._spawnBubbleBurst(a, a.id === "fatfish" ? 10 : 5);
    this.cb.onPokeSfx(a.id, "poke");

    const qIdx = Math.floor(Math.random() * a.quotesZh.length);
    const textZh = customZh ?? a.quotesZh[qIdx];
    const textEn = customEn ?? a.quotesEn[qIdx % a.quotesEn.length];
    this._speakFromActor(a, textZh, textEn);
  }

  private _speakFromActor(
    a: MascotActor,
    textZh: string,
    textEn: string,
  ): void {
    a.talkTimer = Math.max(a.talkTimer, 2.2);
    const r = this.lastScreenRect;
    const sx = r.left + a.u * r.width;
    const headOffsetPx =
      r.height *
      0.205 *
      (a.id === "fatfish" ? this.modifiers.fatfishScale : 1.0);
    const sy = r.top + a.v * r.height - headOffsetPx;
    this.cb.onSpeech({
      id: a.id,
      nameZh: a.nameZh,
      nameEn: a.nameEn,
      accent: a.accent,
      textZh,
      textEn,
      screenX: sx,
      screenY: Math.max(54, sy),
    });
  }

  private _spawnBubbleBurst(a: MascotActor, count: number): void {
    const pos = a.root.position;
    const unit = this._actorBaseUnit(a);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
      const rad = unit * (0.045 + Math.random() * 0.075);
      m.scale.setScalar(rad);
      m.position.set(
        pos.x + (Math.random() - 0.5) * unit * 0.6,
        pos.y + unit * (0.7 + Math.random() * 0.6),
        pos.z + unit * 0.35,
      );
      this.scene.add(m);
      this.bubbles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 65,
        vy: 55 + Math.random() * 85,
        vz: (Math.random() - 0.3) * 40,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.8,
      });
    }
  }

  // ==========================================================================
  // Global Pointer Picking (Transparent Click-Through to Windows XP!)
  // ==========================================================================

  private _pickActorAt(clientX: number, clientY: number): MascotActor | null {
    if (!this.visible || !this.booted || !this.glbLoaded) return null;
    this.ndc.set(
      (clientX / Math.max(1, this.width)) * 2 - 1,
      -(clientY / Math.max(1, this.height)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const visibleGroups = this.actors
      .filter((a) => a.root.visible && a.state !== "hidden")
      .map((a) => a.modelGroup);
    if (visibleGroups.length === 0) return null;

    const hits = this.raycaster.intersectObjects(visibleGroups, true);
    if (hits.length === 0) return null;

    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      const found = this.actors.find((a) => a.modelGroup === obj);
      if (found) return found;
      obj = obj.parent;
    }
    return null;
  }

  private _bindGlobalPointer(): void {
    window.addEventListener("pointerdown", this._onPointerDown, {
      capture: true,
    });
    window.addEventListener("pointermove", this._onPointerMove, {
      passive: true,
    });
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("pointercancel", this._onPointerUp);
  }

  private _onPointerDown = (e: PointerEvent): void => {
    if (!this.visible || e.button !== 0) return;
    if ((e.target as HTMLElement)?.closest(".palace-top-right")) return;

    const hit = this._pickActorAt(e.clientX, e.clientY);
    if (!hit) return;

    e.stopPropagation();
    e.preventDefault();

    this.draggingActor = hit;
    hit.state = "drag";
    hit.grounded = false;
    hit.onWindowId = null;
    hit.vu = 0;
    hit.vv = 0;
    this.dragStartClient = { x: e.clientX, y: e.clientY };
    this.dragMoved = 0;
    this.lastDragPos = { u: hit.u, v: hit.v, t: performance.now() };
    document.body.style.cursor = "grabbing";
    this.cb.onPokeSfx(hit.id, "poke");
  };

  private _onPointerMove = (e: PointerEvent): void => {
    if (!this.visible) return;
    if (this.draggingActor) {
      const r = this.lastScreenRect;
      const dx = e.clientX - this.dragStartClient.x;
      const dy = e.clientY - this.dragStartClient.y;
      this.dragMoved = Math.hypot(dx, dy);

      const nextU = THREE.MathUtils.clamp(
        (e.clientX - r.left) / Math.max(1, r.width),
        -0.06,
        1.06,
      );
      const nextV = THREE.MathUtils.clamp(
        (e.clientY - r.top) / Math.max(1, r.height) + 0.08,
        0.04,
        0.96,
      );

      const now = performance.now();
      const dt = Math.max(0.008, (now - this.lastDragPos.t) * 0.001);
      this.draggingActor.vu = THREE.MathUtils.clamp(
        (nextU - this.lastDragPos.u) / dt,
        -2.2,
        2.2,
      );
      this.draggingActor.vv = THREE.MathUtils.clamp(
        (nextV - this.lastDragPos.v) / dt,
        -2.4,
        2.4,
      );
      this.draggingActor.u = nextU;
      this.draggingActor.v = nextV;
      this.lastDragPos = { u: nextU, v: nextV, t: now };
      return;
    }
  };

  private _onPointerUp = (): void => {
    if (!this.draggingActor) return;
    const a = this.draggingActor;
    this.draggingActor = null;
    document.body.style.cursor = "";

    if (this.dragMoved < 9) {
      this.pokeMascotById(a.id);
    } else {
      a.state = "idle";
      a.stateTimer = 2.4;
      a.vu *= 0.45;
      a.vv *= 0.45;
      this._spawnBubbleBurst(a, 4);
      this.cb.onPokeSfx(a.id, "land");
    }
  };

  // ==========================================================================
  // Resize, Desktop Physics & 144Hz VRoid Skeletal + Morph-Target Animation
  // ==========================================================================

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (!this.renderer) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const camZ = this.height * 0.5 / Math.tan(fovRad * 0.5);
    this.camera.aspect = this.width / this.height;
    this.camera.position.set(0, 0, camZ);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  private _actorBaseUnit(a: MascotActor): number {
    const base = Math.max(54, Math.min(138, this.lastScreenRect.height * 0.145));
    return a.id === "fatfish" ? base * this.modifiers.fatfishScale : base;
  }

  private _applyHumanoidPose(
    a: MascotActor,
    time: number,
    beatLevel: number,
  ): void {
    const b = a.bones;
    if (!a.vrmRoot) return;
    const t = time * 3.0 + a.phase;

    // Reset baseline rotations
    let lArmZ = 1.20; // +69 deg brings Left Arm (-X) cleanly down beside her skirt!
    let rArmZ = -1.20; // -69 deg brings Right Arm (+X) cleanly down beside her skirt!
    let lArmX = 0.04;
    let rArmX = 0.04;
    let lForeY = -0.18;
    let rForeY = 0.18;
    let lForeZ = 0.08;
    let rForeZ = -0.08;
    let lLegX = 0;
    let rLegX = 0;
    let lKneeX = 0;
    let rKneeX = 0;
    let spineZ = Math.sin(t * 0.7) * 0.025;
    let headZ = Math.sin(t * 0.65 + 0.6) * 0.045;
    let headX = Math.sin(t * 0.45) * 0.025;
    let hipsY = 0;

    // DeepSeek Maid holds her steaming porcelain rice bowl politely forward!
    const isRiceMaid = a.id === "fatfish";
    const isBookOjou = a.id === "claude";

    if (isRiceMaid) {
      lArmZ = 1.05;
      lArmX = 0.36; // forward (-Z in VRM local = +rotation around X? Wait: +X rot tilts -Y -> -Z forward!)
      lForeY = -0.75;
      lForeZ = -0.22;
    } else if (isBookOjou) {
      lArmZ = 1.12;
      lArmX = 0.22;
      lForeY = -0.62;
    }

    if (a.state === "walk") {
      const w = time * 8.5 + a.phase;
      const stride = Math.sin(w);
      lLegX = stride * 0.42;
      rLegX = -stride * 0.42;
      lKneeX = -Math.max(0, -stride) * 0.52;
      rKneeX = -Math.max(0, stride) * 0.52;
      if (!isRiceMaid) lArmX = -stride * 0.28;
      rArmX = stride * 0.28;
      hipsY = Math.abs(Math.cos(w)) * 0.028;
      spineZ = stride * 0.04;
    } else if (a.state === "sit") {
      const swing = Math.sin(time * 3.2 + a.phase) * 0.20;
      hipsY = -0.34;
      // Lift thighs forward (-Z in VRM local: rotating (0,-1,0) by +X gives (0, -cos, -sin), i.e. forward -Z!)
      lLegX = 1.28;
      rLegX = 1.28;
      // Bend knees downward (-X bends (0,-1,0) toward +Z/down from horizontal thigh)
      lKneeX = -1.15 + swing;
      rKneeX = -1.15 - swing;
      headZ = Math.sin(time * 1.8 + a.phase) * 0.08;
    } else if (a.state === "dance" || this.modifiers.raveMode || a.reactTimer > 0) {
      const d = time * 8.2 + a.phase;
      const bounce = Math.abs(Math.sin(d));
      hipsY = bounce * (0.07 + beatLevel * 0.06);
      spineZ = Math.sin(d * 0.5) * 0.09;
      headZ = -Math.sin(d * 0.5) * 0.11;
      // Cute cheering right-hand wave!
      rArmZ = -0.35 + Math.sin(d) * 0.25;
      rForeZ = -0.65 + Math.cos(d) * 0.30;
      if (!isRiceMaid) {
        lArmZ = 0.72 - Math.sin(d) * 0.18;
      }
      lLegX = Math.sin(d * 0.5) * 0.16;
      rLegX = -Math.sin(d * 0.5) * 0.16;
      lKneeX = -Math.max(0, Math.sin(d * 0.5)) * 0.32;
      rKneeX = -Math.max(0, -Math.sin(d * 0.5)) * 0.32;
    } else if (a.state === "drag") {
      const flail = Math.sin(time * 15 + a.phase);
      rArmZ = -0.45 + flail * 0.20;
      if (!isRiceMaid) lArmZ = 0.45 - flail * 0.20;
      lLegX = flail * 0.26;
      rLegX = -flail * 0.26;
      lKneeX = -0.25;
      rKneeX = -0.25;
    } else {
      // Cute breathing idle sway
      const br = Math.sin(t);
      if (!isRiceMaid) lArmZ = 1.18 + br * 0.03;
      rArmZ = -1.18 - br * 0.03;
    }

    if (b.hips) {
      b.hips.position.y = 0.80 + hipsY;
    }
    if (b.spine) {
      b.spine.rotation.set(0, 0, spineZ);
    }
    if (b.head) {
      b.head.rotation.set(headX, 0, headZ);
    }
    if (b.lUpperArm) {
      b.lUpperArm.rotation.set(lArmX, 0, lArmZ);
    }
    if (b.rUpperArm) {
      b.rUpperArm.rotation.set(rArmX, 0, rArmZ);
    }
    if (b.lLowerArm) {
      b.lLowerArm.rotation.set(0, lForeY, lForeZ);
    }
    if (b.rLowerArm) {
      b.rLowerArm.rotation.set(0, rForeY, rForeZ);
    }
    if (b.lUpperLeg) {
      b.lUpperLeg.rotation.set(lLegX, 0, -0.03);
    }
    if (b.rUpperLeg) {
      b.rUpperLeg.rotation.set(rLegX, 0, 0.03);
    }
    if (b.lLowerLeg) {
      b.lLowerLeg.rotation.set(lKneeX, 0, 0);
    }
    if (b.rLowerLeg) {
      b.rLowerLeg.rotation.set(rKneeX, 0, 0);
    }

    // Secondary tail / wing / twin-tail bounce
    if (b.whaleTail) {
      b.whaleTail.rotation.y = Math.sin(time * 5.2 + a.phase) * 0.24;
    }
    if (b.dragonTail) {
      b.dragonTail.rotation.y = Math.sin(time * 4.0 + a.phase) * 0.20;
    }
    if (b.dragonWings) {
      b.dragonWings.rotation.x = Math.sin(time * 3.6 + a.phase) * 0.08;
    }
    if (b.twinL) {
      b.twinL.rotation.z = Math.sin(time * 3.8 + a.phase) * 0.06;
    }
    if (b.twinR) {
      b.twinR.rotation.z = -Math.sin(time * 3.8 + a.phase) * 0.06;
    }

    // Real VRoid 3D Anime Facial Expressions (Eyelash Blink + ^ ^ Joy Smile + Talking Mouth!)
    const happyWeight =
      a.reactTimer > 0 || a.state === "dance" || this.modifiers.raveMode
        ? 0.92
        : 0.0;
    const blinkWeight = happyWeight > 0.5 ? 0 : a.blinkDuration > 0 ? 1.0 : 0.0;
    const mouthWeight =
      a.talkTimer > 0
        ? 0.25 + 0.55 * Math.abs(Math.sin(time * 13.5 + a.phase))
        : happyWeight > 0.5
          ? 0.28
          : 0.0;

    for (const fm of a.faceMorphs) {
      const inf = fm.mesh.morphTargetInfluences;
      if (!inf) continue;
      if (fm.blinkIdx >= 0) inf[fm.blinkIdx] = blinkWeight;
      if (fm.joyIdx >= 0) inf[fm.joyIdx] = happyWeight;
      if (fm.funIdx >= 0) inf[fm.funIdx] = happyWeight > 0 ? 0 : 0.18;
      if (fm.mouthIdx >= 0) inf[fm.mouthIdx] = mouthWeight;
    }
  }

  updateAndRender(time: number, rawDt: number): void {
    if (!this.renderer || !this.visible) return;
    const screenRect = this.lastScreenRect;
    const ledges = this.lastLedges;
    const beatLevel = this.beatLevel;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    const taskbarFloorV = 0.952;
    const gravity = 2.45 * this.modifiers.gravityScale;

    for (const a of this.actors) {
      if (a.state === "hidden" || !a.root.visible) continue;

      a.scalePop = THREE.MathUtils.lerp(
        a.scalePop,
        1.0,
        1 - Math.exp(-dt * 10),
      );
      if (a.reactTimer > 0) a.reactTimer = Math.max(0, a.reactTimer - dt);
      if (a.talkTimer > 0) a.talkTimer = Math.max(0, a.talkTimer - dt);

      // Periodic natural anime eyelash blinking
      a.blinkTimer -= dt;
      if (a.blinkTimer <= 0) {
        a.blinkDuration = 0.13;
        a.blinkTimer = 2.4 + Math.random() * 2.8;
      }
      if (a.blinkDuration > 0) {
        a.blinkDuration = Math.max(0, a.blinkDuration - dt);
      }

      if (a.state !== "drag") {
        const prevV = a.v;
        a.vv += gravity * dt;
        a.u += a.vu * dt;
        a.v += a.vv * dt;

        if (a.u < 0.05) {
          a.u = 0.05;
          a.vu = Math.abs(a.vu) * 0.6;
          a.walkDir = 1;
        } else if (a.u > 0.95) {
          a.u = 0.95;
          a.vu = -Math.abs(a.vu) * 0.6;
          a.walkDir = -1;
        }

        let landed = false;
        if (a.vv >= 0) {
          let bestLedge: XpWindowLedge | null = null;
          for (const l of ledges) {
            if (a.u >= l.uLeft + 0.03 && a.u <= l.uRight - 0.03) {
              if (prevV <= l.vTop + 0.03 && a.v >= l.vTop - 0.006) {
                if (!bestLedge || l.vTop < bestLedge.vTop) {
                  bestLedge = l;
                }
              }
            }
          }
          if (bestLedge) {
            a.v = bestLedge.vTop;
            if (a.vv > 0.45) {
              a.vv = -a.vv * 0.22;
            } else {
              a.vv = 0;
              a.vu *= 0.82;
              landed = true;
              a.onWindowId = bestLedge.id;
            }
          }
        }

        if (!landed && a.v >= taskbarFloorV) {
          a.v = taskbarFloorV;
          if (a.vv > 0.5) {
            a.vv = -a.vv * 0.25;
          } else {
            a.vv = 0;
            a.vu *= 0.82;
            landed = true;
            a.onWindowId = null;
          }
        }

        a.grounded = landed;

        if (a.state === "popping" && a.grounded) {
          a.state = "idle";
          a.stateTimer = 2.0 + Math.random() * 2.0;
        }

        if (a.grounded) {
          a.stateTimer -= dt;
          if (this.modifiers.raveMode) {
            a.state = "dance";
          } else if (a.stateTimer <= 0) {
            const roll = Math.random();
            if (a.onWindowId && roll < 0.40) {
              a.state = "sit";
              a.vu = 0;
              a.stateTimer = 3.2 + Math.random() * 3.0;
            } else if (roll < 0.74) {
              a.state = "walk";
              if (a.u < 0.16) a.walkDir = 1;
              else if (a.u > 0.84) a.walkDir = -1;
              else a.walkDir = Math.random() < 0.5 ? 1 : -1;
              a.stateTimer = 2.0 + Math.random() * 2.5;
            } else if (roll < 0.90) {
              a.state = "idle";
              a.vu = 0;
              a.stateTimer = 2.2 + Math.random() * 2.4;
            } else {
              a.vv = -0.62;
              a.vu = (Math.random() - 0.5) * 0.24;
              a.grounded = false;
              a.state = "dance";
              a.stateTimer = 2.0;
            }
          }

          if (a.state === "walk") {
            let minU = 0.06;
            let maxU = 0.94;
            if (a.onWindowId) {
              const curLedge = ledges.find((l) => l.id === a.onWindowId);
              if (curLedge) {
                minU = curLedge.uLeft + 0.05;
                maxU = curLedge.uRight - 0.05;
                a.v = curLedge.vTop;
              } else {
                a.onWindowId = null;
                a.grounded = false;
              }
            }
            a.vu = a.walkDir * 0.075;
            if (a.u <= minU) {
              a.u = minU;
              a.walkDir = 1;
            } else if (a.u >= maxU) {
              a.u = maxU;
              a.walkDir = -1;
            }
          } else {
            a.vu *= Math.exp(-dt * 8);
          }
        }
      }

      a.targetYaw =
        a.state === "walk" ? a.walkDir * 0.48 : Math.sin(time * 0.9 + a.phase) * 0.14;
      a.facingYaw = THREE.MathUtils.lerp(
        a.facingYaw,
        a.targetYaw,
        1 - Math.exp(-dt * 9),
      );

      this._applyHumanoidPose(a, time, beatLevel);
    }

    // Gentle pairwise horizontal separation so the 4 anime girls never overlap into one clump
    const minSepU = 0.12;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.state === "hidden" || a.state === "drag" || !a.root.visible) continue;
      for (let j = i + 1; j < this.actors.length; j++) {
        const b = this.actors[j];
        if (b.state === "hidden" || b.state === "drag" || !b.root.visible) continue;
        if (Math.abs(a.v - b.v) > 0.09) continue;
        const du = b.u - a.u;
        const dist = Math.abs(du);
        if (dist < minSepU) {
          const dir = du >= 0 ? 1 : -1;
          const push = (minSepU - dist) * 0.5 * Math.min(1, dt * 14);
          a.u = THREE.MathUtils.clamp(a.u - dir * push, 0.06, 0.94);
          b.u = THREE.MathUtils.clamp(b.u + dir * push, 0.06, 0.94);
          if (a.state === "walk" && b.state === "walk" && dir * a.walkDir > 0) {
            a.walkDir = (-dir as 1 | -1);
            b.walkDir = (dir as 1 | -1);
          }
        }
      }
    }

    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.state === "hidden" || !a.root.visible) continue;
      const unit = this._actorBaseUnit(a) * a.scalePop;
      const px = screenRect.left + a.u * screenRect.width;
      const py = screenRect.top + a.v * screenRect.height;

      const worldX = px - this.width * 0.5;
      const worldY = this.height * 0.5 - py;

      a.root.position.set(worldX, worldY, i * 28);
      a.root.scale.setScalar(unit);
      a.modelGroup.rotation.set(0, a.facingYaw, 0);
      a.shadowDisc.visible = a.grounded;
      a.shadowDisc.scale.setScalar(a.grounded ? 1 : 0.4);
    }

    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.scene.remove(b.mesh);
        this.bubbles.splice(i, 1);
        continue;
      }
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      const fade = 1 - b.life / b.maxLife;
      b.mesh.scale.multiplyScalar(1 + dt * 0.25);
      b.mesh.visible = fade > 0.04;
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    window.removeEventListener("pointerdown", this._onPointerDown, {
      capture: true,
    });
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerUp);
    document.body.style.cursor = "";

    for (const b of this.bubbles) {
      this.scene.remove(b.mesh);
    }
    this.bubbles.length = 0;

    this.disposables.geos.forEach((g) => g.dispose());
    this.disposables.mats.forEach((m) => m.dispose());
    this.renderer?.dispose();
  }
}
