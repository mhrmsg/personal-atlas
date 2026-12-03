import * as THREE from "three";
import { elevation, locations } from "./terrain";
import { InkComposer, createInkMaterial } from "./illustration";
import { PigmentParticles } from "./particles";
import { createLandmarks } from "./landmarks";
import { createCity } from "./city";
import { cameraEase, frameSeconds, journeyWash, smooth } from "./motion";
import { Lamplight } from "./lighting";
import { ChapterDirector } from "./choreography";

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
      new THREE.SphereGeometry(7.5, 12, 8),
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

  // Birds are animated geometry, and participate in the same pencil compositing.
  const birdGeo = new THREE.BufferGeometry(),
    birdVertices = new Float32Array(7 * 18);
  birdGeo.setAttribute("position", new THREE.BufferAttribute(birdVertices, 3));
  const birds = new THREE.Mesh(birdGeo, mats[6]);
  birds.frustumCulled = false;
  scene.add(birds);

  const raycaster = new THREE.Raycaster(),
    pointer = new THREE.Vector2(),
    softPointer = new THREE.Vector2(),
    projected = new THREE.Vector3();
  let width = innerWidth,
    height = innerHeight,
    dpr = Math.min(devicePixelRatio, width < 700 ? 1.3 : 1.6),
    frame = 0,
    disposed = false,
    contextLost = false;
  let motion = options.motion,
    effects = options.effects,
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
    lastX = 0,
    lastY = 0,
    orbit = 0,
    tilt = 0,
    zoom = 1;
  let frameTime = 0,
    frameSamples = 0,
    qualityChanges = 0;
  const position = new THREE.Vector3(52, 42, 70),
    look = new THREE.Vector3(0, 0, -5),
    fromPos = position.clone(),
    fromLook = look.clone(),
    toPos = position.clone(),
    toLook = look.clone();
  camera.position.copy(position);
  camera.lookAt(look);
  function setDestination(wash = 0) {
    const mobile = width < 700;
    fromFov = camera.fov;
    toFov = mobile && mapMode ? 62 : 43;
    fromWash = composer.material.uniforms.uTravel.value;
    travelStrength = wash;
    if (mapMode) {
      toPos.set(1, mobile ? 145 : 124, 8);
      toLook.set(0, 0, 0);
    } else if (chapter === -1) {
      toPos.set(mobile ? 62 : 58, mobile ? 64 : 52, mobile ? 91 : 78);
      toLook.set(-3, 0, -7);
    } else {
      const l = locations[chapter],
        y = elevation(l.x, l.z);
      const offsets = [
        [16, 12, 23],
        [14, 11, 20],
        [14, 13, 20],
        [14, 12, 21],
      ][chapter];
      toPos.set(
        l.x + offsets[0] * (mobile ? 1.8 : 1),
        y + offsets[1] * (mobile ? 1.35 : 1),
        l.z + offsets[2] * (mobile ? 1.8 : 1),
      );
      toLook.set(l.x, y + (mobile ? 2.1 : 1.9), l.z);
      if (!mobile && !detail) {
        toLook.x -= 4;
        toLook.z += 2;
      }
      if (detail) {
        toPos.lerp(toLook, mobile ? -0.1 : 0.18);
        toLook.x += mobile ? 0 : 5;
        if (mobile) toLook.y -= 13;
      }
    }
    // Continue from the rendered view even when a flight or an orbit is interrupted.
    fromPos.copy(camera.position);
    if (motion) {
      fromPos.x -= softPointer.x * 0.38;
      fromPos.y -= softPointer.y * 0.22;
    }
    fromLook.copy(look);
    cameraProgress = 0;
    orbit = 0;
    tilt = 0;
    zoom = 1;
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
  function select(index: number) {
    chapter = index;
    director.visit(index, motion);
    mapMode = false;
    detail = false;
    if (pigments && index >= 0) {
      pigments.material.uniforms.uOpacity.value = 0;
      const l = locations[index];
      pigments.setSource(
        landmarks[index],
        new THREE.Vector3(l.x, elevation(l.x, l.z), l.z),
      );
    }
    setDestination(0.94);
  }
  function pick(e: PointerEvent) {
    pointer.set((e.clientX / width) * 2 - 1, (-e.clientY / height) * 2 + 1);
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
    if (drag) {
      const dx = e.clientX - lastX,
        dy = e.clientY - lastY;
      orbit += dx * 0.004;
      tilt = THREE.MathUtils.clamp(tilt + dy * 0.025, -5, 10);
      dragDistance += Math.abs(dx) + Math.abs(dy);
      lastX = e.clientX;
      lastY = e.clientY;
      request();
    } else {
      pick(e);
      if (!motion) request();
    }
  }
  function onDown(e: PointerEvent) {
    drag = true;
    dragDistance = 0;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  }
  function onLeave() {
    if (drag) return;
    pointer.set(0, 0);
    hover = highlightIndex = -1;
    options.onHover(-1);
    request();
  }
  function onUp(e: PointerEvent) {
    if (e.type !== "pointercancel" && drag && dragDistance < 8) {
      pick(e);
      if (hover >= 0) options.onSelect(hover);
    }
    drag = false;
    if (canvas.hasPointerCapture(e.pointerId))
      canvas.releasePointerCapture(e.pointerId);
  }
  function onWheel(e: WheelEvent) {
    e.preventDefault();
    if (detail) return;
    if (mapMode) {
      zoom = THREE.MathUtils.clamp(zoom + e.deltaY * 0.0003, 0.65, 1.3);
      request();
    } else {
      const next = Math.max(-1, Math.min(3, chapter + (e.deltaY > 0 ? 1 : -1)));
      if (cameraProgress > 0.78 && next !== chapter) options.onSelect(next);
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
    // Camera/reveal use wall time; only physical simulation clamps its timestep.
    reveal = Math.min(1.2, reveal + (motion ? raw * 0.45 : 2));
    composer.material.uniforms.uReveal.value = reveal;
    cameraProgress = Math.min(1, cameraProgress + (motion ? raw / 2.8 : 1));
    const t = cameraProgress,
      tween = cameraEase(t);
    const damping = motion ? 1 - Math.exp(-raw * 3.8) : 1;
    composer.material.uniforms.uEffects.value = THREE.MathUtils.lerp(
      composer.material.uniforms.uEffects.value,
      effects ? 1 : 0,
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
      chapter < 0 || mapMode ? 0 : detail ? 1 : 0.68,
      damping,
    );
    position.lerpVectors(fromPos, toPos, tween);
    look.lerpVectors(fromLook, toLook, tween);
    const flight = Math.sin(t * Math.PI) * (mapMode ? 9 : 6);
    const offset = position.clone().sub(look);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbit);
    offset.multiplyScalar(zoom);
    camera.position.copy(look).add(offset);
    camera.position.y += flight + tilt;
    softPointer.lerp(pointer, damping);
    if (motion) {
      camera.position.x += softPointer.x * 0.38;
      camera.position.y += softPointer.y * 0.22;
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
    for (let i = 0; i < 7; i++) {
      const a = time * 0.065 + i * 0.731,
        x = Math.sin(a) * 37,
        z = Math.cos(a * 0.8 + i) * 25,
        y = 25 + Math.sin(i * 3) * 3;
      const wing = Math.sin(time * 5 + i) * 0.16,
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
    if (pigments) {
      pigments.material.uniforms.uOpacity.value = motion
        ? THREE.MathUtils.lerp(
            pigments.material.uniforms.uOpacity.value,
            detail ? 0.12 : 0,
            Math.min(1, dt * 2),
          )
        : detail
          ? 0.12
          : 0;
      if (detail || pigments.material.uniforms.uOpacity.value > 0.01)
        pigments.update(
          renderer,
          time,
          motion ? dt : 0,
          detail ? 0.32 : 0.2,
          pointer,
        );
    }
    const pigmentAmount = pigments?.material.uniforms.uOpacity.value ?? 0;
    landmarkMaterials.forEach((materials, index) =>
      materials.forEach(
        (m) =>
          (m.uniforms.uDissolve.value =
            index === chapter ? pigmentAmount * 0.004 : 0),
      ),
    );
    composer.material.uniforms.uWash.value = detail ? 0.15 : 0;
    composer.material.uniforms.uMap.value = motion
      ? THREE.MathUtils.lerp(
          composer.material.uniforms.uMap.value,
          mapMode ? 1 : 0,
          Math.min(1, raw * 1.2),
        )
      : mapMode
        ? 1
        : 0;
    composer.render(renderer, scene, highlightScene, camera);
    lamplight.material.uniforms.uOpacity.value =
      composer.material.uniforms.uEffects.value *
      (1 - composer.material.uniforms.uTravel.value) *
      smooth(0.35, 1, reveal) *
      (1 - composer.material.uniforms.uMap.value * 0.6);
    if (lamplight.material.uniforms.uOpacity.value > 0.001) {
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
    if (motion || cameraProgress < 1 || reveal < 1.2) request();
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
