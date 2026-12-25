import * as THREE from "three";
import { elevation, locations } from "./terrain";
import { InkComposer, createInkMaterial } from "./illustration";
import { PigmentParticles } from "./particles";
import { createLandmarks } from "./landmarks";
import { createCity } from "./city";
import type { WildernessStage, SaoGameSnapshot, SaoSfxCue } from "./wilderness";
import type { XpMascotStage3D } from "./xp-mascots-3d";
import type { WildernessStage as SaoRaidStage } from "./sao-raid-stage";
import { cameraEase, frameSeconds, journeyWash, smooth } from "./motion";
import { Lamplight } from "./lighting";
import { ChapterDirector } from "./choreography";

export type PaletteMode = "morning" | "twilight" | "blueprint";
export type RealmMode = "city" | "celestial";

export interface WorldOptions {
  onSelect: (index: number) => void;
  onRealmChange: (realm: RealmMode, index: number) => void;
  onHover: (index: number) => void;
  onReady: () => void;
  onFailure: () => void;
  onCamera: (x: number, z: number, progress: number) => void;
  onAction: (chapter: number, playing: boolean) => void;
  onWildernessReady?: (loaded: boolean) => void;
  onWildernessProgress?: (fraction: number) => void;
  onWildernessWalk?: (walk: number) => void;
  onWildernessInteract?: (notice: { zh: string; en: string }) => void;
  onSwordMenu?: () => void;
  onSaoState?: (snapshot: SaoGameSnapshot) => void;
  onSaoSfx?: (cue: SaoSfxCue) => void;
  pins: HTMLElement[];
  motion: boolean;
  effects: boolean;
  palette: PaletteMode;
  realm: RealmMode;
  initialChapter: number;
  initialPaused?: boolean;
}

export function createWorld(canvas: HTMLCanvasElement, options: WorldOptions) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    powerPreference: "high-performance",
  });
  const scene = new THREE.Scene(),
    highlightScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 250);
  const composer = new InkComposer(
    Math.min(2, renderer.capabilities.maxSamples),
  );
  const timeUniform = { value: 0 };
  const storyUniform = { value: new THREE.Vector2() };
  const focusUniform = { value: 0 };
  const mats = Array.from({ length: 15 }, (_, i) =>
    createInkMaterial(i, timeUniform),
  );
  mats.forEach((m) => {
    m.uniforms.uStory = storyUniform;
    m.uniforms.uFocus = focusUniform;
  });
  let pigments: PigmentParticles | undefined;
  if (renderer.extensions.has("EXT_color_buffer_float"))
    pigments = new PigmentParticles(composer.data.texture);

  // =========================================================================
  // Volume I: Hand-Drawn Miniature City ("人间城廓") — built immediately on
  // Volume I, or deferred off the critical path when booting directly into
  // `#wilderness` so Volume II reaches its first 3D frame without delay.
  // =========================================================================
  function groundedPlane(
    x: number,
    z: number,
    w: number,
    d: number,
    material: THREE.Material,
  ) {
    const geo = new THREE.PlaneGeometry(w, d, 12, 12);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, elevation(x, z) + 0.055, z);
    return mesh;
  }

  const director = new ChapterDirector(options.onAction);
  let cityBuilt = false;
  let city!: ReturnType<typeof createCity>;
  let stages!: ReturnType<typeof createLandmarks>;
  let cityLamplight!: Lamplight;
  let hitMeshes: THREE.Mesh[] = [];
  let highlights: THREE.Mesh[] = [];
  let birdGeo: THREE.BufferGeometry | undefined;
  let birdVertices!: Float32Array;
  let cityIdleTimer = 0;

  function ensureCityBuilt() {
    if (cityBuilt || disposed) return;
    cityBuilt = true;
    city = createCity(mats);
    scene.add(city.root);

    stages = createLandmarks(mats);
    const landmarks = stages.groups;
    cityLamplight = new Lamplight(
      composer.data.texture,
      stages.lightPools.flatMap((pools, index) =>
        pools.map((pool) => ({
          position: [
            pool.position[0] + locations[index].x,
            pool.position[1] + 0.16,
            pool.position[2] + locations[index].z,
          ] as [number, number, number],
          size: pool.size,
          coneHeight: pool.coneHeight,
          color: pool.color,
        })),
      ),
    );
    landmarks.forEach((g, index) => {
      const l = locations[index];
      g.position.set(l.x, elevation(l.x, l.z) + 0.16, l.z);
      scene.add(g);
    });

    hitMeshes = locations.map((l, index) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(7.8, 12, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      m.position.set(l.x, elevation(l.x, l.z) + 2.5, l.z);
      m.userData.index = index;
      scene.add(m);
      return m;
    });
    highlights = locations.map((l) => {
      const highMaterial = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const m = groundedPlane(l.x, l.z, 17, 15, highMaterial);
      highlightScene.add(m);
      return m;
    });

    birdGeo = new THREE.BufferGeometry();
    birdVertices = new Float32Array(9 * 18);
    birdGeo.setAttribute("position", new THREE.BufferAttribute(birdVertices, 3));
    const birds = new THREE.Mesh(birdGeo, mats[6]);
    birds.frustumCulled = false;
    scene.add(birds);

    cityLamplight.resize(width, height, cityDpr);
  }

  // =========================================================================
  // Volume II: defer combat geometry until the portal is approached.
  // =========================================================================
  let wilderness: WildernessStage | undefined;
  let wildernessPromise: Promise<WildernessStage | undefined> | undefined;
  let saoRaid: SaoRaidStage | undefined;
  let saoRaidPromise: Promise<SaoRaidStage | undefined> | undefined;
  let saoRaidActive = false;
  let arenaPaused = options.initialPaused ?? false,
    inspecting = false,
    reversed = false;
  let diveBootUntil =
    arenaPaused && typeof performance !== "undefined"
      ? performance.now() + 2080
      : 0;
  let diveWakeTimer = 0;
  function armDiveWakeTimer() {
    clearTimeout(diveWakeTimer);
    const waitMs = Math.max(
      24,
      Math.ceil(diveBootUntil - performance.now()) + 16,
    );
    diveWakeTimer = window.setTimeout(() => {
      diveWakeTimer = 0;
      if (!disposed) request();
    }, waitMs);
  }
  if (diveBootUntil > 0) armDiveWakeTimer();
  let order: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
  const touches = new Map<number, { start: number; dy: number }>();
  let twoFinger = false;
  let pendingOvercast = false;
  let pendingSaoOvercast = false;
  let pendingWalk = 0;
  let lastReportedWalk = -1;
  let prewarmTimer = 0;
  let pendingDeskMascots: XpMascotStage3D | null = null;
  let canvasPassThrough = false;
  let lastPointerClientX = -999;
  let lastPointerClientY = -999;

  function setCanvasPassThrough(pass: boolean) {
    if (canvasPassThrough !== pass) {
      canvasPassThrough = pass;
      canvas.style.pointerEvents = pass ? "none" : "auto";
    }
  }

  function activeCelestialStage(): WildernessStage | SaoRaidStage | undefined {
    return saoRaidActive ? saoRaid : wilderness;
  }

  function ensureSaoRaid(): Promise<SaoRaidStage | undefined> {
    if (disposed) return Promise.resolve(undefined);
    if (saoRaid) return Promise.resolve(saoRaid);
    if (saoRaidPromise) return saoRaidPromise;
    saoRaidPromise = import("./sao-raid-stage")
      .then(({ WildernessStage: RaidStage }) => {
        if (disposed) return undefined;
        const stage = new RaidStage(
          renderer.capabilities.maxSamples,
          () => {
            if (disposed) return;
            request();
          },
          (notice) => {
            if (disposed) return;
            options.onWildernessInteract?.(notice);
          },
        );
        stage.onSfx = (cue) => {
          if (!disposed && saoRaidActive) options.onSaoSfx?.(cue);
        };
        if (pendingSaoOvercast) stage.toggleMood();
        stage.suspendCombat(!saoRaidActive || arenaPaused, inspecting);
        stage.setSwordHand(reversed);
        stage.skillOrder = order;
        stage.resize(width, height, wildernessDpr);
        saoRaid = stage;
        request();
        return stage;
      })
      .catch((err) => {
        console.warn("Failed to load SaoRaidStage", err);
        saoRaidPromise = undefined;
        return undefined;
      });
    return saoRaidPromise;
  }

  function ensureActiveCelestialStage(): Promise<
    WildernessStage | SaoRaidStage | undefined
  > {
    return saoRaidActive ? ensureSaoRaid() : ensureWilderness();
  }

  function ensureWilderness(): Promise<WildernessStage | undefined> {
    if (disposed) return Promise.resolve(undefined);
    if (wilderness) return Promise.resolve(wilderness);
    if (wildernessPromise) return wildernessPromise;
    options.onWildernessReady?.(false);
    wildernessPromise = import("./wilderness")
      .then(({ WildernessStage }) => {
        if (disposed) return undefined;
        const stage = new WildernessStage(
          renderer.capabilities.maxSamples,
          () => {
            if (disposed) return;
            options.onWildernessProgress?.(1);
            options.onWildernessReady?.(true);
            request();
            if (!cityBuilt && !cityIdleTimer) {
              cityIdleTimer = window.setTimeout(() => {
                if (!disposed) ensureCityBuilt();
              }, 2400);
            }
          },
          (notice) => {
            if (disposed) return;
            options.onWildernessInteract?.(notice);
          },
          (fraction) => {
            if (disposed) return;
            options.onWildernessProgress?.(fraction);
          },
          arenaPaused && !inspecting,
        );
        stage.onWarmupStep = () => {
          if (!disposed) request();
        };
        stage.onSfx = (cue) => {
          if (!disposed && !saoRaidActive) options.onSaoSfx?.(cue);
        };
        if (pendingOvercast) stage.toggleMood();
        stage.suspendCombat(arenaPaused, inspecting);
        stage.setSwordHand(reversed);
        stage.skillOrder = order;
        if (pendingWalk > 0.01) stage.setWalkTarget(pendingWalk);
        if (pendingDeskMascots) stage.mountDeskMascots(pendingDeskMascots);
        stage.resize(width, height, wildernessDpr);
        wilderness = stage;
        if (stage.assetLoaded) {
          options.onWildernessReady?.(true);
        }
        request();
        return stage;
      })
      .catch((err) => {
        console.warn("Failed to load WildernessStage", err);
        wildernessPromise = undefined;
        return undefined;
      });
    return wildernessPromise;
  }

  // =========================================================================
  // Camera, Interaction & Cross-Realm Mist Portal State
  // =========================================================================
  const raycaster = new THREE.Raycaster(),
    pointer = new THREE.Vector2(),
    softPointer = new THREE.Vector2(),
    projected = new THREE.Vector3(),
    cursorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -4.5),
    worldCursor = new THREE.Vector3(999, 999, 999);
  function computeCityDpr(w: number, h: number): number {
    const rawDpr = Math.min(devicePixelRatio || 1, w < 700 ? 1.4 : 1.75);
    const budgetDpr = Math.sqrt(3_686_400 / Math.max(1, w * h));
    return Math.max(0.85, Math.min(rawDpr, budgetDpr));
  }
  function computeWildernessDpr(w: number, h: number): number {
    const rawDpr = Math.min(devicePixelRatio || 1, w < 700 ? 1.5 : 1.75);
    const maxPixels = 2_350_000;
    const budgetDpr = Math.sqrt(maxPixels / Math.max(1, w * h));
    return Math.max(0.75, Math.min(rawDpr, budgetDpr));
  }

  let width = innerWidth,
    height = innerHeight,
    cityDpr = computeCityDpr(width, height),
    wildernessDpr = computeWildernessDpr(width, height),
    dpr = options.realm === "celestial" ? wildernessDpr : cityDpr,
    pinsHiddenInCelestial = false,
    lastCursor = "",
    frame = 0,
    disposed = false,
    contextLost = false;
  let motion = options.motion,
    effects = options.effects,
    palette: PaletteMode = options.palette,
    realm: RealmMode = options.realm,
    renderedRealm: RealmMode = options.realm,
    portalProgress = 1,
    time = 0,
    last = performance.now(),
    reveal = 0,
    chapter =
      options.realm === "celestial"
        ? Math.max(0, options.initialChapter)
        : options.initialChapter,
    mapMode = false,
    detail = false,
    hover = -1,
    lastWheelStepAt = 0;
  let readySent = false,
    highlightIndex = -1,
    travelStrength = 0,
    fromWash = 0;
  let fromFov = camera.fov,
    toFov = camera.fov;
  let cameraProgress = 1,
    drag = false,
    downButton = 0,
    dragDistance = 0,
    startX = 0,
    startY = 0,
    lastX = 0,
    lastY = 0,
    isTouch = false,
    touchWalkedInDrag = false,
    orbit = 0,
    targetOrbit = 0,
    tilt = 0,
    targetTilt = 0,
    zoom = 1,
    targetZoom = 1;
  let frameTime = 0,
    frameSamples = 0,
    qualityChanges = 0;
  const position = new THREE.Vector3(56, 48, 82),
    look = new THREE.Vector3(0, 0, -2),
    fromPos = position.clone(),
    midPos = position.clone(),
    fromLook = look.clone(),
    toPos = position.clone(),
    toLook = look.clone(),
    flightCurve = new THREE.QuadraticBezierCurve3(
      fromPos.clone(),
      midPos.clone(),
      toPos.clone(),
    );

  function setDestination(wash = 0) {
    if (realm === "celestial") {
      orbit = targetOrbit = 0;
      tilt = targetTilt = 0;
      request();
      return;
    }
    const mobile = width < 700;
    fromFov = camera.fov;
    toFov = mobile && mapMode ? 62 : 42;
    fromWash = composer.material.uniforms.uTravel.value;
    travelStrength = wash;

    if (mapMode) {
      toPos.set(1, mobile ? 152 : 126, 9);
      toLook.set(0, 0, 2);
    } else if (chapter === -1) {
      // On narrow portrait phones, pull slightly back & lift look.y (+4.8) so the miniature city settles
      // gracefully into the open center-lower stage below the MHR editorial title with zero crowding!
      toPos.set(mobile ? 68 : 56, mobile ? 72 : 50, mobile ? 104 : 80);
      toLook.set(mobile ? -1.2 : -2, mobile ? 4.8 : 0, -2);
    } else {
      const l = locations[chapter],
        y = elevation(l.x, l.z);
      const offsets = [
        [15.5, 11.5, 22.5],
        [13.8, 10.8, 19.8],
        [13.8, 12.6, 19.8],
        [13.8, 11.6, 20.6],
      ][chapter];
      toPos.set(
        l.x + offsets[0] * (mobile ? 1.88 : 1),
        y + offsets[1] * (mobile ? 1.44 : 1),
        l.z + offsets[2] * (mobile ? 1.88 : 1),
      );
      toLook.set(l.x, y + (mobile ? 5.6 : 1.9), l.z);
      if (!mobile && !detail) {
        toLook.x -= 3.8;
        toLook.z += 1.8;
      }
      if (detail) {
        toPos.lerp(toLook, mobile ? -0.1 : 0.18);
        toLook.x += mobile ? 0 : 4.8;
        if (mobile) toLook.y -= 13;
      }
    }

    fromPos.copy(camera.position);
    if (motion) {
      fromPos.x -= softPointer.x * 0.42;
      fromPos.y -= softPointer.y * 0.24;
    }
    fromLook.copy(look);

    const delta = toPos.clone().sub(fromPos);
    const dist = delta.length();
    const lateral = new THREE.Vector3(-delta.z, 0, delta.x)
      .normalize()
      .multiplyScalar(Math.min(14, dist * 0.16));
    midPos.copy(fromPos).lerp(toPos, 0.5).add(lateral);
    midPos.y =
      Math.max(fromPos.y, toPos.y) + (mapMode ? 10 : Math.min(13, dist * 0.16));
    flightCurve.v0.copy(fromPos);
    flightCurve.v1.copy(midPos);
    flightCurve.v2.copy(toPos);

    cameraProgress = 0;
    orbit = targetOrbit = 0;
    tilt = targetTilt = 0;
    zoom = targetZoom = 1;
    request();
  }

  camera.position.copy(position);
  camera.lookAt(look);

  function syncActiveDpr() {
    const targetDpr = renderedRealm === "celestial" ? wildernessDpr : cityDpr;
    if (Math.abs(dpr - targetDpr) > 0.001) {
      dpr = targetDpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    }
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    cityDpr = computeCityDpr(width, height);
    wildernessDpr = computeWildernessDpr(width, height);
    dpr = renderedRealm === "celestial" ? wildernessDpr : cityDpr;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.resize(width, height, cityDpr);
    pigments?.resize(width, height, cityDpr);
    if (cityBuilt) cityLamplight.resize(width, height, cityDpr);
    wilderness?.resize(width, height, wildernessDpr);
    saoRaid?.resize(width, height, wildernessDpr);
    if (realm === "city") setDestination();
    request();
  }

  function select(index: number) {
    if (realm === "celestial") {
      orbit = targetOrbit = 0;
      tilt = targetTilt = 0;
      request();
      return;
    }
    chapter = index;
    if (index >= 3) void ensureWilderness();
    director.visit(index, motion);
    mapMode = false;
    detail = false;
    setDestination(0.9);
  }

  function setRealm(nextRealm: RealmMode, targetIndex = 0) {
    if (nextRealm === realm) {
      select(targetIndex);
      return;
    }
    realm = nextRealm;
    mapMode = false;
    detail = false;
    hover = highlightIndex = -1;
    options.onHover(-1);
    director.cancel();

    if (nextRealm === "celestial") {
      chapter = 0;
      pendingWalk = 0;
      lastReportedWalk = 0;
      options.onWildernessWalk?.(0);
      wilderness?.resetWalk();
      void ensureWilderness();
      // Drift camera gently forward into morning mist before unveiling Wilderness
      fromPos.copy(camera.position);
      fromLook.copy(look);
      toPos.set(fromPos.x * 0.78, fromPos.y + 12, fromPos.z * 0.78);
      toLook.set(fromLook.x, fromLook.y + 8, fromLook.z);
      midPos.copy(fromPos).lerp(toPos, 0.5);
      flightCurve.v0.copy(fromPos);
      flightCurve.v1.copy(midPos);
      flightCurve.v2.copy(toPos);
      cameraProgress = 0;
    } else {
      ensureCityBuilt();
      chapter = Math.max(-1, Math.min(3, targetIndex));
      director.visit(chapter, motion);
      setDestination(0.65);
    }

    orbit = targetOrbit = 0;
    tilt = targetTilt = 0;
    if (!motion || (nextRealm === "celestial" && arenaPaused && !inspecting)) {
      renderedRealm = realm;
      portalProgress = 1;
      if (
        !(
          arenaPaused &&
          !inspecting &&
          typeof performance !== "undefined" &&
          performance.now() < diveBootUntil
        )
      ) {
        syncActiveDpr();
      }
    } else {
      portalProgress = 0;
    }
    if (nextRealm !== "celestial") {
      setCanvasPassThrough(false);
    }
    request();
  }

  function syncPointerPassThrough(clientX: number, clientY: number) {
    lastPointerClientX = clientX;
    lastPointerClientY = clientY;
    if (
      renderedRealm !== "celestial" ||
      saoRaidActive ||
      arenaPaused ||
      drag ||
      twoFinger ||
      portalProgress < 0.85 ||
      !wilderness ||
      clientX < 0 ||
      clientY < 0
    ) {
      setCanvasPassThrough(false);
      return;
    }
    const nx = (clientX / Math.max(1, width)) * 2 - 1;
    const ny = -(clientY / Math.max(1, height)) * 2 + 1;
    const pass = wilderness.isScreenPassThroughAt(
      { x: nx, y: ny },
      clientX,
      clientY,
    );
    setCanvasPassThrough(pass);
  }

  function onGlobalPointerMove(e: PointerEvent) {
    syncPointerPassThrough(e.clientX, e.clientY);
  }

  function onGlobalPointerDownCapture(e: PointerEvent) {
    if (!drag && !twoFinger) {
      syncPointerPassThrough(e.clientX, e.clientY);
    }
  }

  function onHostWheel(e: WheelEvent) {
    if (!canvasPassThrough || e.defaultPrevented) return;
    // Allow scrollable Windows XP panels (IE6, Explorer, Notepad, OICQ log) to scroll natively
    let cur = e.target as HTMLElement | null;
    while (cur && cur !== document.body) {
      if (cur.classList?.contains("xp-screen-mount")) break;
      if (cur.scrollHeight > cur.clientHeight + 2) {
        const oy = getComputedStyle(cur).overflowY;
        if (oy === "auto" || oy === "scroll") {
          return;
        }
      }
      cur = cur.parentElement;
    }
    onWheel(e);
  }

  function updateCursorWorld() {
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.ray.intersectPlane(cursorPlane, worldCursor);
    if (!hit) worldCursor.set(999, 999, 999);
  }

  function setCursorIfChanged(next: string) {
    if (next !== lastCursor) {
      lastCursor = next;
      canvas.style.cursor = next;
    }
  }

  function pick(e: PointerEvent) {
    pointer.set((e.clientX / width) * 2 - 1, (-e.clientY / height) * 2 + 1);
    if (renderedRealm === "celestial") {
      const stage = activeCelestialStage();
      stage?.queuePointer(pointer);
      setCursorIfChanged(
        drag ? "grabbing" : stage?.hoveredInteractive ? "pointer" : "grab",
      );
      return;
    }
    ensureCityBuilt();
    updateCursorWorld();
    raycaster.setFromCamera(pointer, camera);
    const intersections = raycaster.intersectObjects(hitMeshes);
    const h = intersections.length
      ? intersections[0].object.userData.index
      : -1;
    if (h !== hover) {
      hover = h;
      options.onHover(h);
      highlightIndex = h;
    }
    setCursorIfChanged(h >= 0 ? "pointer" : drag ? "grabbing" : "grab");
  }

  function onMove(e: PointerEvent) {
    if (twoFinger) {
      const touch = touches.get(e.pointerId);
      if (touch) touch.dy = e.clientY - touch.start;
      if (touches.size === 2 && [...touches.values()].every((t) => t.dy > 51))
        options.onSwordMenu?.();
      return;
    }
    pointer.set((e.clientX / width) * 2 - 1, (-e.clientY / height) * 2 + 1);
    if (drag) {
      const dx = e.clientX - lastX,
        dy = e.clientY - lastY;
      if (
        isTouch &&
        renderedRealm === "celestial" &&
        portalProgress >= 0.82 &&
        Math.abs(e.clientY - startY) > Math.abs(e.clientX - startX) * 1.15
      ) {
        const stage = activeCelestialStage();
        if (stage) {
          const walkDelta = -dy / Math.max(220, height * 0.42);
          if (
            walkDelta > 0 ||
            stage.targetWalk > 0.005 ||
            stage.walkProgress > 0.05
          ) {
            stage.stepWalk(walkDelta);
            if (!saoRaidActive) {
              pendingWalk = stage.targetWalk;
              options.onWildernessWalk?.(pendingWalk);
            }
            touchWalkedInDrag = true;
          }
        }
      } else if (
        !isTouch ||
        Math.abs(e.clientX - startX) >= Math.abs(e.clientY - startY) * 0.85
      ) {
        if (renderedRealm === "celestial") {
          targetOrbit = THREE.MathUtils.clamp(
            targetOrbit + dx * 0.0032,
            -0.86,
            0.86,
          );
          targetTilt = THREE.MathUtils.clamp(targetTilt + dy * 0.015, -4, 4);
        } else {
          targetOrbit += dx * 0.0042;
          targetTilt = THREE.MathUtils.clamp(targetTilt + dy * 0.024, -5, 11);
        }
      }
      dragDistance += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;
      setCursorIfChanged("grabbing");
      request();
    } else {
      pick(e);
      request();
    }
  }

  function onContextMenu(e: MouseEvent) {
    if (renderedRealm === "celestial") {
      e.preventDefault();
    }
  }

  function onDown(e: PointerEvent) {
    if (renderedRealm === "celestial") {
      if (arenaPaused) return;
      if (e.pointerType === "touch") {
        touches.set(e.pointerId, { start: e.clientY, dy: 0 });
        if (touches.size >= 2) {
          canvas.setPointerCapture(e.pointerId);
          twoFinger = true;
          drag = false;
          return;
        }
      }
    }
    drag = true;
    downButton = e.button;
    isTouch = e.pointerType === "touch";
    touchWalkedInDrag = false;
    dragDistance = 0;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  }

  function onLeave() {
    if (drag) return;
    pointer.set(0, 0);
    worldCursor.set(999, 999, 999);
    if (renderedRealm === "celestial") {
      activeCelestialStage()?.onPointerLeave();
    }
    hover = highlightIndex = -1;
    options.onHover(-1);
    request();
  }

  function stepNavigation(direction: 1 | -1) {
    const now = performance.now();
    if (now - lastWheelStepAt < 650) return;
    if (portalProgress < 0.82) return;

    if (realm === "celestial") {
      const stage = activeCelestialStage();
      if (!stage) {
        void ensureActiveCelestialStage();
        return;
      }
      if (!stage.stepWalk(direction * 0.24)) {
        lastWheelStepAt = now;
        options.onRealmChange("city", 3);
      } else if (!saoRaidActive) {
        pendingWalk = stage.targetWalk;
        options.onWildernessWalk?.(pendingWalk);
      }
      request();
      return;
    }

    if (cameraProgress <= 0.75) return;
    if (chapter === 3 && direction === 1) {
      // Flip past 04 入镜 -> Enter Full-Window Misty Wilderness!
      lastWheelStepAt = now;
      options.onRealmChange("celestial", 0);
      return;
    }
    const next = Math.max(-1, Math.min(3, chapter + direction));
    if (next !== chapter) {
      lastWheelStepAt = now;
      options.onSelect(next);
    }
  }

  function onUp(e: PointerEvent) {
    touches.delete(e.pointerId);
    if (twoFinger) {
      if (touches.size === 0) twoFinger = false;
      return;
    }
    if (e.type !== "pointercancel" && drag) {
      const totalDx = e.clientX - startX,
        totalDy = e.clientY - startY;
      if (dragDistance < 8) {
        if (renderedRealm === "celestial") {
          const stage = activeCelestialStage();
          if (downButton === 2) {
            stage?.triggerAction("dodge");
            request();
          } else {
            pointer.set(
              (e.clientX / width) * 2 - 1,
              (-e.clientY / height) * 2 + 1,
            );
            if (stage?.onClick(pointer)) {
              if (!saoRaidActive) {
                pendingWalk = stage.targetWalk;
                options.onWildernessWalk?.(pendingWalk);
              }
              request();
            }
          }
        } else {
          pick(e);
          if (hover >= 0) {
            if (hover === chapter && !mapMode && !detail && motion) {
              director.play(chapter, time);
              request();
            } else {
              options.onSelect(hover);
            }
          }
        }
      } else if (
        isTouch &&
        !detail &&
        !mapMode &&
        Math.abs(totalDy) > 52 &&
        Math.abs(totalDy) > Math.abs(totalDx) * 1.35
      ) {
        if (renderedRealm === "celestial") {
          if (!touchWalkedInDrag && totalDy > 64) {
            stepNavigation(-1);
          }
        } else {
          stepNavigation(totalDy < 0 ? 1 : -1);
        }
      }
    }
    drag = false;
    touchWalkedInDrag = false;
    setCursorIfChanged(
      renderedRealm === "celestial"
        ? activeCelestialStage()?.hoveredInteractive
          ? "pointer"
          : "grab"
        : hover >= 0
          ? "pointer"
          : "grab",
    );
    if (canvas.hasPointerCapture(e.pointerId))
      canvas.releasePointerCapture(e.pointerId);
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    if (detail || arenaPaused) return;
    if (realm === "celestial") {
      if (portalProgress < 0.82) return;
      const stage = activeCelestialStage();
      if (!stage) {
        void ensureActiveCelestialStage();
        return;
      }
      const step = THREE.MathUtils.clamp(e.deltaY * 0.0022, -0.28, 0.28);
      if (Math.abs(step) < 0.002) return;
      if (!stage.stepWalk(step)) {
        const now = performance.now();
        if (now - lastWheelStepAt >= 650) {
          lastWheelStepAt = now;
          options.onRealmChange("city", 3);
        }
      } else if (!saoRaidActive) {
        pendingWalk = stage.targetWalk;
        options.onWildernessWalk?.(pendingWalk);
      }
      request();
      return;
    }
    if (realm === "city" && mapMode) {
      targetZoom = THREE.MathUtils.clamp(
        targetZoom + e.deltaY * 0.00035,
        0.62,
        1.32,
      );
      request();
    } else if (Math.abs(e.deltaY) > 6) {
      stepNavigation(e.deltaY > 0 ? 1 : -1);
    }
  }

  function onLost(e: Event) {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    options.onFailure();
  }

  function visibility() {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      last = performance.now();
      request();
    }
  }

  function request() {
    if (!frame && !disposed && !document.hidden && !contextLost)
      frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frame = 0;
    if (disposed || document.hidden || contextLost) return;
    // Yield 100% of main-thread CPU & GPU during LINK START boot countdown (00:02 -> 00:01 -> 00:00)
    if (
      arenaPaused &&
      !inspecting &&
      realm === "celestial" &&
      now < diveBootUntil
    ) {
      last = now;
      return;
    }
    // Cap continuous 3D rendering to 60 fps on 144Hz/165Hz/240Hz displays so GPU fans stay whisper-quiet
    if (
      !drag &&
      !twoFinger &&
      !(arenaPaused && !inspecting && realm === "celestial") &&
      now - last < 15.6
    ) {
      request();
      return;
    }
    syncActiveDpr();
    const raw = frameSeconds(now, last),
      dt = Math.min(raw, 0.05);
    last = now;
    if (motion && !(renderedRealm === "celestial" && arenaPaused)) time += dt;
    timeUniform.value = time;
    composer.material.uniforms.uTime.value = time;

    reveal = Math.min(1.2, reveal + (motion ? raw * 0.48 : 2));
    composer.material.uniforms.uReveal.value = reveal;

    if (portalProgress < 1) {
      portalProgress = Math.min(1, portalProgress + (motion ? raw / 2.0 : 1));
      if (portalProgress >= 0.42 && renderedRealm !== realm) {
        renderedRealm = realm;
        syncActiveDpr();
      }
    }
    const portalVeil =
      portalProgress < 1
        ? smooth(0, 0.38, portalProgress) *
          (1 - smooth(0.46, 1, portalProgress))
        : 0;

    const damping = motion ? 1 - Math.exp(-raw * 4.2) : 1;
    const controlDamping = motion ? 1 - Math.exp(-raw * 7.5) : 1;
    orbit = THREE.MathUtils.lerp(orbit, targetOrbit, controlDamping);
    tilt = THREE.MathUtils.lerp(tilt, targetTilt, controlDamping);
    zoom = THREE.MathUtils.lerp(zoom, targetZoom, controlDamping);
    softPointer.lerp(pointer, damping);

    if (renderedRealm === "celestial") {
      // =====================================================================
      // Render the full-viewport combat stage
      // =====================================================================
      if (!pinsHiddenInCelestial) {
        pinsHiddenInCelestial = true;
        options.pins.forEach((el) => {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          el.tabIndex = -1;
          el.setAttribute("aria-hidden", "true");
        });
      }
      const activeStage = activeCelestialStage();
      if (activeStage) {
        activeStage.update(
          time,
          raw,
          motion,
          softPointer,
          orbit,
          tilt,
          portalVeil,
        );
        if (!drag) {
          setCursorIfChanged(
            activeStage.hoveredInteractive ? "pointer" : "grab",
          );
          if (!saoRaidActive && lastPointerClientX >= 0) {
            syncPointerPassThrough(lastPointerClientX, lastPointerClientY);
          }
        }
        activeStage.render(renderer);
        if (!arenaPaused || inspecting || !readySent)
          options.onSaoState?.(activeStage.getGameSnapshot() as SaoGameSnapshot);
        if (
          !saoRaidActive &&
          Math.abs(activeStage.walkProgress - lastReportedWalk) > 0.002
        ) {
          lastReportedWalk = activeStage.walkProgress;
          options.onWildernessWalk?.(activeStage.walkProgress);
        }

        if (!readySent) {
          readySent = true;
          options.onReady();
        }
        options.onCamera(
          activeStage.camera.position.x,
          activeStage.camera.position.z,
          Math.min(1, portalProgress),
        );
      } else {
        void ensureActiveCelestialStage();
        renderer.setRenderTarget(null);
        renderer.setClearColor(0x7ec0f8, 1);
        renderer.clear(true, true, false);
      }
    } else {
      // =====================================================================
      // Render Hand-Drawn Miniature Urban City
      // =====================================================================
      ensureCityBuilt();
      pinsHiddenInCelestial = false;
      cameraProgress = Math.min(1, cameraProgress + (motion ? raw / 2.7 : 1));
      const t = cameraProgress,
        tween = cameraEase(t);

      composer.material.uniforms.uPortal.value = portalVeil;
      composer.material.uniforms.uEffects.value = THREE.MathUtils.lerp(
        composer.material.uniforms.uEffects.value,
        effects ? 1 : 0,
        damping,
      );
      composer.material.uniforms.uTwilight.value = THREE.MathUtils.lerp(
        composer.material.uniforms.uTwilight.value,
        palette === "twilight" ? 1 : 0,
        damping,
      );
      composer.material.uniforms.uBlueprint.value = THREE.MathUtils.lerp(
        composer.material.uniforms.uBlueprint.value,
        palette === "blueprint" ? 1 : 0,
        damping,
      );

      camera.fov = THREE.MathUtils.lerp(fromFov, toFov, tween);
      camera.updateProjectionMatrix();
      composer.material.uniforms.uTravel.value = motion
        ? (fromWash * (1 - smooth(0, 0.19, t)) +
            journeyWash(t) * travelStrength) *
          smooth(0.2, 0.8, reveal)
        : 0;
      composer.material.uniforms.uReading.value = THREE.MathUtils.lerp(
        composer.material.uniforms.uReading.value,
        detail ? 1 : 0,
        motion ? damping * 0.65 : 1,
      );
      if (chapter >= 0 && chapter < 4)
        storyUniform.value.lerp(
          new THREE.Vector2(locations[chapter].x, locations[chapter].z),
          damping,
        );
      focusUniform.value = THREE.MathUtils.lerp(
        focusUniform.value,
        chapter < 0 || mapMode ? 0 : detail ? 1 : 0.66,
        damping,
      );

      flightCurve.getPoint(tween, position);
      look.lerpVectors(fromLook, toLook, tween);
      const idleBreath =
        motion && !drag && !mapMode ? Math.sin(time * 0.35) * 0.012 : 0;
      const offset = position.clone().sub(look);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit + idleBreath);
      offset.multiplyScalar(zoom);
      camera.position.copy(look).add(offset);
      camera.position.y += tilt;
      if (motion) {
        camera.position.x += softPointer.x * 0.42;
        camera.position.y += softPointer.y * 0.24;
      }
      camera.lookAt(look);
      camera.updateMatrixWorld(true);

      if (chapter >= 0 && chapter < 4) {
        const l = locations[chapter];
        projected.set(l.x, 2, l.z).project(camera);
        composer.material.uniforms.uOrigin.value.set(
          THREE.MathUtils.clamp(projected.x * 0.5 + 0.5, 0.15, 0.85),
          THREE.MathUtils.clamp(projected.y * 0.5 + 0.5, 0.2, 0.8),
        );
      } else composer.material.uniforms.uOrigin.value.set(0.5, 0.52);

      highlights.forEach((m, i) => {
        const material = m.material as THREE.MeshBasicMaterial;
        material.opacity = THREE.MathUtils.lerp(
          material.opacity,
          i === highlightIndex || (detail && i === chapter) ? 1 : 0,
          damping,
        );
      });

      city.update(time);
      stages.update(time, director.update(time, cameraProgress, motion));

      for (let i = 0; i < 9; i++) {
        const a = time * 0.062 + i * 0.698,
          x = Math.sin(a) * 41,
          z = Math.cos(a * 0.82 + i) * 28,
          y = 24 + Math.sin(i * 2.7) * 3.5;
        const wing = Math.sin(time * 5.2 + i) * 0.17,
          off = i * 18;
        birdVertices.set(
          [
            x - 0.28,
            y + wing,
            z,
            x,
            y,
            z + 0.15,
            x,
            y,
            z - 0.1,
            x,
            y,
            z + 0.15,
            x + 0.28,
            y + wing,
            z,
            x,
            y,
            z - 0.1,
          ],
          off,
        );
      }
      birdGeo!.attributes.position.needsUpdate = true;

      const twilightVal = composer.material.uniforms.uTwilight.value;
      const blueprintVal = composer.material.uniforms.uBlueprint.value;

      if (pigments) {
        const targetOpacity =
          (1 - blueprintVal) * (twilightVal * 0.55 + (detail ? 0.06 : 0));
        pigments.material.uniforms.uOpacity.value = motion
          ? THREE.MathUtils.lerp(
              pigments.material.uniforms.uOpacity.value,
              targetOpacity,
              Math.min(1, dt * 2.4),
            )
          : targetOpacity * 0.65;
        if (pigments.material.uniforms.uOpacity.value > 0.01)
          pigments.update(
            renderer,
            time,
            motion ? dt : 0,
            0.22,
            worldCursor,
            twilightVal,
            blueprintVal,
          );
      }

      composer.material.uniforms.uWash.value = detail ? 0.14 : 0;
      composer.material.uniforms.uMap.value = motion
        ? THREE.MathUtils.lerp(
            composer.material.uniforms.uMap.value,
            mapMode ? 1 : 0,
            Math.min(1, raw * 1.3),
          )
        : mapMode
          ? 1
          : 0;
      composer.render(renderer, scene, highlightScene, camera);

      const lampStrength =
        Math.max(
          composer.material.uniforms.uEffects.value,
          twilightVal * 0.95,
        ) *
        (1 + twilightVal * 0.55) *
        (1 - blueprintVal * 0.45) *
        (1 - composer.material.uniforms.uTravel.value) *
        (1 - portalVeil) *
        smooth(0.35, 1, reveal) *
        (1 - composer.material.uniforms.uMap.value * 0.55);
      cityLamplight.setOpacity(lampStrength);
      if (lampStrength > 0.001) {
        renderer.autoClear = false;
        renderer.render(cityLamplight.scene, camera);
        renderer.autoClear = true;
      }
      if (pigments && pigments.material.uniforms.uOpacity.value > 0.01) {
        renderer.autoClear = false;
        renderer.render(pigments.scene, camera);
        renderer.autoClear = true;
      }

      locations.forEach((l, i) => {
        projected.set(l.x, elevation(l.x, l.z) + 8.5, l.z).project(camera);
        const el = options.pins[i];
        el.classList.toggle("align-left", mapMode && projected.x > 0.25);
        el.style.transform = `translate(${(projected.x * 0.5 + 0.5) * width}px,${(-projected.y * 0.5 + 0.5) * height}px) translate(-50%,-100%)`;
        const visible =
          !detail &&
          portalProgress > 0.65 &&
          t > 0.56 &&
          reveal > 0.4 &&
          (chapter === -1 || mapMode) &&
          projected.z < 1 &&
          projected.x > -0.92 &&
          projected.x < 0.92;
        el.style.opacity = visible
          ? String(smooth(0.56, 0.94, t) * smooth(0.4, 1, reveal))
          : "0";
        el.style.pointerEvents = visible ? "auto" : "none";
        el.tabIndex = visible ? 0 : -1;
        el.setAttribute("aria-hidden", String(!visible));
      });

      options.onCamera(
        camera.position.x,
        camera.position.z,
        Math.min(cameraProgress, portalProgress),
      );
      if (!readySent && reveal >= 0.22) {
        readySent = true;
        options.onReady();
      }
      if (motion && cameraProgress === 1) {
        frameTime += Math.min(raw, 0.25);
        frameSamples++;
        if (frameTime >= 3 && frameSamples >= 12 && qualityChanges < 2) {
          if (frameTime / frameSamples > 0.034 && cityDpr > 0.85) {
            cityDpr = Math.max(0.85, cityDpr * 0.8);
            dpr = cityDpr;
            qualityChanges++;
            renderer.setPixelRatio(dpr);
            renderer.setSize(width, height, false);
            composer.resize(width, height, cityDpr);
            pigments?.resize(width, height, cityDpr);
            cityLamplight.resize(width, height, cityDpr);
          }
          frameTime = 0;
          frameSamples = 0;
        }
      }
    }

    // The opaque dive owns its own RAF and FBO. Step background warmup in <3ms slices
    // after the boot countdown finishes, then sleep until dive completion or resize.
    if (
      arenaPaused &&
      !inspecting &&
      renderedRealm === "celestial" &&
      portalProgress >= 1
    ) {
      const stage = activeCelestialStage() as
        | {
            assetLoaded?: boolean;
            isBackgroundWarmReady?: boolean;
            isWaitingAsyncWarmup?: boolean;
          }
        | undefined;
      if (
        stage &&
        stage.assetLoaded &&
        stage.isBackgroundWarmReady === false &&
        !stage.isWaitingAsyncWarmup
      ) {
        request();
      }
      return;
    }

    const settlingControls =
      Math.abs(orbit - targetOrbit) > 0.0005 ||
      Math.abs(tilt - targetTilt) > 0.002 ||
      Math.abs(zoom - targetZoom) > 0.0005 ||
      Math.abs(softPointer.x - pointer.x) > 0.002 ||
      Math.abs(softPointer.y - pointer.y) > 0.002;
    if (
      motion ||
      cameraProgress < 1 ||
      portalProgress < 1 ||
      (renderedRealm === "celestial" &&
        (activeCelestialStage()?.isSettling ?? false)) ||
      (renderedRealm === "celestial" && !activeCelestialStage()) ||
      reveal < 1.2 ||
      settlingControls
    )
      request();
  }

  const hostEl = canvas.parentElement;
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("contextmenu", onContextMenu);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("webglcontextlost", onLost);
  window.addEventListener("pointermove", onGlobalPointerMove, { passive: true });
  window.addEventListener("pointerdown", onGlobalPointerDownCapture, {
    capture: true,
    passive: true,
  });
  hostEl?.addEventListener("wheel", onHostWheel, { passive: false });
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", visibility);
  if (options.realm !== "celestial") {
    ensureCityBuilt();
  }
  if (options.realm === "celestial" || options.initialChapter >= 3) {
    void ensureWilderness();
  } else {
    prewarmTimer = window.setTimeout(() => {
      if (!disposed) void import("./wilderness").catch(() => {});
    }, 2200);
  }
  resize();
  request();
  return {
    select,
    setRealm,
    preloadWilderness() {
      void ensureWilderness();
    },
    isWildernessAssetReady() {
      return wilderness?.assetLoaded ?? false;
    },
    attachDeskMascots(mascots: XpMascotStage3D) {
      pendingDeskMascots = mascots;
      wilderness?.mountDeskMascots(mascots);
      request();
    },
    async setSaoRaidMode(active: boolean) {
      if (saoRaidActive === active) return;
      saoRaidActive = active;
      if (active) setCanvasPassThrough(false);
      orbit = targetOrbit = 0;
      tilt = targetTilt = 0;
      drag = false;
      twoFinger = false;
      touches.clear();
      if (active) {
        wilderness?.suspendCombat(true, false);
        const stage = await ensureSaoRaid();
        stage?.suspendCombat(arenaPaused, inspecting);
      } else {
        saoRaid?.suspendCombat(true, false);
        wilderness?.suspendCombat(arenaPaused, false);
      }
      request();
    },
    isSaoRaidMode() {
      return saoRaidActive;
    },
    toggleWildernessMood() {
      if (saoRaidActive) {
        pendingSaoOvercast = saoRaid
          ? saoRaid.toggleMood()
          : !pendingSaoOvercast;
        request();
        return pendingSaoOvercast;
      }
      pendingOvercast = wilderness ? wilderness.toggleMood() : !pendingOvercast;
      request();
      return pendingOvercast;
    },
    toggleApproachHalo() {
      void ensureWilderness();
      if (!wilderness) {
        pendingWalk = pendingWalk > 0.76 ? 0.52 : 0.96;
        options.onWildernessWalk?.(pendingWalk);
        return pendingWalk > 0.76;
      }
      const approaching = wilderness.toggleApproachHalo();
      pendingWalk = wilderness.targetWalk;
      options.onWildernessWalk?.(pendingWalk);
      request();
      return approaching;
    },
    configureWildernessKeyboard(cmd: {
      profile?: "oilking" | "mxblue" | "holypanda";
      colorwayIdx?: number;
      autoType?: boolean | "toggle";
    }) {
      void ensureWilderness().then((stage) => {
        stage?.configureKeyboard(cmd);
        request();
      });
    },
    getWildernessWalk() {
      return wilderness ? wilderness.walkProgress : pendingWalk;
    },
    setWildernessWalk(value: number) {
      pendingWalk = THREE.MathUtils.clamp(value, 0, 1);
      void ensureWilderness();
      wilderness?.setWalkTarget(pendingWalk);
      options.onWildernessWalk?.(pendingWalk);
      request();
    },
    stepWilderness(delta: number) {
      if (!wilderness) {
        void ensureWilderness();
        if (delta < 0 && pendingWalk <= 0.005) return false;
        pendingWalk = THREE.MathUtils.clamp(pendingWalk + delta, 0, 1);
        options.onWildernessWalk?.(pendingWalk);
        return true;
      }
      const stayed = wilderness.stepWalk(delta);
      pendingWalk = wilderness.targetWalk;
      options.onWildernessWalk?.(pendingWalk);
      request();
      return stayed;
    },
    setPortraitView(closeUp: boolean) {
      activeCelestialStage()?.setPortraitView(closeUp);
      request();
    },
    stepInspectOrbit(dx: number, dy = 0) {
      targetOrbit += dx * 0.0045;
      targetTilt = THREE.MathUtils.clamp(targetTilt + dy * 0.012, -3.5, 3.5);
      request();
    },
    setSwordMenu(paused: boolean, preview = false) {
      if (arenaPaused !== paused) last = performance.now();
      arenaPaused = paused;
      inspecting = preview;
      if (paused && !preview) {
        diveBootUntil = performance.now() + 2080;
        armDiveWakeTimer();
      } else {
        diveBootUntil = 0;
        clearTimeout(diveWakeTimer);
        diveWakeTimer = 0;
        syncActiveDpr();
      }
      if (!preview) {
        targetOrbit = THREE.MathUtils.clamp(targetOrbit, -0.86, 0.86);
      }
      drag = false;
      twoFinger = false;
      touches.clear();
      activeCelestialStage()?.suspendCombat(paused, preview);
      request();
    },
    setLoadout(swap: boolean, skills: (0 | 1 | 2 | 3)[]) {
      order = skills;
      reversed = swap;
      if (wilderness) {
        wilderness.skillOrder = order;
        wilderness.setSwordHand(swap);
      }
      if (saoRaid) {
        saoRaid.skillOrder = order;
        saoRaid.setSwordHand(swap);
      }
      request();
    },
    triggerSaoAction(
      action:
        | 0
        | 1
        | 2
        | 3
        | "attack"
        | "dodge"
        | "heal"
        | "overdrive"
        | "temper"
        | "buyCrystal"
        | "restart",
    ) {
      void ensureActiveCelestialStage().then((stage) => {
        stage?.triggerAction(action);
        request();
      });
    },
    setSaoMove(dx: number, dz: number) {
      activeCelestialStage()?.setExternalMove(dx, dz);
      request();
    },
    act() {
      if (motion && realm === "city") director.play(chapter, time);
      request();
    },
    setMap(value: boolean) {
      if (realm !== "city") return;
      director.cancel();
      mapMode = value;
      detail = false;
      setDestination(0.7);
    },
    setDetail(value: boolean) {
      if (realm !== "city" || value === detail) return;
      detail = value;
      setDestination(0.18);
    },
    setMotion(value: boolean) {
      motion = value;
      if (!motion) director.pause();
      request();
    },
    setEffects(value: boolean) {
      effects = value;
      request();
    },
    setPalette(value: PaletteMode) {
      palette = value;
      request();
    },
    highlight(index: number) {
      highlightIndex = index;
      request();
    },
    reset() {
      orbit = targetOrbit = 0;
      tilt = targetTilt = 0;
      if (realm === "city") setDestination();
      else request();
    },
    dispose() {
      disposed = true;
      clearTimeout(prewarmTimer);
      clearTimeout(cityIdleTimer);
      clearTimeout(diveWakeTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onGlobalPointerMove);
      window.removeEventListener("pointerdown", onGlobalPointerDownCapture, {
        capture: true,
      });
      hostEl?.removeEventListener("wheel", onHostWheel);
      document.removeEventListener("visibilitychange", visibility);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("webglcontextlost", onLost);
      const gs = new Set<THREE.BufferGeometry>(),
        ms = new Set<THREE.Material>(mats);
      [scene, highlightScene].forEach((s) =>
        s.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            gs.add(o.geometry);
            (Array.isArray(o.material) ? o.material : [o.material]).forEach(
              (m) => ms.add(m),
            );
            if (o instanceof THREE.InstancedMesh) o.dispose();
          }
        }),
      );
      gs.forEach((g) => g.dispose());
      ms.forEach((m) => m.dispose());
      composer.dispose();
      pigments?.dispose();
      if (cityBuilt) cityLamplight.dispose();
      wilderness?.dispose();
      saoRaid?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
