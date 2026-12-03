import * as THREE from "three";
import { elevation, locations } from "./terrain";
import { InkComposer, createInkMaterial } from "./illustration";
import { PigmentParticles } from "./particles";
import { createLandmarks } from "./landmarks";
import { createCity } from "./city";
import { cameraEase, frameSeconds, journeyWash, smooth } from "./motion";
import { Lamplight } from "./lighting";
import { ChapterDirector } from "./choreography";

export type PaletteMode = "morning" | "twilight" | "blueprint";

export interface WorldOptions {
  onSelect: (index: number) => void;
  onHover: (index: number) => void;
  onReady: () => void;
  onFailure: () => void;
  onCamera: (x: number, z: number, progress: number) => void;
  onAction: (chapter: number, playing: boolean) => void;
  pins: HTMLElement[];
  motion: boolean;
  effects: boolean;
  palette: PaletteMode;
}

export function createWorld(canvas: HTMLCanvasElement, options: WorldOptions) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  const scene = new THREE.Scene(),
    highlightScene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(43, 1, 0.3, 250);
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
  const city = createCity(mats);
  scene.add(city.root);

  function groundedPlane(
    x: number,
    z: number,
    w: number,
    d: number,
    material: THREE.Material,
  ) {
    const geo = new THREE.PlaneGeometry(w, d, 20, 20);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i) + x,
        pz = p.getZ(i) + z;
      p.setXYZ(i, px, elevation(px, pz) + 0.055, pz);
    }
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, material);
  }
  const stages = createLandmarks(mats);
  const landmarks = stages.groups;
  const director = new ChapterDirector(options.onAction);
  const lamplight = new Lamplight(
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
  // Landmarks have independent dissolve uniforms for the pencil-to-pigment transition.
  const landmarkMaterials: THREE.ShaderMaterial[][] = landmarks.map((group) => {
    const owned: THREE.ShaderMaterial[] = [];
    const clones = new Map<THREE.Material, THREE.ShaderMaterial>();
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const original = o.material as THREE.ShaderMaterial;
        let material = clones.get(original);
        if (!material) {
          material = original.clone();
          material.uniforms.uTime = timeUniform;
          material.uniforms.uStory = storyUniform;
          material.uniforms.uFocus = focusUniform;
          clones.set(original, material);
          owned.push(material);
        }
        o.material = material;
      }
    });
    return owned;
  });
  const hitMeshes = locations.map((l, index) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(7.8, 12, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    m.position.set(l.x, elevation(l.x, l.z) + 2.5, l.z);
    m.userData.index = index;
    scene.add(m);
    return m;
  });
  const highlights = locations.map((l) => {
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

  // Soaring birds participate in the ink compositing pass.
  const birdGeo = new THREE.BufferGeometry(),
    birdVertices = new Float32Array(9 * 18);
  birdGeo.setAttribute("position", new THREE.BufferAttribute(birdVertices, 3));
  const birds = new THREE.Mesh(birdGeo, mats[6]);
  birds.frustumCulled = false;
  scene.add(birds);

  const raycaster = new THREE.Raycaster(),
    pointer = new THREE.Vector2(),
    softPointer = new THREE.Vector2(),
    projected = new THREE.Vector3(),
    cursorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.2),
    worldCursor = new THREE.Vector3(999, 999, 999);
  let width = innerWidth,
    height = innerHeight,
    dpr = Math.min(devicePixelRatio, width < 700 ? 1.35 : 1.65),
    frame = 0,
    disposed = false,
    contextLost = false;
  let motion = options.motion,
    effects = options.effects,
    palette: PaletteMode = options.palette,
    time = 0,
    last = performance.now(),
    reveal = 0,
    chapter = -1,
    mapMode = false,
    detail = false,
    hover = -1;
  let readySent = false,
    highlightIndex = -1,
    travelStrength = 0,
    fromWash = 0;
  let fromFov = camera.fov,
    toFov = camera.fov;
  let cameraProgress = 1,
    drag = false,
    dragDistance = 0,
    startX = 0,
    startY = 0,
    lastX = 0,
    lastY = 0,
    isTouch = false,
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
  camera.position.copy(position);
  camera.lookAt(look);

  function setDestination(wash = 0) {
    const mobile = width < 700;
    fromFov = camera.fov;
    toFov = mobile && mapMode ? 62 : 42;
    fromWash = composer.material.uniforms.uTravel.value;
    travelStrength = wash;
    if (mapMode) {
      toPos.set(1, mobile ? 146 : 126, 9);
      toLook.set(0, 0, 2);
    } else if (chapter === -1) {
      toPos.set(mobile ? 60 : 56, mobile ? 62 : 50, mobile ? 92 : 80);
      toLook.set(-2, 0, -2);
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
        l.x + offsets[0] * (mobile ? 1.78 : 1),
        y + offsets[1] * (mobile ? 1.35 : 1),
        l.z + offsets[2] * (mobile ? 1.78 : 1),
      );
      toLook.set(l.x, y + (mobile ? 2.1 : 1.9), l.z);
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

    // Sweeping aerial Bezier control point for cinematic curved camera travel
    const delta = toPos.clone().sub(fromPos);
    const dist = delta.length();
    const lateral = new THREE.Vector3(-delta.z, 0, delta.x)
      .normalize()
      .multiplyScalar(Math.min(14, dist * 0.16));
    midPos
      .copy(fromPos)
      .lerp(toPos, 0.5)
      .add(lateral);
    midPos.y = Math.max(fromPos.y, toPos.y) + (mapMode ? 10 : Math.min(13, dist * 0.16));
    flightCurve.v0.copy(fromPos);
    flightCurve.v1.copy(midPos);
    flightCurve.v2.copy(toPos);

    cameraProgress = 0;
    orbit = targetOrbit = 0;
    tilt = targetTilt = 0;
    zoom = targetZoom = 1;
    request();
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.resize(width, height, dpr);
    pigments?.resize(width, height, dpr);
    lamplight.resize(width, height, dpr);
    setDestination();
  }

  function syncParticles(index: number, isMap: boolean) {
    if (!pigments) return;
    if (index < 0 || isMap) {
      if (!pigments.worldMode) pigments.setWorldSource();
    } else {
      const l = locations[index];
      pigments.setSource(
        landmarks[index],
        new THREE.Vector3(l.x, elevation(l.x, l.z), l.z),
      );
    }
  }

  function select(index: number) {
    chapter = index;
    director.visit(index, motion);
    mapMode = false;
    detail = false;
    syncParticles(index, false);
    setDestination(0.92);
  }

  function updateCursorWorld() {
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.ray.intersectPlane(cursorPlane, worldCursor);
    if (!hit) worldCursor.set(999, 999, 999);
  }

  function pick(e: PointerEvent) {
    pointer.set((e.clientX / width) * 2 - 1, (-e.clientY / height) * 2 + 1);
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
    canvas.style.cursor = h >= 0 ? "pointer" : drag ? "grabbing" : "grab";
  }

  function onMove(e: PointerEvent) {
    pointer.set((e.clientX / width) * 2 - 1, (-e.clientY / height) * 2 + 1);
    updateCursorWorld();
    if (drag) {
      const dx = e.clientX - lastX,
        dy = e.clientY - lastY;
      if (!isTouch || Math.abs(e.clientX - startX) >= Math.abs(e.clientY - startY) * 0.85) {
        targetOrbit += dx * 0.0042;
        targetTilt = THREE.MathUtils.clamp(targetTilt + dy * 0.024, -5, 11);
      }
      dragDistance += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = "grabbing";
      request();
    } else {
      pick(e);
      if (!motion) request();
    }
  }

  function onDown(e: PointerEvent) {
    drag = true;
    isTouch = e.pointerType === "touch";
    dragDistance = 0;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  }

  function onLeave() {
    if (drag) return;
    pointer.set(0, 0);
    worldCursor.set(999, 999, 999);
    hover = highlightIndex = -1;
    options.onHover(-1);
    request();
  }

  function onUp(e: PointerEvent) {
    if (e.type !== "pointercancel" && drag) {
      const totalDx = e.clientX - startX,
        totalDy = e.clientY - startY;
      if (dragDistance < 8) {
        pick(e);
        if (hover >= 0) options.onSelect(hover);
      } else if (
        isTouch &&
        !detail &&
        !mapMode &&
        cameraProgress > 0.72 &&
        Math.abs(totalDy) > 52 &&
        Math.abs(totalDy) > Math.abs(totalDx) * 1.35
      ) {
        // Natural mobile vertical swipe advances/rewinds chapters
        const next = Math.max(-1, Math.min(3, chapter + (totalDy < 0 ? 1 : -1)));
        if (next !== chapter) options.onSelect(next);
      }
    }
    drag = false;
    canvas.style.cursor = hover >= 0 ? "pointer" : "grab";
    if (canvas.hasPointerCapture(e.pointerId))
      canvas.releasePointerCapture(e.pointerId);
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    if (detail) return;
    if (mapMode) {
      targetZoom = THREE.MathUtils.clamp(
        targetZoom + e.deltaY * 0.00035,
        0.62,
        1.32,
      );
      request();
    } else {
      const next = Math.max(-1, Math.min(3, chapter + (e.deltaY > 0 ? 1 : -1)));
      if (cameraProgress > 0.76 && next !== chapter) options.onSelect(next);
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
    const raw = frameSeconds(now, last),
      dt = Math.min(raw, 0.05);
    last = now;
    if (motion) time += dt;
    timeUniform.value = time;
    composer.material.uniforms.uTime.value = time;

    reveal = Math.min(1.2, reveal + (motion ? raw * 0.48 : 2));
    composer.material.uniforms.uReveal.value = reveal;
    cameraProgress = Math.min(1, cameraProgress + (motion ? raw / 2.7 : 1));
    const t = cameraProgress,
      tween = cameraEase(t);
    const damping = motion ? 1 - Math.exp(-raw * 4.2) : 1;
    const controlDamping = motion ? 1 - Math.exp(-raw * 8.5) : 1;

    orbit = THREE.MathUtils.lerp(orbit, targetOrbit, controlDamping);
    tilt = THREE.MathUtils.lerp(tilt, targetTilt, controlDamping);
    zoom = THREE.MathUtils.lerp(zoom, targetZoom, controlDamping);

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
    if (chapter >= 0)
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
    softPointer.lerp(pointer, damping);
    if (motion) {
      camera.position.x += softPointer.x * 0.42;
      camera.position.y += softPointer.y * 0.24;
    }
    camera.lookAt(look);
    camera.updateMatrixWorld(true);

    if (chapter >= 0) {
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
    birdGeo.attributes.position.needsUpdate = true;

    const twilightVal = composer.material.uniforms.uTwilight.value;
    const blueprintVal = composer.material.uniforms.uBlueprint.value;

    if (pigments) {
      const darkModeBoost = Math.max(twilightVal, blueprintVal);
      const targetOpacity = detail
        ? 0.24 + darkModeBoost * 0.28
        : mapMode
          ? 0.06 + darkModeBoost * 0.26
          : chapter < 0
            ? 0.14 + darkModeBoost * 0.34
            : 0.05 + darkModeBoost * 0.32;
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
          detail ? 0.34 : 0.24,
          worldCursor,
          twilightVal,
          blueprintVal,
        );
    }
    const pigmentAmount = pigments?.material.uniforms.uOpacity.value ?? 0;
    landmarkMaterials.forEach((materials, index) =>
      materials.forEach(
        (m) =>
          (m.uniforms.uDissolve.value =
            detail && index === chapter ? pigmentAmount * 0.003 : 0),
      ),
    );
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
      Math.max(composer.material.uniforms.uEffects.value, twilightVal * 0.95) *
      (1 + twilightVal * 0.55) *
      (1 - blueprintVal * 0.45) *
      (1 - composer.material.uniforms.uTravel.value) *
      smooth(0.35, 1, reveal) *
      (1 - composer.material.uniforms.uMap.value * 0.55);
    lamplight.setOpacity(lampStrength);
    if (lampStrength > 0.001) {
      renderer.autoClear = false;
      renderer.render(lamplight.scene, camera);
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
    options.onCamera(camera.position.x, camera.position.z, cameraProgress);
    if (!readySent && reveal >= 0.22) {
      readySent = true;
      options.onReady();
    }
    if (motion && cameraProgress === 1) {
      frameTime += Math.min(raw, 0.25);
      frameSamples++;
      if (frameTime >= 3 && frameSamples >= 12 && qualityChanges < 2) {
        if (frameTime / frameSamples > 0.034 && dpr > 0.85) {
          dpr = Math.max(0.85, dpr * 0.8);
          qualityChanges++;
          renderer.setPixelRatio(dpr);
          renderer.setSize(width, height, false);
          composer.resize(width, height, dpr);
          pigments?.resize(width, height, dpr);
          lamplight.resize(width, height, dpr);
        }
        frameTime = 0;
        frameSamples = 0;
      }
    }
    const settlingControls =
      Math.abs(orbit - targetOrbit) > 0.0005 ||
      Math.abs(tilt - targetTilt) > 0.002 ||
      Math.abs(zoom - targetZoom) > 0.0005;
    if (motion || cameraProgress < 1 || reveal < 1.2 || settlingControls)
      request();
  }

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("webglcontextlost", onLost);
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", visibility);
  resize();
  request();
  return {
    select,
    act() {
      if (motion) director.play(chapter, time);
      request();
    },
    setMap(value: boolean) {
      director.cancel();
      mapMode = value;
      detail = false;
      syncParticles(chapter, value);
      setDestination(0.7);
    },
    setDetail(value: boolean) {
      if (value === detail) return;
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
      setDestination();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", visibility);
      canvas.removeEventListener("pointerdown", onDown);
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
      lamplight.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
