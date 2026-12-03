import * as THREE from "three";
import { elevation, seededRandom, noise } from "./terrain";

export function createLandscape(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
  animate: boolean,
  onFailure: () => void,
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, innerWidth < 760 ? 1.5 : 1.8),
  );
  renderer.setClearColor(0xf3f0e3, 0);
  const scene = new THREE.Scene();
  const world = new THREE.Group();
  scene.add(world);
  const camera = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 80);
  camera.position.set(9, 9.5, 12);
  camera.lookAt(0, 0.3, 0);

  const geometry = new THREE.PlaneGeometry(13, 11, 190, 164);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++)
    positions.setY(i, elevation(positions.getX(i), positions.getZ(i)));
  geometry.computeVertexNormals();
  const terrainMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uLow: { value: new THREE.Color("#c4c6a0") },
      uHigh: { value: new THREE.Color("#b0b28d") },
      uInk: { value: new THREE.Color("#65734b") },
      uSand: { value: new THREE.Color("#dbd7b7") },
    },
    vertexShader: `varying vec3 vPosition; varying vec3 vNormal;
      void main(){vPosition=position;vNormal=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec3 vPosition; varying vec3 vNormal;
      uniform vec3 uLow;uniform vec3 uHigh;uniform vec3 uInk;uniform vec3 uSand;
      void main(){
        float h=vPosition.y;if(h<0.006)discard;
        vec3 color=mix(uLow,uHigh,smoothstep(.4,2.0,h));
        color=mix(uSand,color,smoothstep(.01,.16,h));
        float light=dot(normalize(vNormal),normalize(vec3(-.7,1.,.4)));
        color*=.72+max(light,0.)*.42;
        float contour=h*16.;float d=abs(fract(contour-.5)-.5);
        float line=1.-smoothstep(.015,.015+fwidth(contour)*1.1,d);
        color=mix(color,uInk,line*.34*smoothstep(.04,.18,h));
        float hatch=sin(vPosition.x*91.+vPosition.z*22.);
        color=mix(color,uInk,step(.78,hatch)*.10*(1.-max(light,0.)));
        float grain=fract(sin(dot(vPosition.xz,vec2(127.1,311.7)))*43758.5453);
        color*=.97+grain*.06;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const terrain = new THREE.Mesh(geometry, terrainMaterial);
  world.add(terrain);

  // A transparent, softly fading sea leaves the page's paper visible at the edges.
  const seaMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color("#a9beb0") },
    },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform float uTime;uniform vec3 uColor;
      void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=(1.-smoothstep(.50,.98,r))*.35;
      float wave=sin(p.x*95.+p.y*18.+sin(p.y*23.)*1.5+uTime*.22);a+=smoothstep(.975,1.,wave)*(1.-smoothstep(.55,.94,r))*.1;
      gl_FragColor=vec4(uColor,a);
      #include <colorspace_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), seaMaterial);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.045;
  world.add(sea);
  for (let k = 0; k < 12; k++) {
    const points = Array.from({ length: 200 }, (_, i) => {
      const a = (i / 200) * Math.PI * 2;
      const r = 1.02 + k * 0.029 + Math.sin(a * 5) * 0.015;
      return new THREE.Vector3(
        Math.cos(a) * 5.95 * r,
        -0.018,
        Math.sin(a) * 4.75 * r,
      );
    });
    const loop = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({
        color: "#8c9c7e",
        transparent: true,
        opacity: 0.17 * (1 - k / 14),
      }),
    );
    world.add(loop);
  }
  scene.add(new THREE.HemisphereLight("#fff6dc", "#697754", 2.3));
  const sunlight = new THREE.DirectionalLight("#fff0ca", 2);
  sunlight.position.set(-4, 8, 5);
  scene.add(sunlight);

  const random = seededRandom(2026);
  const pathPoints = [
    [-4.5, 1.6],
    [-3.6, 1.4],
    [-2.6, 2.1],
    [-1.3, 1.7],
    [-0.4, 0.7],
    [1.2, 0.2],
    [2.5, -1.1],
    [3.7, -0.6],
    [4.3, 1.1],
  ];
  const curve = new THREE.CatmullRomCurve3(
    pathPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  );
  const trail = curve.getPoints(220);
  const trailGeometry = new THREE.BufferGeometry();
  const trailPositions: number[] = [],
    trailIndices: number[] = [];
  trail.forEach((p, i) => {
    const tangent = curve.getTangent(i / 220);
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(
      0.047,
    );
    for (const side of [-1, 1]) {
      const x = p.x + normal.x * side,
        z = p.z + normal.z * side;
      trailPositions.push(x, elevation(x, z) + 0.022, z);
    }
    if (i < 220) {
      const n = i * 2;
      trailIndices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  });
  trailGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(trailPositions, 3),
  );
  trailGeometry.setIndex(trailIndices);
  trailGeometry.computeVertexNormals();
  world.add(
    new THREE.Mesh(
      trailGeometry,
      new THREE.MeshBasicMaterial({ color: "#ebe4c8", side: THREE.DoubleSide }),
    ),
  );

  // Instancing keeps hundreds of trees to three draw calls.
  const treeCount = innerWidth < 760 ? 600 : 1150;
  const crownGeometry = new THREE.ConeGeometry(0.085, 0.26, 5);
  crownGeometry.translate(0, 0.17, 0);
  const secondGeometry = new THREE.ConeGeometry(0.062, 0.22, 5);
  secondGeometry.translate(0, 0.27, 0);
  const trunkGeometry = new THREE.CylinderGeometry(0.009, 0.014, 0.15, 4);
  trunkGeometry.translate(0, 0.07, 0);
  const crowns = new THREE.InstancedMesh(
    crownGeometry,
    new THREE.MeshLambertMaterial({ color: "#526545" }),
    treeCount,
  );
  const tips = new THREE.InstancedMesh(
    secondGeometry,
    new THREE.MeshLambertMaterial({ color: "#62704a" }),
    treeCount,
  );
  const trunks = new THREE.InstancedMesh(
    trunkGeometry,
    new THREE.MeshLambertMaterial({ color: "#6b6248" }),
    treeCount,
  );
  const matrix = new THREE.Object3D();
  let count = 0;
  for (let attempt = 0; count < treeCount && attempt < 25000; attempt++) {
    const x = (random() - 0.5) * 11.5,
      z = (random() - 0.5) * 9;
    const y = elevation(x, z);
    if (y < 0.15 || y > 1.7 || noise(x * 0.55 + 20, z * 0.55) < 0.32) continue;
    if (
      trail.some(
        (p, i) => i % 6 === 0 && (p.x - x) ** 2 + (p.z - z) ** 2 < 0.075,
      )
    )
      continue;
    if (
      (x + 1.4) ** 2 + (z - 1.55) ** 2 < 0.42 ||
      (x - 2.6) ** 2 + (z + 1.15) ** 2 < 0.35
    )
      continue;
    const scale = 0.45 + random() * 0.75;
    matrix.position.set(x, y - 0.015, z);
    matrix.scale.set(scale, scale * (0.9 + random() * 0.4), scale);
    matrix.rotation.set(0, random() * Math.PI, 0);
    matrix.updateMatrix();
    crowns.setMatrixAt(count, matrix.matrix);
    tips.setMatrixAt(count, matrix.matrix);
    trunks.setMatrixAt(count, matrix.matrix);
    const tint = new THREE.Color().setHSL(
      0.2 + random() * 0.045,
      0.12 + random() * 0.17,
      0.7 + random() * 0.18,
    );
    crowns.setColorAt(count, tint);
    tips.setColorAt(count, tint);
    count++;
  }
  crowns.count = count;
  tips.count = count;
  trunks.count = count;
  world.add(crowns, tips, trunks);

  const stone = new THREE.MeshLambertMaterial({ color: "#ece3c5" });
  const roof = new THREE.MeshLambertMaterial({ color: "#8e785a" });
  const dark = new THREE.MeshBasicMaterial({ color: "#555e47" });
  function house(x: number, z: number, s: number, rotation: number) {
    const group = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.29, 0.33), stone);
    wall.position.y = 0.145;
    group.add(wall);
    const roofGeometry = new THREE.BufferGeometry();
    roofGeometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [
          -0.25, 0.28, -0.21, 0.25, 0.28, -0.21, 0, 0.47, -0.21, -0.25, 0.28,
          0.21, 0, 0.47, 0.21, 0.25, 0.28, 0.21, -0.25, 0.28, -0.21, 0, 0.47,
          -0.21, 0, 0.47, 0.21, -0.25, 0.28, -0.21, 0, 0.47, 0.21, -0.25, 0.28,
          0.21, 0, 0.47, -0.21, 0.25, 0.28, -0.21, 0.25, 0.28, 0.21, 0, 0.47,
          -0.21, 0.25, 0.28, 0.21, 0, 0.47, 0.21,
        ],
        3,
      ),
    );
    roofGeometry.computeVertexNormals();
    group.add(new THREE.Mesh(roofGeometry, roof));
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.13), dark);
    door.position.set(-0.04, 0.065, 0.167);
    group.add(door);
    for (const wx of [-0.13, 0.13]) {
      const window = new THREE.Mesh(
        new THREE.PlaneGeometry(0.045, 0.055),
        dark,
      );
      window.position.set(wx, 0.2, 0.168);
      group.add(window);
    }
    group.position.set(x, elevation(x, z), z);
    group.rotation.y = rotation;
    group.scale.setScalar(s);
    world.add(group);
  }
  house(-1.4, 1.55, 1.25, 0.3);
  house(-1.92, 1.45, 0.65, 0.3);
  house(2.6, -1.15, 0.9, -0.65);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.085, 0.6, 8),
    stone,
  );
  tower.position.set(2.96, elevation(2.96, -1.2) + 0.3, -1.2);
  world.add(tower);
  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.17, 8), roof);
  towerRoof.position.copy(tower.position).add(new THREE.Vector3(0, 0.37, 0));
  world.add(towerRoof);

  // Tiny field rows make the landscape read like a hand-etched atlas.
  const fieldVertices: number[] = [];
  for (let row = 0; row < 22; row++) {
    const x = -1.5 + row * 0.09;
    for (let j = 0; j < 22; j++) {
      const z = -2.65 + j * 0.052;
      const h = elevation(x, z);
      fieldVertices.push(
        x,
        h + 0.012,
        z,
        x,
        elevation(x, z + 0.035) + 0.012,
        z + 0.035,
      );
    }
  }
  const fields = new THREE.BufferGeometry();
  fields.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(fieldVertices, 3),
  );
  world.add(
    new THREE.LineSegments(
      fields,
      new THREE.LineBasicMaterial({
        color: "#647650",
        transparent: true,
        opacity: 0.55,
      }),
    ),
  );

  const rockGeometry = new THREE.DodecahedronGeometry(0.09, 0);
  const rocks = new THREE.InstancedMesh(
    rockGeometry,
    new THREE.MeshLambertMaterial({ color: "#b3b59b" }),
    75,
  );
  for (let i = 0; i < 75; i++) {
    const angle = random() * Math.PI * 2,
      r = 0.83 + random() * 0.17;
    const x = Math.cos(angle) * 5.4 * r,
      z = Math.sin(angle) * 4.5 * r;
    matrix.position.set(x, Math.max(0, elevation(x, z)), z);
    matrix.scale.set(0.5 + random(), 0.4 + random(), 0.5 + random());
    matrix.rotation.set(random(), random(), random());
    matrix.updateMatrix();
    rocks.setMatrixAt(i, matrix.matrix);
  }
  world.add(rocks);

  const pinElements = [...container.querySelectorAll<HTMLElement>(".map-pin")];
  const anchors = [
    new THREE.Vector3(-1.4, elevation(-1.4, 1.55) + 0.78, 1.55),
    new THREE.Vector3(2.6, elevation(2.6, -1.15) + 0.65, -1.15),
    new THREE.Vector3(3.1, elevation(3.1, 2.3) + 0.45, 2.3),
  ];
  const projected = new THREE.Vector3();
  let width = 1,
    height = 1,
    frame = 0,
    disposed = false,
    visible = true,
    contextLost = false;
  let motion = animate,
    rotation = -0.22,
    targetRotation = -0.22,
    pointerX = 0,
    pointerY = 0,
    dragging = false,
    lastX = 0,
    totalDrag = 0,
    time = 0,
    previous = performance.now(),
    scrollProgress = 0;
  const baseRotation = -0.22;
  function renderFrame() {
    if (disposed || contextLost) return;
    world.rotation.y = rotation;
    camera.position.set(
      9 + pointerX * 0.45,
      9.5 + pointerY * 0.3 + scrollProgress * 0.35,
      12,
    );
    camera.lookAt(0, 0.35, 0);
    world.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    seaMaterial.uniforms.uTime.value = time;
    renderer.render(scene, camera);
    anchors.forEach((p, i) => {
      projected.copy(p).applyMatrix4(world.matrixWorld).project(camera);
      pinElements[i].style.left = `${(projected.x * 0.5 + 0.5) * width}px`;
      pinElements[i].style.top = `${(-projected.y * 0.5 + 0.5) * height}px`;
    });
  }
  function tick(now: number) {
    frame = 0;
    if (disposed || !visible || document.hidden || contextLost) return;
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    if (motion) {
      time += dt;
      rotation +=
        (targetRotation + Math.sin(time * 0.13) * 0.012 - rotation) *
        Math.min(1, dt * 4);
    } else rotation = targetRotation;
    renderFrame();
    if (motion) frame = requestAnimationFrame(tick);
  }
  function requestRender() {
    if (!frame && !disposed && visible && !document.hidden && !contextLost) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function resize() {
    width = container.clientWidth;
    height = container.clientHeight;
    const aspect = width / height,
      view = innerWidth < 760 ? 12.5 : 12.0;
    camera.left = (-view * aspect) / 2;
    camera.right = (view * aspect) / 2;
    camera.top = view / 2;
    camera.bottom = -view / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    requestRender();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  const visibilityObserver = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) requestRender();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    { rootMargin: "80px" },
  );
  visibilityObserver.observe(container);
  const onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else requestRender();
  };
  const onScroll = () => {
    scrollProgress = Math.min(window.scrollY / height, 1);
    if (motion) requestRender();
  };
  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX;
    totalDrag = 0;
    canvas.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (dragging) {
      const dx = e.clientX - lastX;
      totalDrag += Math.abs(dx);
      targetRotation = THREE.MathUtils.clamp(
        targetRotation + dx * 0.004,
        baseRotation - 0.6,
        baseRotation + 0.6,
      );
      lastX = e.clientX;
      requestRender();
    } else if (motion && e.pointerType === "mouse") {
      const rect = canvas.getBoundingClientRect();
      pointerX = (e.clientX - rect.left) / rect.width - 0.5;
      pointerY = (e.clientY - rect.top) / rect.height - 0.5;
    }
  };
  const onPointerUp = (e: PointerEvent) => {
    dragging = false;
    if (canvas.hasPointerCapture(e.pointerId))
      canvas.releasePointerCapture(e.pointerId);
    if (totalDrag > 5) requestRender();
  };
  const onPointerLeave = () => {
    pointerX = 0;
    pointerY = 0;
  };
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    onFailure();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("scroll", onScroll, { passive: true });
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("webglcontextlost", onContextLost);
  resize();
  renderFrame();
  requestRender();
  return {
    setMotion(value: boolean) {
      motion = value;
      if (!motion) {
        cancelAnimationFrame(frame);
        frame = 0;
        pointerX = 0;
        pointerY = 0;
        renderFrame();
      } else requestRender();
    },
    reset() {
      targetRotation = baseRotation;
      rotation = baseRotation;
      pointerX = 0;
      pointerY = 0;
      requestRender();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("scroll", onScroll);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          geometries.add(object.geometry);
          (Array.isArray(object.material)
            ? object.material
            : [object.material]
          ).forEach((m) => materials.add(m));
          if (object instanceof THREE.InstancedMesh) object.dispose();
        }
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
