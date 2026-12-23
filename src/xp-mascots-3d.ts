import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { MillenniumScreenProjection } from "./wilderness";

/**
 * 3D Wooden-Desk Walking AI Anime Bishoujo Figurines ("千禧木桌漫步二次元桌面手办")
 * ---------------------------------------------------------------------------------
 * Mounts genuine CC0 1.0 VRoid Studio / Tripo 3D Anime Bishoujo rigs
 * (`/assets/wilderness/xp_anime_girls.glb`) directly onto the 3D honey-oak desk
 * surface (`y = 0.0026m`) inside `WildernessStage.scene`:
 *  1. `fatfish` ("DeepSeek娘 · 蓝色大肥鱼女仆") — Cerulean-blue hair + white maid headband,
 *     navy & white lace pinafore maid apron dress, swaying blue whale tail, and
 *     steaming porcelain bowl of white rice.
 *  2. `claude`  ("Claude娘 · 橘金傲娇大小姐") — Silky orange-gold hair, terracotta-crimson
 *     & ivory high-collar princess dress, white lace stockings.
 *  3. `gpt`     ("GPT娘 · 银发白龙大前辈") — Waist-length silver-white hair, pearlescent
 *     dragon horns, mint-emerald sweater vest, fluttering dragon wings & tail.
 *  4. `gemini`  ("Gemini娘 · 双子星双马尾少女") — Dual-tone sapphire/violet high twin-tails,
 *     golden star hair-clips, and celestial stargazer outfit.
 *
 * Features:
 *  - True 3D tabletop strolling around all 4 sides of the 82-key 3D mechanical keyboard
 *    with waypoint graph navigation + continuous SDF obstacle avoidance (keyboard, monitor
 *    stand, mousepad/mouse, twin-bell clock, photo frame, coffee mug) + doll-to-doll separation.
 *  - Full 360° 3D facing rotation (`atan2(vx, vz)`), humanoid leg/arm stride, whale-tail wag,
 *    dragon-wing flutter, eyelash `Blink` & `Joy` morphs, soft oak-desk contact shadows,
 *    and 3D click/poke/drag-across-desk interaction!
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
  behindCamera?: boolean;
}

export interface MascotStageCallbacks {
  onSpeech: (ev: MascotSpeechEvent) => void;
  onSpeechMove?: (screenX: number, screenY: number, behindCamera: boolean) => void;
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
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  twinL?: THREE.Object3D;
  twinR?: THREE.Object3D;
  hipsRestY?: number;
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
  charMats: THREE.MeshBasicMaterial[];

  // True 3D Wooden Desk coordinates in meters (WildernessStage world space, desk top y = DESK_SURFACE_Y)
  deskX: number;
  deskZ: number;
  jumpY: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;

  waypointIdx: number;
  prevWaypointIdx: number;

  state: "hidden" | "popping" | "idle" | "walk" | "sit" | "dance" | "drag";
  stateTimer: number;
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

const DESK_SURFACE_Y = 0.0004;
export const XP_ANIME_GIRLS_GLB_URL =
  "/assets/wilderness/xp_anime_girls.glb?v=2026aigirls3";
// Raw VRoid/Tripo height is ~1.52m -> 0.088 scale yields an adorable 13.4 cm desktop figurine!
const FIGURINE_BASE_SCALE = 0.088;
const FIGURINE_RAW_HEIGHT = 1.52;

// Connected obstacle-free promenade loop around the 3D SwitchLab Mechanical Keyboard on bare honey-oak wood!
const DESK_WAYPOINTS: { x: number; z: number; adj: number[] }[] = [
  { x: -0.34, z: 0.336, adj: [1, 9, 10] }, // 0: Front-Left of keyboard
  { x: -0.15, z: 0.350, adj: [0, 2] },     // 1: Front-Center-Left (in front of Spacebar/Alt)
  { x: 0.07, z: 0.350, adj: [1, 3] },      // 2: Front-Center-Right (in front of Spacebar/Fn)
  { x: 0.235, z: 0.334, adj: [2, 4, 5] },  // 3: Front-Right corner of keyboard
  { x: 0.365, z: 0.348, adj: [3] },        // 4: Sunny front-right oak strip (in front of mousepad)
  { x: 0.232, z: 0.195, adj: [3, 6] },     // 5: Right oak alley between keyboard & mousepad
  { x: 0.175, z: 0.048, adj: [5, 7] },     // 6: Rear-Right behind DEL/F12, in front of alarm clock
  { x: -0.04, z: 0.044, adj: [6, 8] },     // 7: Rear-Center between monitor stand & F5-F8 row
  { x: -0.28, z: 0.052, adj: [7, 9, 11] }, // 8: Rear-Left behind ESC/F1, in front of photo frame
  { x: -0.34, z: 0.200, adj: [0, 8, 10, 11] }, // 9: Left oak promenade beside TAB/CAPS/SHIFT
  { x: -0.48, z: 0.285, adj: [0, 9, 11] }, // 10: Wide left oak meadow edge (front-left)
  { x: -0.47, z: 0.120, adj: [8, 9, 10] }, // 11: Wide left oak meadow edge (mid-left)
];

export class XpMascotStage3D {
  /** Attach `stageRoot` directly into `WildernessStage.scene` so dolls walk on the real 3D wooden desk! */
  public readonly stageRoot = new THREE.Group();

  private camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.06, 220);
  private actors: MascotActor[] = [];
  private bubbles: BubbleParticle[] = [];
  private bubbleGeo = new THREE.SphereGeometry(1, 12, 10);
  private bubbleMat = new THREE.MeshBasicMaterial({
    color: 0xd6f2ff,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });

  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private deskDragPlane = new THREE.Plane(
    new THREE.Vector3(0, 1, 0),
    -DESK_SURFACE_Y,
  );
  private dragHitPt = new THREE.Vector3();
  private projTmp = new THREE.Vector3();

  private draggingActor: MascotActor | null = null;
  private dragStartClient = { x: 0, y: 0 };
  private dragMoved = 0;
  private lastDragWorld = { x: 0, z: 0, t: 0 };

  private activeSpeaker: MascotActor | null = null;
  private activeBubbleHideAt = 0;

  private width = 1280;
  private height = 720;
  private beatLevel = 0;
  private nightBlend = 0;
  private liveMouseX = 0.395;
  private liveMouseZ = 0.205;
  private visible = false;
  private booted = false;
  private glbLoaded = false;
  private deferParseUntil =
    typeof performance !== "undefined" ? performance.now() + 2250 : 0;
  private _pendingBuffer: ArrayBuffer | null = null;
  private _parseTimer = 0;
  private _disposed = false;
  private cb: MascotStageCallbacks;

  private modifiers: XpMascotModifiers = {
    fatfishScale: 1.0,
    gravityScale: 1.0,
    raveMode: false,
  };

  private readonly dayTint = new THREE.Color(0.90, 0.89, 0.86);
  private readonly nightTint = new THREE.Color(0.50, 0.47, 0.54);
  private readonly workTint = new THREE.Color();

  private disposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
  } = { geos: [this.bubbleGeo], mats: [this.bubbleMat] };

  constructor(_unusedCanvas: HTMLCanvasElement, callbacks: MascotStageCallbacks) {
    this.cb = callbacks;
    this.stageRoot.name = "DeskWalkingAiDolls";
    this.bubbleMat.blending = THREE.CustomBlending;
    this.bubbleMat.blendEquation = THREE.AddEquation;
    this.bubbleMat.blendSrc = THREE.SrcAlphaFactor;
    this.bubbleMat.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.bubbleMat.blendSrcAlpha = THREE.ZeroFactor;
    this.bubbleMat.blendDstAlpha = THREE.OneFactor;

    this._setupActorSlots();
    this._loadVroidAnimeGirlsGlb();
    this._bindGlobalPointer();
    if (typeof window !== "undefined") {
      this.resize(window.innerWidth, window.innerHeight);
    }
  }

  setBeatLevel(level: number): void {
    this.beatLevel = level;
  }

  setNightBlend(blend: number): void {
    this.nightBlend = blend;
  }

  setLiveMousePos(x: number, z: number): void {
    this.liveMouseX = x;
    this.liveMouseZ = z;
  }

  syncLayout(
    proj: MillenniumScreenProjection,
    _ledges: XpWindowLedge[],
  ): void {
    this.camera.fov = proj.camFov;
    this.camera.aspect = this.width / Math.max(1, this.height);
    this.camera.position.set(proj.camX, proj.camY, proj.camZ);
    this.camera.quaternion.set(
      proj.camQuat[0],
      proj.camQuat[1],
      proj.camQuat[2],
      proj.camQuat[3],
    );
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
    this.setNightBlend(proj.nightMode ? 1 : 0);
  }

  setVisible(vis: boolean): void {
    this.visible = vis;
    this.stageRoot.visible = vis;
    if (vis) {
      this.deferParseUntil = 0;
      this._scheduleOrRunGlbParse();
    }
    if (!vis && this.draggingActor) {
      this.draggingActor = null;
      if (typeof document !== "undefined") {
        document.body.style.cursor = "";
      }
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

  isDraggingOrHitAt(clientX: number, clientY: number): boolean {
    if (!this.visible || !this.booted || !this.glbLoaded) return false;
    if (this.draggingActor) return true;
    return this._pickActorAt(clientX, clientY) !== null;
  }

  private _regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.geos.push(g);
    return g;
  }

  private _regMat<T extends THREE.Material>(m: T): T {
    this.disposables.mats.push(m);
    return m;
  }

  private _makeShadowDisc(): THREE.Mesh {
    const geo = this._regGeo(new THREE.CircleGeometry(0.38, 24));
    geo.rotateX(-Math.PI / 2);
    const mat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0x1a120a,
        transparent: true,
        opacity: 0.30,
        depthWrite: false,
      }),
    );
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.SrcAlphaFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = THREE.ZeroFactor;
    mat.blendDstAlpha = THREE.OneFactor;
    const m = new THREE.Mesh(geo, mat);
    m.position.y = 0.004;
    return m;
  }

  private _setupActorSlots(): void {
    const defs: {
      id: MascotId;
      glbNodeName: string;
      nameZh: string;
      nameEn: string;
      accent: string;
      startWp: number;
      quotesZh: string[];
      quotesEn: string[];
    }[] = [
      {
        id: "fatfish",
        glbNodeName: "Girl_DeepSeek",
        nameZh: "DeepSeek娘 (大肥鱼女仆)",
        nameEn: "DeepSeek Maid",
        accent: "#1b68d6",
        startWp: 0, // Front-left of 3D keyboard
        quotesZh: [
          "刚盛了碗热米饭在桌边溜达，别拿鼠标突然拎我呀！",
          "三碗大白米饭管够！你看我身后的鲸鱼尾巴还在摇呢～",
          "直接敲键盘就能在上面记事本里打字，也可以拽着我们在桌上走。",
          "去屏幕里的「金山游侠V」改一下倍率，我能变成 1.9 倍超大号手办！",
        ],
        quotesEn: [
          "Master, DeepSeek Maid is patrolling your oak desk with a steaming bowl of white rice!",
          "Three bowls of white rice = full open-source reasoning power!",
          "Type on the 3D mechanical keyboard or drag any of us around the wooden desk!",
          "Open Kingsoft Ranger V on XP to scale me up to a 1.9x Jumbo Desk Figurine!",
        ],
      },
      {
        id: "claude",
        glbNodeName: "Girl_Claude",
        nameZh: "Claude娘 (傲娇大小姐)",
        nameEn: "Claude Ojou-sama",
        accent: "#c4562d",
        startWp: 9, // Left oak promenade beside keyboard
        quotesZh: [
          "这地方树荫挺凉快的，本小姐才勉强下来走两步✳",
          "老银框显示器配客制机械键盘，审美勉强算你过关啦。",
          "我在键盘边看着呢，打字可别敲错键。",
        ],
        quotesEn: [
          "Hmph! I only came down onto the honey-oak desk because the dappled leaf light is nice✳",
          "Setting a custom mechanical keyboard and 2004 LCD in a forest clearing passes my taste check!",
          "Don't make typos while I'm strolling around your keyboard!",
        ],
      },
      {
        id: "gpt",
        glbNodeName: "Girl_GPT",
        nameZh: "GPT娘 (银发白龙前辈)",
        nameEn: "Dragon-Senpai GPT",
        accent: "#0e8f6e",
        startWp: 3, // Front-right of 3D keyboard
        quotesZh: [
          "树林里吹着风真舒服，写累了就歇会儿喝口热茶吧～",
          "旁边的双铃闹钟、茶壶和老随身听，一下子就有 2004 年的感觉了。",
          "去千千静听或者 RealPlayer 切首歌，我们几个会跟着拍子跳舞哦！",
        ],
        quotesEn: [
          "This sunlit woodland breeze across the oak desk feels so warm on my dragon horns & wings~",
          "The mechanical keyboard, twin-bell clock, and steaming mug feel just like a 2004 summer afternoon!",
          "Switch tracks in TTPlayer or RealPlayer and we'll dance right here on the desk!",
        ],
      },
      {
        id: "gemini",
        glbNodeName: "Girl_Gemini",
        nameZh: "Gemini娘 (双子星少女)",
        nameEn: "Gemini Stargazer",
        accent: "#3f5ce0",
        startWp: 6, // Rear-right oak space near alarm clock & keyboard
        quotesZh: [
          "点显示器银色外框或者右上角「树林全景」，就能拉远看整张木桌！",
          "点屏幕里的 ACDSee 5.0 能换老壁纸，我的电脑 D 盘里还装了老游戏。",
        ],
        quotesEn: [
          "Gemini synced✦ Click the silver bezel or 'Forest Vista' top-right to survey the whole desk & meadow!",
          "Double-click ACDSee 5.0 on XP to cycle 2004 wallpapers, or check D:\\ for a hidden surprise!",
        ],
      },
    ];

    defs.forEach((d, idx) => {
      const wp = DESK_WAYPOINTS[d.startWp] ?? DESK_WAYPOINTS[0];
      const root = new THREE.Group();
      root.visible = false;
      const shadow = this._makeShadowDisc();
      const modelGroup = new THREE.Group();
      root.add(shadow, modelGroup);
      this.stageRoot.add(root);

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
        charMats: [],
        deskX: wp.x,
        deskZ: wp.z,
        jumpY: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        grounded: true,
        waypointIdx: d.startWp,
        prevWaypointIdx: -1,
        state: "hidden",
        stateTimer: 0.8 + idx * 0.65,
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
    const bowlGroup = new THREE.Group();
    const bowlMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0x265ec2 }),
    );
    const rimMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xf4f8ff }),
    );
    const riceMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xf8f6f0 }),
    );

    const bowl = new THREE.Mesh(
      this._regGeo(new THREE.CylinderGeometry(0.068, 0.036, 0.052, 16)),
      bowlMat,
    );
    const rim = new THREE.Mesh(
      this._regGeo(new THREE.TorusGeometry(0.067, 0.006, 8, 18)),
      rimMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.025;

    const rice = new THREE.Mesh(
      this._regGeo(
        new THREE.SphereGeometry(0.062, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      ),
      riceMat,
    );
    rice.position.y = 0.020;

    bowlGroup.add(bowl, rim, rice);
    bowlGroup.position.set(-0.04, 0.02, -0.04);
    handBone.add(bowlGroup);
  }

  private _loadVroidAnimeGirlsGlb(): void {
    if (typeof window === "undefined") return;
    const fileLoader = new THREE.FileLoader();
    fileLoader.setResponseType("arraybuffer");
    fileLoader.load(
      XP_ANIME_GIRLS_GLB_URL,
      (data) => {
        if (this._disposed) return;
        this._pendingBuffer = data as ArrayBuffer;
        this._scheduleOrRunGlbParse();
      },
      undefined,
      (err) => {
        console.warn("Failed to load xp_anime_girls.glb", err);
      },
    );
  }

  private _scheduleOrRunGlbParse(): void {
    if (this._disposed || !this._pendingBuffer) return;
    const now = typeof performance !== "undefined" ? performance.now() : 99999;
    if (!this.visible && now < this.deferParseUntil) {
      clearTimeout(this._parseTimer);
      this._parseTimer = window.setTimeout(
        () => this._scheduleOrRunGlbParse(),
        Math.max(16, Math.ceil(this.deferParseUntil - now)),
      );
      return;
    }
    const buf = this._pendingBuffer;
    this._pendingBuffer = null;
    clearTimeout(this._parseTimer);
    this._parseTimer = 0;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const basePath = XP_ANIME_GIRLS_GLB_URL.slice(
      0,
      XP_ANIME_GIRLS_GLB_URL.lastIndexOf("/") + 1,
    );
    loader.parse(
      buf,
      basePath,
      (gltf) => {
        if (this._disposed) return;
        for (const actor of this.actors) {
          const girlNode = gltf.scene.getObjectByName(actor.glbNodeName);
          if (!girlNode) continue;

          girlNode.position.set(0, 0, 0);
          girlNode.rotation.set(0, 0, 0);
          girlNode.scale.setScalar(0.95);

          const bones: VroidBoneRefs = {};
          const faceMorphs: FaceMorphRefs[] = [];
          const charMats: THREE.MeshBasicMaterial[] = [];
          let hasRiceBowl = false;

          girlNode.traverse((obj) => {
            obj.frustumCulled = false;
            const n = obj.name;
            if (n.toLowerCase().includes("bowl") || n.toLowerCase().includes("rice")) {
              hasRiceBowl = true;
            }
            if (n.startsWith("AI_Hips") || n.startsWith("J_Bip_C_Hips")) bones.hips = obj;
            else if (n.startsWith("AI_Spine") || n.startsWith("J_Bip_C_Spine")) bones.spine = obj;
            else if (n.startsWith("J_Bip_C_Chest")) bones.chest = obj;
            else if (n.startsWith("AI_Head") || n.startsWith("J_Bip_C_Head")) bones.head = obj;
            else if (n.startsWith("AI_Arm_L") || n.startsWith("J_Bip_L_UpperArm")) bones.lUpperArm = obj;
            else if (n.startsWith("AI_Arm_R") || n.startsWith("J_Bip_R_UpperArm")) bones.rUpperArm = obj;
            else if (n.startsWith("J_Bip_L_LowerArm")) bones.lLowerArm = obj;
            else if (n.startsWith("J_Bip_R_LowerArm")) bones.rLowerArm = obj;
            else if (n.startsWith("J_Bip_L_Hand")) bones.lHand = obj;
            else if (n.startsWith("J_Bip_R_Hand")) bones.rHand = obj;
            else if (n.startsWith("AI_Leg_L") || n.startsWith("J_Bip_L_UpperLeg")) bones.lUpperLeg = obj;
            else if (n.startsWith("AI_Leg_R") || n.startsWith("J_Bip_R_UpperLeg")) bones.rUpperLeg = obj;
            else if (n.startsWith("J_Bip_L_LowerLeg")) bones.lLowerLeg = obj;
            else if (n.startsWith("J_Bip_R_LowerLeg")) bones.rLowerLeg = obj;
            else if (n.includes("DS_WhaleTail")) bones.whaleTail = obj;
            else if (n.includes("GPT_Wing_L")) bones.wingL = obj;
            else if (n.includes("GPT_Wing_R")) bones.wingR = obj;
            else if (n.includes("GPT_DragonTail")) bones.dragonTail = obj;
            else if (n.includes("GPT_DragonWings")) bones.dragonWings = obj;
            else if (n.includes("GEM_Twintail_L")) bones.twinL = obj;
            else if (n.includes("GEM_Twintail_R")) bones.twinR = obj;

            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
              mats.forEach((m) => {
                m.side = THREE.DoubleSide;
                if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
                  const bm = m as THREE.MeshBasicMaterial;
                  bm.fog = false;
                  bm.color.copy(this.dayTint);
                  charMats.push(bm);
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

          if (actor.id === "fatfish" && !hasRiceBowl && bones.lHand) {
            this._attachSteamingRiceBowlToHand(bones.lHand);
          }

          if (bones.hips) {
            bones.hipsRestY = bones.hips.position.y;
          }

          actor.vrmRoot = girlNode;
          actor.bones = bones;
          actor.faceMorphs = faceMorphs;
          actor.charMats = charMats;
          actor.modelGroup.add(girlNode);
        }
        this.glbLoaded = true;
      },
      (err) => {
        console.warn("Failed to parse xp_anime_girls.glb", err);
      },
    );
  }

  // ==========================================================================
  // Boot Hop-Onto-Desk Choreography, Summoning & Direct Interaction
  // ==========================================================================

  private _chooseNextWaypoint(a: MascotActor): number {
    const cur = DESK_WAYPOINTS[a.waypointIdx] ?? DESK_WAYPOINTS[0];
    const candidates = cur.adj.filter((idx) => idx !== a.prevWaypointIdx);
    const pool = candidates.length > 0 ? candidates : cur.adj;
    // Prefer waypoints not currently targeted by another doll so they spread gracefully around the desk!
    const untaken = pool.filter(
      (idx) => !this.actors.some((other) => other !== a && other.waypointIdx === idx),
    );
    const pickFrom = untaken.length > 0 ? untaken : pool;
    return pickFrom[Math.floor(Math.random() * pickFrom.length)] ?? 0;
  }

  triggerBootPopOut(force = false): void {
    if (this.booted && !force) return;
    this.booted = true;

    const bootWaypoints = [0, 9, 2, 5];
    this.actors.forEach((a, idx) => {
      const wpIdx = bootWaypoints[idx] ?? idx;
      const wp = DESK_WAYPOINTS[wpIdx] ?? DESK_WAYPOINTS[0];
      a.root.visible = true;
      a.deskX = wp.x;
      a.deskZ = wp.z;
      a.jumpY = 0.14 + idx * 0.03;
      a.vx = 0;
      a.vz = 0;
      a.vy = 0.12;
      a.grounded = false;
      a.prevWaypointIdx = wpIdx;
      a.waypointIdx = wpIdx;
      a.waypointIdx = this._chooseNextWaypoint(a);
      a.state = "popping";
      a.scalePop = 0.15;
      a.reactTimer = 1.4;
      a.talkTimer = 1.4;
      a.stateTimer = 1.2 + idx * 0.45;
      a.facingYaw = 0;
      a.targetYaw = 0;
    });

    this.cb.onPokeSfx("fatfish", "summon");

    setTimeout(() => {
      if (!this.visible) return;
      const maid = this.actors[0];
      this._speakFromActor(
        maid,
        "下午好！刚盛了碗热米饭过来，直接敲键盘就能在上面的记事本里打字～",
        "Afternoon! Grabbed a fresh bowl of rice—just type on your keyboard to write in Notepad!",
      );
    }, 650);
  }

  summonOrCelebrateAll(): void {
    this.booted = true;
    this.cb.onPokeSfx("gemini", "summon");
    const gatherSpots = [0, 1, 2, 3];
    this.actors.forEach((a, idx) => {
      a.root.visible = true;
      if (a.state === "hidden") {
        const wp = DESK_WAYPOINTS[gatherSpots[idx] ?? 0];
        a.deskX = wp.x;
        a.deskZ = wp.z;
        a.scalePop = 0.2;
      }
      a.vy = 0.46 + (idx % 2) * 0.08;
      a.grounded = false;
      a.state = "dance";
      a.stateTimer = 3.8;
      a.reactTimer = 2.4;
      a.talkTimer = 1.8;
      this._spawnBubbleBurst(a, 7);
    });

    const speaker = this.actors[Math.floor(Math.random() * this.actors.length)];
    this._speakFromActor(
      speaker,
      "全员集合啦！点播放器切首歌，我们几个给你跳段舞～",
      "Everyone's here! Switch tracks in the player and we'll dance along!",
    );
  }

  pokeMascotById(id: MascotId, customZh?: string, customEn?: string): void {
    const a = this.actors.find((x) => x.id === id);
    if (!a) return;
    a.root.visible = true;
    if (a.state === "hidden") {
      const wp = DESK_WAYPOINTS[1];
      a.deskX = wp.x;
      a.deskZ = wp.z;
      a.scalePop = 1;
    }
    a.vy = 0.42;
    a.grounded = false;
    a.reactTimer = 2.2;
    a.talkTimer = 2.2;
    a.state = "dance";
    a.stateTimer = 2.8;
    a.targetYaw = Math.atan2(
      this.camera.position.x - a.deskX,
      this.camera.position.z - a.deskZ,
    );
    this._spawnBubbleBurst(a, a.id === "fatfish" ? 10 : 6);
    this.cb.onPokeSfx(a.id, "poke");

    const qIdx = Math.floor(Math.random() * a.quotesZh.length);
    const textZh = customZh ?? a.quotesZh[qIdx];
    const textEn = customEn ?? a.quotesEn[qIdx % a.quotesEn.length];
    this._speakFromActor(a, textZh, textEn);
  }

  private _actorScale(a: MascotActor): number {
    const mult = a.id === "fatfish" ? this.modifiers.fatfishScale : 1.0;
    return FIGURINE_BASE_SCALE * mult;
  }

  private _projectHeadToScreen(a: MascotActor): {
    x: number;
    y: number;
    behind: boolean;
  } {
    const sc = this._actorScale(a) * a.scalePop;
    const headY = DESK_SURFACE_Y + a.jumpY + sc * FIGURINE_RAW_HEIGHT * 1.05;
    this.projTmp.set(a.deskX, headY, a.deskZ).project(this.camera);
    const behind =
      this.projTmp.z > 1.0 ||
      !Number.isFinite(this.projTmp.x) ||
      !Number.isFinite(this.projTmp.y);
    return {
      x: (this.projTmp.x * 0.5 + 0.5) * this.width,
      y: (-this.projTmp.y * 0.5 + 0.5) * this.height,
      behind,
    };
  }

  private _speakFromActor(
    a: MascotActor,
    textZh: string,
    textEn: string,
  ): void {
    a.talkTimer = Math.max(a.talkTimer, 2.4);
    this.activeSpeaker = a;
    this.activeBubbleHideAt = performance.now() + 4400;
    const pt = this._projectHeadToScreen(a);
    this.cb.onSpeech({
      id: a.id,
      nameZh: a.nameZh,
      nameEn: a.nameEn,
      accent: a.accent,
      textZh,
      textEn,
      screenX: pt.x,
      screenY: pt.y,
      behindCamera: pt.behind,
    });
  }

  private _spawnBubbleBurst(a: MascotActor, count: number): void {
    const sc = this._actorScale(a);
    const h = sc * FIGURINE_RAW_HEIGHT;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.bubbleGeo, this.bubbleMat);
      const rad = 0.0045 + Math.random() * 0.0075;
      m.scale.setScalar(rad);
      m.position.set(
        a.deskX + (Math.random() - 0.5) * 0.075,
        DESK_SURFACE_Y + a.jumpY + h * (0.45 + Math.random() * 0.55),
        a.deskZ + (Math.random() - 0.5) * 0.075,
      );
      this.stageRoot.add(m);
      this.bubbles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 0.14,
        vy: 0.11 + Math.random() * 0.16,
        vz: (Math.random() - 0.5) * 0.14,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.75,
      });
    }
  }

  // ==========================================================================
  // 3D Desk Obstacle SDF Solver (Zero Clipping into Keyboard, Monitor or Props!)
  // ==========================================================================

  private _pushOutBox(
    p: { x: number; z: number },
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
  ): boolean {
    if (p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ) {
      const dLeft = p.x - minX;
      const dRight = maxX - p.x;
      const dBack = p.z - minZ;
      const dFront = maxZ - p.z;
      const m = Math.min(dLeft, dRight, dBack, dFront);
      if (m === dLeft) p.x = minX;
      else if (m === dRight) p.x = maxX;
      else if (m === dBack) p.z = minZ;
      else p.z = maxZ;
      return true;
    }
    return false;
  }

  private _pushOutEllipse(
    p: { x: number; z: number },
    cx: number,
    cz: number,
    rx: number,
    rz: number,
  ): boolean {
    const dx = (p.x - cx) / rx;
    const dz = (p.z - cz) / rz;
    const d = Math.hypot(dx, dz);
    if (d < 1.0) {
      if (d < 1e-4) {
        p.z = cz + rz;
      } else {
        p.x = cx + (dx / d) * rx;
        p.z = cz + (dz / d) * rz;
      }
      return true;
    }
    return false;
  }

  private _constrainToWalkableDesk(p: { x: number; z: number }): boolean {
    let hit = false;
    // 1. Clamp strictly inside visible wooden desk top edges
    const clampedX = THREE.MathUtils.clamp(p.x, -0.56, 0.52);
    const clampedZ = THREE.MathUtils.clamp(p.z, -0.055, 0.365);
    if (clampedX !== p.x || clampedZ !== p.z) {
      p.x = clampedX;
      p.z = clampedZ;
      hit = true;
    }

    // 2. 3D Mechanical Keyboard (`SwitchLabKeyboard3D` at (-0.04, 0.205), 0.41m × 0.18m + 3.2cm doll skirt margin)
    if (this._pushOutBox(p, -0.278, 0.198, 0.088, 0.314)) hit = true;

    // 3. HP Monitor Stand Base (`(0.0, -0.19)`, rx=0.23, rz=0.165)
    if (this._pushOutEllipse(p, 0.0, -0.19, 0.235, 0.170)) hit = true;

    // 4. Right Twin-Bell Alarm Clock (`(0.26, -0.08)`, r=0.09)
    if (this._pushOutEllipse(p, 0.26, -0.08, 0.092, 0.092)) hit = true;

    // 5. Right Mousepad & Live Moving 3D Optical Mouse
    if (this._pushOutBox(p, 0.275, 0.545, 0.080, 0.322)) hit = true;
    if (this._pushOutEllipse(p, this.liveMouseX, this.liveMouseZ, 0.064, 0.090)) {
      hit = true;
    }

    // 6. Left Framed Photo (`X in [-0.56, -0.37], Z in [-0.36, -0.09]`)
    if (this._pushOutBox(p, -0.58, -0.365, -0.36, -0.085)) hit = true;

    // Re-clamp outer boundary after obstacle push
    p.x = THREE.MathUtils.clamp(p.x, -0.56, 0.52);
    p.z = THREE.MathUtils.clamp(p.z, -0.055, 0.365);
    return hit;
  }

  // ==========================================================================
  // 3D Raycast Picking & Drag-Across-Wooden-Desk Interaction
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
    if (typeof window === "undefined") return;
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
    const target = e.target as HTMLElement | null;
    if (target?.closest(".palace-top-right, #project-entry, dialog")) return;

    const hit = this._pickActorAt(e.clientX, e.clientY);
    if (!hit) return;

    e.stopPropagation();
    e.preventDefault();

    this.draggingActor = hit;
    hit.state = "drag";
    hit.grounded = false;
    hit.jumpY = Math.max(hit.jumpY, 0.028);
    hit.vx = 0;
    hit.vy = 0;
    hit.vz = 0;
    this.dragStartClient = { x: e.clientX, y: e.clientY };
    this.dragMoved = 0;
    this.lastDragWorld = { x: hit.deskX, z: hit.deskZ, t: performance.now() };
    document.body.style.cursor = "grabbing";
    this.cb.onPokeSfx(hit.id, "poke");
  };

  private _onPointerMove = (e: PointerEvent): void => {
    if (!this.visible || !this.draggingActor) return;

    const dx = e.clientX - this.dragStartClient.x;
    const dy = e.clientY - this.dragStartClient.y;
    this.dragMoved = Math.hypot(dx, dy);

    this.ndc.set(
      (e.clientX / Math.max(1, this.width)) * 2 - 1,
      -(e.clientY / Math.max(1, this.height)) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.deskDragPlane, this.dragHitPt)) {
      const nextPt = { x: this.dragHitPt.x, z: this.dragHitPt.z };
      this._constrainToWalkableDesk(nextPt);

      const now = performance.now();
      const dt = Math.max(0.008, (now - this.lastDragWorld.t) * 0.001);
      this.draggingActor.vx = THREE.MathUtils.clamp(
        (nextPt.x - this.lastDragWorld.x) / dt,
        -0.8,
        0.8,
      );
      this.draggingActor.vz = THREE.MathUtils.clamp(
        (nextPt.z - this.lastDragWorld.z) / dt,
        -0.8,
        0.8,
      );
      this.draggingActor.deskX = nextPt.x;
      this.draggingActor.deskZ = nextPt.z;
      this.draggingActor.jumpY = 0.032;
      this.lastDragWorld = { x: nextPt.x, z: nextPt.z, t: now };
    }
  };

  private _onPointerUp = (): void => {
    if (!this.draggingActor) return;
    const a = this.draggingActor;
    this.draggingActor = null;
    if (typeof document !== "undefined") {
      document.body.style.cursor = "";
    }

    if (this.dragMoved < 9) {
      this.pokeMascotById(a.id);
    } else {
      // Snap to nearest walkable waypoint so she resumes strolling smoothly from where you placed her!
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < DESK_WAYPOINTS.length; i++) {
        const d = Math.hypot(
          DESK_WAYPOINTS[i].x - a.deskX,
          DESK_WAYPOINTS[i].z - a.deskZ,
        );
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      a.prevWaypointIdx = bestIdx;
      a.waypointIdx = bestIdx;
      a.state = "walk";
      a.stateTimer = 3.2;
      a.vx *= 0.25;
      a.vz *= 0.25;
      this._spawnBubbleBurst(a, 5);
      this.cb.onPokeSfx(a.id, "land");
    }
  };

  // ==========================================================================
  // Resize, 3D Wooden-Desk Strolling Choreography & VRoid Skeletal Animation
  // ==========================================================================

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private _applyHumanoidPose(
    a: MascotActor,
    time: number,
    beatLevel: number,
  ): void {
    const b = a.bones;
    if (!a.vrmRoot) return;
    const t = time * 3.0 + a.phase;

    let lArmZ = -0.11;
    let rArmZ = 0.11;
    let lArmX = 0.0;
    let rArmX = 0.0;
    let lLegX = 0;
    let rLegX = 0;
    let lKneeX = 0;
    let rKneeX = 0;
    let spineZ = Math.sin(t * 0.7) * 0.025;
    let headZ = Math.sin(t * 0.65 + 0.6) * 0.045;
    let headX = Math.sin(t * 0.45) * 0.024;
    let hipsY = 0;

    if (a.state === "walk") {
      // Crisp, lively 3D figurine walking stride across the wooden tabletop!
      const w = time * 9.2 + a.phase;
      const stride = Math.sin(w);
      lLegX = stride * 0.34;
      rLegX = -stride * 0.34;
      lKneeX = Math.max(0, -stride) * 0.36;
      rKneeX = Math.max(0, stride) * 0.36;
      lArmX = -stride * 0.24;
      rArmX = stride * 0.24;
      hipsY = Math.abs(Math.cos(w)) * 0.032;
      spineZ = stride * 0.042;
      headZ = -stride * 0.035;
    } else if (a.state === "sit") {
      const swing = Math.sin(time * 3.0 + a.phase) * 0.10;
      hipsY = -0.16;
      lLegX = -0.42 + swing;
      rLegX = -0.42 - swing;
      lKneeX = 0.46;
      rKneeX = 0.46;
      headZ = Math.sin(time * 1.8 + a.phase) * 0.075;
    } else if (a.state === "dance" || this.modifiers.raveMode || a.reactTimer > 0) {
      const d = time * 8.4 + a.phase;
      const bounce = Math.abs(Math.sin(d));
      hipsY = bounce * (0.072 + beatLevel * 0.055);
      spineZ = Math.sin(d * 0.5) * 0.078;
      headZ = -Math.sin(d * 0.5) * 0.095;
      rArmZ = -0.34 - Math.sin(d) * 0.18;
      lArmZ = 0.26 + Math.sin(d) * 0.15;
      lLegX = Math.sin(d * 0.5) * 0.14;
      rLegX = -Math.sin(d * 0.5) * 0.14;
    } else if (a.state === "drag") {
      const flail = Math.sin(time * 15 + a.phase);
      rArmZ = -0.32 + flail * 0.16;
      lArmZ = 0.32 - flail * 0.16;
      lLegX = flail * 0.20;
      rLegX = -flail * 0.20;
    } else {
      const br = Math.sin(t);
      lArmZ = -0.11 + br * 0.025;
      rArmZ = 0.11 - br * 0.025;
    }

    if (b.hips) {
      b.hips.position.y = (b.hipsRestY ?? 0.76) + hipsY;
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
    if (b.lUpperLeg) {
      b.lUpperLeg.rotation.set(lLegX, 0, 0);
    }
    if (b.rUpperLeg) {
      b.rUpperLeg.rotation.set(rLegX, 0, 0);
    }
    if (b.lLowerLeg) {
      b.lLowerLeg.rotation.set(lKneeX, 0, 0);
    }
    if (b.rLowerLeg) {
      b.rLowerLeg.rotation.set(rKneeX, 0, 0);
    }

    // Secondary whale-tail wag, dragon-wing flutter & twin-tail bounce!
    if (b.whaleTail) {
      b.whaleTail.rotation.y = Math.sin(time * 5.6 + a.phase) * 0.26;
      b.whaleTail.rotation.x = Math.cos(time * 2.8 + a.phase) * 0.06;
    }
    if (b.wingL) {
      b.wingL.rotation.y = -Math.sin(time * 4.4 + a.phase) * 0.17;
    }
    if (b.wingR) {
      b.wingR.rotation.y = Math.sin(time * 4.4 + a.phase) * 0.17;
    }
    if (b.twinL) {
      b.twinL.rotation.z = Math.sin(time * 5.0 + a.phase) * 0.08;
    }
    if (b.twinR) {
      b.twinR.rotation.z = -Math.sin(time * 5.0 + a.phase) * 0.08;
    }

    // Facial Morphs (Eyelash Blink + ^ ^ Joy Smile + Talking Mouth!)
    const happyWeight =
      a.reactTimer > 0 || a.state === "dance" || this.modifiers.raveMode
        ? 0.92
        : 0.0;
    const blinkWeight = happyWeight > 0.5 ? 0 : a.blinkDuration > 0 ? 1.0 : 0.0;
    const mouthWeight =
      a.talkTimer > 0
        ? 0.25 + 0.55 * Math.abs(Math.sin(time * 13.5 + a.phase))
        : happyWeight > 0.5
          ? 0.26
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

  private _lerpAngle(cur: number, target: number, alpha: number): number {
    let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * alpha;
  }

  updateAndRender(time: number, rawDt: number): void {
    if (!this.visible) return;
    const beatLevel = this.beatLevel;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const gravity = 2.15 * Math.max(0.12, this.modifiers.gravityScale);

    // Harmonize character brightness smoothly between sunlit oak day and warm desk-lamp night
    this.workTint.copy(this.dayTint).lerp(this.nightTint, this.nightBlend);

    for (const a of this.actors) {
      if (a.state === "hidden" || !a.root.visible) continue;

      for (let m = 0; m < a.charMats.length; m++) {
        a.charMats[m].color.copy(this.workTint);
      }

      a.scalePop = THREE.MathUtils.lerp(
        a.scalePop,
        1.0,
        1 - Math.exp(-dt * 10),
      );
      if (a.reactTimer > 0) a.reactTimer = Math.max(0, a.reactTimer - dt);
      if (a.talkTimer > 0) a.talkTimer = Math.max(0, a.talkTimer - dt);

      a.blinkTimer -= dt;
      if (a.blinkTimer <= 0) {
        a.blinkDuration = 0.13;
        a.blinkTimer = 2.4 + Math.random() * 2.8;
      }
      if (a.blinkDuration > 0) {
        a.blinkDuration = Math.max(0, a.blinkDuration - dt);
      }

      if (a.state !== "drag") {
        // Vertical hop physics above DESK_SURFACE_Y
        if (!a.grounded || a.jumpY > 0 || a.vy !== 0) {
          a.vy -= gravity * dt;
          a.jumpY += a.vy * dt;
          if (a.jumpY <= 0) {
            a.jumpY = 0;
            if (Math.abs(a.vy) > 0.22) {
              a.vy = -a.vy * 0.22;
            } else {
              a.vy = 0;
              a.grounded = true;
            }
          }
        }

        if (a.state === "popping" && a.grounded) {
          a.state = "walk";
          a.stateTimer = 3.5 + Math.random() * 2.5;
        }

        if (a.grounded) {
          a.stateTimer -= dt;
          if (this.modifiers.raveMode) {
            a.state = "dance";
          } else if (a.stateTimer <= 0) {
            // Keep the dolls predominantly walking around the wooden desk (~76% walk, ~14% brief look/wave, ~10% cute hop!)
            const roll = Math.random();
            if (roll < 0.78) {
              a.state = "walk";
              a.stateTimer = 3.6 + Math.random() * 3.4;
            } else if (roll < 0.91) {
              a.state = "idle";
              a.vx = 0;
              a.vz = 0;
              a.stateTimer = 1.3 + Math.random() * 1.4;
            } else {
              a.vy = 0.34;
              a.grounded = false;
              a.state = "dance";
              a.stateTimer = 1.8;
            }
          }

          if (a.state === "walk") {
            const wp = DESK_WAYPOINTS[a.waypointIdx] ?? DESK_WAYPOINTS[0];
            const dx = wp.x - a.deskX;
            const dz = wp.z - a.deskZ;
            const dist = Math.hypot(dx, dz);

            if (dist < 0.026) {
              const arrivedIdx = a.waypointIdx;
              a.prevWaypointIdx = arrivedIdx;
              a.waypointIdx = this._chooseNextWaypoint(a);
            } else {
              const walkSpeed = 0.088; // meters/sec across the 1.6m oak desk
              const desiredVx = (dx / dist) * walkSpeed;
              const desiredVz = (dz / dist) * walkSpeed;
              const steer = 1 - Math.exp(-dt * 8.5);
              a.vx = THREE.MathUtils.lerp(a.vx, desiredVx, steer);
              a.vz = THREE.MathUtils.lerp(a.vz, desiredVz, steer);
              a.deskX += a.vx * dt;
              a.deskZ += a.vz * dt;
            }
          } else {
            a.vx *= Math.exp(-dt * 9);
            a.vz *= Math.exp(-dt * 9);
            a.deskX += a.vx * dt;
            a.deskZ += a.vz * dt;
          }
        }

        const pt = { x: a.deskX, z: a.deskZ };
        if (this._constrainToWalkableDesk(pt)) {
          a.deskX = pt.x;
          a.deskZ = pt.z;
        }
      }

      // Smooth 360° 3D facing yaw: face walking velocity vector when strolling, or turn toward viewer when pausing/dancing!
      const speedSq = a.vx * a.vx + a.vz * a.vz;
      if (a.state === "walk" && speedSq > 0.00015) {
        a.targetYaw = Math.atan2(a.vx, a.vz);
      } else {
        const camYaw = Math.atan2(
          this.camera.position.x - a.deskX,
          this.camera.position.z - a.deskZ,
        );
        a.targetYaw = camYaw + Math.sin(time * 0.9 + a.phase) * 0.16;
      }
      a.facingYaw = this._lerpAngle(
        a.facingYaw,
        a.targetYaw,
        1 - Math.exp(-dt * 9.5),
      );

      this._applyHumanoidPose(a, time, beatLevel);
    }

    // Pairwise 2D `(X, Z)` repulsion on the wooden desk so dolls walk gracefully around each other!
    const minSep = 0.105;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.state === "hidden" || a.state === "drag" || !a.root.visible) continue;
      for (let j = i + 1; j < this.actors.length; j++) {
        const b = this.actors[j];
        if (b.state === "hidden" || b.state === "drag" || !b.root.visible) continue;
        const dx = b.deskX - a.deskX;
        const dz = b.deskZ - a.deskZ;
        const dist = Math.hypot(dx, dz);
        if (dist < minSep) {
          const nx = dist > 1e-4 ? dx / dist : 1;
          const nz = dist > 1e-4 ? dz / dist : 0;
          const push = (minSep - dist) * 0.5 * Math.min(1, dt * 14);
          const pa = { x: a.deskX - nx * push, z: a.deskZ - nz * push };
          const pb = { x: b.deskX + nx * push, z: b.deskZ + nz * push };
          this._constrainToWalkableDesk(pa);
          this._constrainToWalkableDesk(pb);
          a.deskX = pa.x;
          a.deskZ = pa.z;
          b.deskX = pb.x;
          b.deskZ = pb.z;
        }
      }
    }

    // Apply final 3D world transforms on the wooden desk surface
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.state === "hidden" || !a.root.visible) continue;
      const sc = this._actorScale(a) * a.scalePop;

      a.root.position.set(a.deskX, DESK_SURFACE_Y + a.jumpY, a.deskZ);
      a.root.scale.setScalar(sc);
      a.modelGroup.rotation.set(0, a.facingYaw, 0);

      // Keep contact shadow pinned to the oak wood surface (`y = DESK_SURFACE_Y + 0.4mm`) even during hops!
      a.shadowDisc.position.y = (-a.jumpY + 0.0004) / Math.max(0.01, sc);
      const hopFade = Math.max(0.32, 1.0 - a.jumpY * 3.8);
      a.shadowDisc.scale.setScalar(hopFade);
    }

    // Update 3D soap/rice-steam bubbles rising above the desk
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.stageRoot.remove(b.mesh);
        this.bubbles.splice(i, 1);
        continue;
      }
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      const fade = 1 - b.life / b.maxLife;
      b.mesh.scale.multiplyScalar(1 + dt * 0.3);
      b.mesh.visible = fade > 0.04;
    }

    // Keep active speech bubble tracking its walking 3D doll smoothly across the desk (with screen-avoidance)!
    if (
      this.activeSpeaker &&
      this.activeSpeaker.root.visible &&
      performance.now() < this.activeBubbleHideAt
    ) {
      const pt = this._projectHeadToScreen(this.activeSpeaker);
      this.cb.onSpeechMove?.(pt.x, pt.y, pt.behind);
    }
  }

  dispose(): void {
    this._disposed = true;
    this._pendingBuffer = null;
    clearTimeout(this._parseTimer);
    if (typeof window !== "undefined") {
      window.removeEventListener("pointerdown", this._onPointerDown, {
        capture: true,
      });
      window.removeEventListener("pointermove", this._onPointerMove);
      window.removeEventListener("pointerup", this._onPointerUp);
      window.removeEventListener("pointercancel", this._onPointerUp);
    }
    if (typeof document !== "undefined") {
      document.body.style.cursor = "";
    }

    for (const b of this.bubbles) {
      this.stageRoot.remove(b.mesh);
    }
    this.bubbles.length = 0;
    this.stageRoot.removeFromParent();

    this.disposables.geos.forEach((g) => g.dispose());
    this.disposables.mats.forEach((m) => m.dispose());
  }
}
