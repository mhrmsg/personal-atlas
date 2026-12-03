import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { LightPool } from "./lighting";
import { celestialLocations } from "./celestial-content";
import { seededRandom } from "./terrain";
import { smooth } from "./motion";

export { celestialLocations } from "./celestial-content";

type Vec = [number, number, number];
type Update = (time: number, action: number) => void;

/** Parametric traditional Chinese concave roof with upturned flying corners (反宇飞檐). */
function sweptRoofGeometry(
  width: number,
  depth: number,
  height: number,
  upturn = 0.38,
  segX = 16,
  segZ = 14,
) {
  const geo = new THREE.BufferGeometry();
  const vertices: number[] = [];
  const indices: number[] = [];

  function point(ix: number, iz: number): Vec {
    const u = (ix / segX) * 2 - 1; // -1..1
    const v = (iz / segZ) * 2 - 1; // -1..1
    const ax = Math.abs(u),
      az = Math.abs(v);
    // Hip-and-gable / Wudian profile: flat ridge along center X, concave slope outward
    const ridgeSpan = 0.36;
    const dx = Math.max(0, (ax - ridgeSpan) / (1 - ridgeSpan));
    const slope = Math.max(dx, az);
    // Concave downward curve (反宇)
    let y = height * Math.pow(1 - slope, 1.48);
    // Corner flying-eave upturn (翼角起翘)
    const corner = Math.pow(ax * az, 1.85);
    y += upturn * corner;
    // Slight outward flare at the eaves
    const flare = 1 + corner * 0.08;
    return [u * (width * 0.5) * flare, y, v * (depth * 0.5) * flare];
  }

  for (let iz = 0; iz <= segZ; iz++) {
    for (let ix = 0; ix <= segX; ix++) {
      vertices.push(...point(ix, iz));
    }
  }
  const row = segX + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Faceted Song-dynasty Shan-Shui vertical rock pillar (斧劈皴山石肌理, zero NaN, submerged roots). */
function cragGeometry(
  radius: number,
  heightUpper: number,
  heightLower: number,
  seed: number,
) {
  const rng = seededRandom(seed);
  const radialSeg = 9; // Low-poly angular facets create authentic Chinese ink rock creases!
  const heightSeg = 10;
  const totalH = heightUpper + heightLower;
  const indexed = new THREE.CylinderGeometry(
    radius * 0.42,
    radius * 0.65,
    totalH,
    radialSeg,
    heightSeg,
    false,
  );
  const pos = indexed.attributes.position;
  const phase1 = rng() * 6.28,
    phase2 = rng() * 6.28;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, (y + totalH * 0.5) / totalH));
    const angle = Math.atan2(z, x);
    // Broad vertical cliff face tapering toward summit; base plunges straight down into cloud sea
    const profile =
      t > 0.72
        ? 1 - Math.pow((t - 0.72) / 0.28, 1.35) * 0.78
        : 0.78 + 0.22 * Math.sin(t * Math.PI * 0.85);
    const ridge =
      1 +
      0.26 * Math.sin(angle * 3 + phase1) +
      0.18 * Math.cos(angle * 4 + phase2 + t * 1.8);
    const r = radius * profile * ridge;
    const len = Math.hypot(x, z);
    if (len > 0.0001) {
      pos.setX(i, (x / len) * r);
      pos.setZ(i, (z / len) * r);
    }
    // Slight stepped cliff terraces
    const steppedY = t * totalH - heightLower;
    pos.setY(i, steppedY);
  }
  const faceted = indexed.toNonIndexed();
  indexed.dispose();
  faceted.computeVertexNormals();
  return faceted;
}

/** Depth-tested multi-layered FBM Sea of Clouds (zero Sobel outlines, silky soft intersections). */
export class CelestialClouds {
  scene = new THREE.Scene();
  material: THREE.ShaderMaterial;
  geometry = new THREE.PlaneGeometry(290, 290, 1, 1).rotateX(-Math.PI / 2);
  meshes: THREE.Mesh[] = [];
  constructor(depth: THREE.Texture) {
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: depth },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uTwilight: { value: 0 },
        uBlueprint: { value: 0 },
      },
      vertexShader: `attribute float aLayer;
        varying vec3 vWorld;varying float vDepth;varying float vLayer;
        void main(){
          vLayer=aLayer;
          vec4 wp=modelMatrix*vec4(position,1.);
          vWorld=wp.xyz;
          vec4 mv=viewMatrix*wp;
          vDepth=-mv.z/240.;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `varying vec3 vWorld;varying float vDepth;varying float vLayer;
        uniform sampler2D tDepth;uniform vec2 uResolution;
        uniform float uTime;uniform float uOpacity;uniform float uTwilight;uniform float uBlueprint;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453123);}
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
        }
        float fbm(vec2 p){
          float v=0.,a=.52;
          mat2 rot=mat2(.8,-.6,.6,.8);
          for(int i=0;i<4;i++){v+=a*noise(p);p=rot*p*2.03+vec2(11.3,7.7);a*=.5;}
          return v;
        }
        void main(){
          if(uOpacity<=.002)discard;
          float sceneDepth=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;
          // Soft depth feather where mountains and jade piers emerge from the cloud sea
          float intersection=clamp((sceneDepth-vDepth)*36.,0.,1.);
          if(intersection<=.002)discard;

          vec2 drift=vec2(uTime*(.45+vLayer*.15),-uTime*(.20+vLayer*.08));
          vec2 uv=(vWorld.xz+drift)*(.025+vLayer*.004);
          float warp=fbm(uv*.78+vec2(3.4,8.1));
          float n=fbm(uv+vec2(warp*1.15,-warp*.85)+vLayer*4.7);
          float billow=smoothstep(.24,.72,n);

          float radial=1.-smoothstep(58.,142.,length(vWorld.xz));
          float alpha=billow*intersection*radial*(.76-vLayer*.11)*uOpacity;
          if(alpha<=.003)discard;

          // Qiguang palette: luminous pure-white cloud crests & soft celadon-jade mist troughs
          vec3 dayCrest=vec3(.99,.995,.99);
          vec3 dayTrough=vec3(.78,.86,.86);
          vec3 duskCrest=vec3(.28,.36,.47);
          vec3 duskTrough=vec3(.14,.19,.26);
          vec3 blueCrest=vec3(.24,.45,.62);
          vec3 blueTrough=vec3(.12,.26,.38);

          vec3 crest=mix(dayCrest,duskCrest,uTwilight);
          crest=mix(crest,blueCrest,uBlueprint);
          vec3 trough=mix(dayTrough,duskTrough,uTwilight);
          trough=mix(trough,blueTrough,uBlueprint);

          vec3 col=mix(trough,crest,smoothstep(.35,.78,n));
          gl_FragColor=vec4(col,alpha);
          #include <colorspace_fragment>
        }`,
    });

    const heights = [1.35, 0.15, -1.2, -2.8];
    heights.forEach((y, idx) => {
      const g = this.geometry.clone();
      const count = g.attributes.position.count;
      const layerAttr = new Float32Array(count).fill(idx);
      g.setAttribute("aLayer", new THREE.BufferAttribute(layerAttr, 1));
      const m = new THREE.Mesh(g, this.material);
      m.position.y = y;
      m.renderOrder = idx;
      this.scene.add(m);
      this.meshes.push(m);
    });
  }
  resize(w: number, h: number, dpr: number) {
    this.material.uniforms.uResolution.value.set(
      Math.floor(w * dpr),
      Math.floor(h * dpr),
    );
  }
  update(time: number, opacity: number, twilight: number, blueprint: number) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uOpacity.value = opacity;
    this.material.uniforms.uTwilight.value = twilight;
    this.material.uniforms.uBlueprint.value = blueprint;
  }
  dispose() {
    this.meshes.forEach((m) => m.geometry.dispose());
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Build the complete Realm II: Qiguang Celestial Cloud Palace & Mountain-Sea Sanctuary. */
export function createCelestialRealm(materials: THREE.ShaderMaterial[]) {
  const root = new THREE.Group();
  root.name = "Qiguang Celestial Sanctuary";
  root.visible = false;

  const updates: Update[][] = [[], [], [], []];
  const ambientUpdates: ((time: number) => void)[] = [];
  const lightPools: LightPool[] = [];
  const stageGroups: THREE.Group[] = [];

  // Material indices in createInkMaterial
  const foliage = 2,
    roofSlate = 3,
    jade = 4, // pure luminous white jade
    water = 5,
    ink = 6,
    stone = 7,
    cinnabar = 8,
    celadon = 9,
    skin = 10,
    warm = 14;

  function group(parent: THREE.Object3D, p: Vec = [0, 0, 0], dynamic = false) {
    const g = new THREE.Group();
    g.position.set(...p);
    g.userData.dynamic = dynamic;
    parent.add(g);
    return g;
  }
  function shape(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    mat: number,
    p: Vec = [0, 0, 0],
  ) {
    const m = new THREE.Mesh(geometry, materials[mat]);
    m.position.set(...p);
    parent.add(m);
    return m;
  }
  const box = (p: THREE.Object3D, size: Vec, at: Vec, m = jade) =>
    shape(p, new THREE.BoxGeometry(...size), m, at);
  const cyl = (
    p: THREE.Object3D,
    r: number,
    h: number,
    at: Vec,
    m = jade,
    top = r,
    seg = 16,
  ) => shape(p, new THREE.CylinderGeometry(top, r, h, seg), m, at);
  const ball = (p: THREE.Object3D, r: number, at: Vec, m = jade) =>
    shape(p, new THREE.SphereGeometry(r, 12, 10), m, at);

  function rod(p: THREE.Object3D, a: Vec, b: Vec, r = 0.06, mat = ink) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const v = end.clone().sub(start);
    const o = cyl(p, r, v.length(), [0, 0, 0], mat, r, 10);
    o.position.copy(start).add(end).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    return o;
  }

  /** Ancient cliffside pine tree with horizontal cloud-pad needles (迎客奇松). */
  function ancientPine(
    parent: THREE.Object3D,
    at: Vec,
    scale = 1,
    lean = 0.35,
    yaw = 0,
  ) {
    const g = group(parent, at);
    g.rotation.y = yaw;
    g.scale.setScalar(scale);
    rod(g, [0, 0, 0], [lean * 0.9, 1.55, 0], 0.14, roofSlate);
    rod(
      g,
      [lean * 0.9, 1.5, 0],
      [lean * 2.1, 2.55, 0.25],
      0.1,
      roofSlate,
    );
    rod(
      g,
      [lean * 0.85, 1.45, 0],
      [-lean * 0.65, 2.25, -0.35],
      0.08,
      roofSlate,
    );
    const pads: [Vec, Vec][] = [
      [
        [lean * 2.35, 2.68, 0.28],
        [1.45, 0.24, 1.05],
      ],
      [
        [lean * 1.45, 3.05, -0.05],
        [1.25, 0.22, 0.95],
      ],
      [
        [-lean * 0.75, 2.38, -0.38],
        [1.1, 0.2, 0.85],
      ],
      [
        [lean * 0.45, 3.38, 0.12],
        [0.95, 0.2, 0.82],
      ],
    ];
    for (const [pos, sz] of pads) {
      const pad = cyl(g, sz[0] * 0.5, sz[1], pos, foliage, sz[0] * 0.42, 12);
      pad.scale.z = sz[2] / sz[0];
    }
  }

  /** Classical stone/jade palace lantern (白玉宫灯). */
  function jadeLantern(parent: THREE.Object3D, at: Vec, h = 2.2) {
    const g = group(parent, at);
    cyl(g, 0.24, 0.16, [0, 0.08, 0], stone, 0.2);
    cyl(g, 0.08, h - 0.5, [0, (h - 0.5) * 0.5 + 0.16, 0], jade);
    box(g, [0.38, 0.08, 0.38], [0, h - 0.34, 0], stone);
    box(g, [0.24, 0.32, 0.24], [0, h - 0.14, 0], warm);
    const cap = shape(
      g,
      sweptRoofGeometry(0.68, 0.68, 0.26, 0.1, 8, 8),
      roofSlate,
      [0, h + 0.02, 0],
    );
    cap.rotation.y = 0;
  }

  /** Minimalist robed immortal / traveler figure ("身定衣飘"). */
  function scholarFigure(parent: THREE.Object3D, at: Vec, yaw = 0) {
    const g = group(parent, at, true);
    g.rotation.y = yaw;
    // Flowing white-jade & celadon long robe
    const skirt = cyl(g, 0.42, 1.15, [0, 0.58, 0], jade, 0.22, 14);
    skirt.scale.z = 0.72;
    const robeTop = cyl(g, 0.28, 0.62, [0, 1.32, 0], celadon, 0.22, 12);
    robeTop.scale.z = 0.72;
    // Wide sleeves
    for (const side of [-1, 1]) {
      const sleeve = box(
        g,
        [0.18, 0.52, 0.28],
        [side * 0.3, 1.2, 0.06],
        jade,
      );
      sleeve.rotation.z = side * 0.22;
    }
    // Head & topknot (发髻)
    ball(g, 0.22, [0, 1.82, 0], skin);
    const hair = ball(g, 0.23, [0, 1.9, -0.03], ink);
    hair.scale.set(0.92, 0.68, 0.92);
    cyl(g, 0.065, 0.14, [0, 2.12, -0.02], ink, 0.05, 10);
    // Flowing sash ribbon in the mountain breeze
    const sash = group(g, [0.18, 1.05, -0.14], true);
    box(sash, [0.08, 0.72, 0.025], [0, -0.34, -0.1], jade).rotation.x = 0.28;
    ambientUpdates.push((time) => {
      sash.rotation.x = 0.22 + Math.sin(time * 1.9) * 0.16;
      sash.rotation.z = 0.12 + Math.cos(time * 1.5) * 0.1;
    });
    return g;
  }

  /** White-jade balustrade run with carved posts (汉白玉栏杆望柱). */
  function balustrade(
    parent: THREE.Object3D,
    from: Vec,
    to: Vec,
    posts = 5,
  ) {
    const a = new THREE.Vector3(...from),
      b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const rail = group(parent, [mid.x, mid.y, mid.z]);
    rail.rotation.y = yaw;
    box(rail, [0.14, 0.12, len], [0, 0.06, 0], stone);
    box(rail, [0.08, 0.42, len], [0, 0.34, 0], jade);
    box(rail, [0.16, 0.08, len + 0.1], [0, 0.6, 0], jade);
    for (let i = 0; i <= posts; i++) {
      const t = i / posts - 0.5;
      const pz = t * len;
      box(rail, [0.2, 0.78, 0.2], [0, 0.39, pz], jade);
      ball(rail, 0.1, [0, 0.84, pz], jade);
    }
  }

  /** Classical hall with columns, brackets, and sweeping flying eaves (飞檐殿宇). */
  function celestialHall(
    parent: THREE.Object3D,
    at: Vec,
    w: number,
    d: number,
    wallH: number,
    roofH: number,
    doubleEave = true,
    yaw = 0,
  ) {
    const g = group(parent, at);
    g.rotation.y = yaw;
    // Inner chamber walls & warm glowing lattice doors
    box(g, [w * 0.78, wallH, d * 0.74], [0, wallH * 0.5, 0], jade);
    box(
      g,
      [w * 0.28, wallH * 0.76, d * 0.76],
      [0, wallH * 0.42, 0],
      warm,
    );
    box(
      g,
      [w * 0.8, wallH * 0.68, d * 0.24],
      [0, wallH * 0.42, 0],
      warm,
    );

    // Perimeter colonnade pillars
    const colsX = Math.max(3, Math.round(w / 2.2));
    const colsZ = Math.max(2, Math.round(d / 2.2));
    for (let i = 0; i <= colsX; i++) {
      const px = ((i / colsX) - 0.5) * (w * 0.88);
      for (const side of [-1, 1]) {
        const pz = side * d * 0.43;
        cyl(g, 0.14, wallH, [px, wallH * 0.5, pz], cinnabar, 0.125, 12);
        box(g, [0.34, 0.12, 0.34], [px, 0.06, pz], stone);
      }
    }
    for (let j = 1; j < colsZ; j++) {
      const pz = ((j / colsZ) - 0.5) * (d * 0.86);
      for (const side of [-1, 1]) {
        const px = side * w * 0.44;
        cyl(g, 0.14, wallH, [px, wallH * 0.5, pz], cinnabar, 0.125, 12);
      }
    }

    // Architrave & bracket frieze (斗拱额枋)
    box(g, [w * 0.94, 0.26, d * 0.9], [0, wallH + 0.1, 0], stone);

    if (doubleEave) {
      // Lower skirt eave (重檐下层檐)
      shape(
        g,
        sweptRoofGeometry(w * 1.28, d * 1.26, roofH * 0.55, 0.36, 16, 14),
        roofSlate,
        [0, wallH + 0.16, 0],
      );
      // Upper clerestory & main sweeping roof (重檐上层庑殿顶)
      box(
        g,
        [w * 0.68, roofH * 0.52, d * 0.64],
        [0, wallH + roofH * 0.46, 0],
        jade,
      );
      shape(
        g,
        sweptRoofGeometry(w * 1.08, d * 1.06, roofH * 0.88, 0.46, 18, 16),
        roofSlate,
        [0, wallH + roofH * 0.68, 0],
      );
      // Golden/warm ridge beam & Chiwen finials (正脊与鸱吻)
      const ridgeY = wallH + roofH * 1.56;
      box(g, [w * 0.39, 0.18, 0.18], [0, ridgeY, 0], warm);
      for (const side of [-1, 1]) {
        box(g, [0.22, 0.42, 0.22], [side * w * 0.2, ridgeY + 0.16, 0], warm);
      }
    } else {
      shape(
        g,
        sweptRoofGeometry(w * 1.24, d * 1.22, roofH, 0.34, 14, 12),
        roofSlate,
        [0, wallH + 0.16, 0],
      );
      box(g, [w * 0.42, 0.15, 0.15], [0, wallH + roofH + 0.16, 0], warm);
    }
    return g;
  }

  // =========================================================================
  // 0. Distant Ring of Misty Shan-Shui Peaks (远山青黛群峰，营造“巨而不乱”的天地纵深)
  // =========================================================================
  const backdrop = new THREE.Group();
  const distantPeaks: [number, number, number, number, number, number][] = [
    [-58, -42, 11, 24, 12, 101],
    [-34, -58, 13, 30, 14, 202],
    [36, -56, 12.5, 28, 14, 303],
    [62, -36, 10.5, 22, 12, 404],
    [-64, 8, 9.5, 18, 11, 505],
    [66, 26, 9, 17, 11, 606],
    [-18, 52, 8.5, 14, 10, 707],
    [34, 48, 8, 13, 10, 808],
  ];
  distantPeaks.forEach(([px, pz, r, hu, hl, seed], i) => {
    const mat = i % 2 === 0 ? celadon : stone;
    shape(backdrop, cragGeometry(r, hu, hl, seed), mat, [px, 0, pz]);
  });
  root.add(backdrop);

  // =========================================================================
  // Stage 01: 问松 · 听涛石亭 (Cliffside Pine & Cloud-Viewing Pavilion)
  // =========================================================================
  const s1 = new THREE.Group();
  s1.position.set(
    celestialLocations[0].x,
    celestialLocations[0].y,
    celestialLocations[0].z,
  );
  shape(s1, cragGeometry(8.8, 3.2, 14, 1101), celadon, [0, -2.6, 0]);
  shape(s1, cragGeometry(5.2, 2.4, 9, 1102), stone, [4.8, -2.8, -2.6]);
  // Flat stone cliff terrace & stepped path
  cyl(s1, 6.2, 0.55, [0, -0.22, 0], stone, 6.5, 10);
  cyl(s1, 5.6, 0.14, [0, 0.08, 0], jade, 5.8, 10);

  // Hexagonal Cloud-Viewing Pavilion (六角飞檐观云亭)
  const pav = group(s1, [-1.4, 0.15, -1.2]);
  cyl(pav, 2.55, 0.36, [0, 0.18, 0], jade, 2.4, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const rx = Math.cos(a) * 1.95,
      rz = Math.sin(a) * 1.95;
    cyl(pav, 0.1, 2.45, [rx, 1.58, rz], cinnabar, 0.09, 10);
  }
  const pavRoof = shape(
    pav,
    new THREE.ConeGeometry(3.15, 1.65, 6),
    roofSlate,
    [0, 3.55, 0],
  );
  pavRoof.rotation.y = Math.PI / 6;
  ball(pav, 0.18, [0, 4.45, 0], warm);
  // Stone Go/tea table & stools inside pavilion
  cyl(pav, 0.65, 0.08, [0, 0.92, 0], stone, 0.65, 12);
  cyl(pav, 0.22, 0.55, [0, 0.62, 0], stone, 0.28, 10);
  for (const sx of [-0.92, 0.92])
    cyl(pav, 0.22, 0.42, [sx, 0.55, 0.2], jade, 0.2, 10);

  // Iconic cliff-leaning Welcome Pine overhanging the cloud sea
  ancientPine(s1, [3.2, 0.12, 2.1], 1.35, 0.58, -0.35);
  ancientPine(s1, [-4.4, 0.1, -2.4], 0.95, -0.32, 0.8);
  jadeLantern(s1, [2.1, 0.15, -2.6], 2.1);
  scholarFigure(s1, [1.5, 0.15, 1.9], 0.65);
  lightPools.push({
    position: [
      celestialLocations[0].x + 2.1,
      celestialLocations[0].y + 0.2,
      celestialLocations[0].z - 2.6,
    ],
    size: [3.2, 3.2],
  });

  // Interactive Cliffside Crane that takes flight when triggered
  const perchedCrane = group(s1, [4.2, 0.22, 0.4], true);
  cyl(perchedCrane, 0.18, 0.48, [0, 0.55, 0], jade, 0.12, 10).rotation.x = 0.35;
  rod(perchedCrane, [0, 0.72, 0.12], [0, 1.28, 0.28], 0.045, jade);
  ball(perchedCrane, 0.09, [0, 1.34, 0.32], jade);
  rod(perchedCrane, [0, 1.34, 0.38], [0, 1.3, 0.64], 0.02, cinnabar);
  rod(perchedCrane, [-0.06, 0.02, 0], [-0.06, 0.48, 0], 0.02, ink);
  rod(perchedCrane, [0.06, 0.02, 0], [0.06, 0.48, 0], 0.02, ink);
  const cWings: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const w = group(perchedCrane, [side * 0.12, 0.65, 0], true);
    box(w, [0.85, 0.03, 0.38], [side * 0.42, 0, 0], jade);
    box(w, [0.26, 0.032, 0.34], [side * 0.82, 0, -0.02], ink);
    w.rotation.z = -side * 1.15;
    cWings.push(w);
  }
  updates[0].push((time, action) => {
    const fly = action > 0 ? Math.sin(Math.min(action / 6, 1) * Math.PI) : 0;
    const arc = (action / 6) * Math.PI * 2;
    perchedCrane.position.set(
      4.2 + Math.sin(arc) * fly * 3.8,
      0.22 + fly * 3.6,
      0.4 + (1 - Math.cos(arc)) * fly * 2.2,
    );
    perchedCrane.rotation.y = fly > 0.02 ? arc + 0.6 : 0.4 + Math.sin(time * 0.8) * 0.08;
    cWings.forEach((w, idx) => {
      const side = idx === 0 ? -1 : 1;
      w.rotation.z =
        fly > 0.02
          ? Math.sin(time * 7.5) * 0.55 * side
          : -side * 1.15;
    });
  });
  stageGroups.push(s1);
  root.add(s1);

  // =========================================================================
  // Stage 02: 渡云 · 白玉长桥与南天双阙 (Twin Jade Que Gates & Cloud Bridge)
  // =========================================================================
  const s2 = new THREE.Group();
  s2.position.set(
    celestialLocations[1].x,
    celestialLocations[1].y,
    celestialLocations[1].z,
  );
  // North & south floating stone bridgehead piers plunging into the clouds
  for (const sz of [-11.5, 11.5]) {
    shape(s2, cragGeometry(5.6, 1.8, 13, sz > 0 ? 2201 : 2202), stone, [
      0,
      -2.2,
      sz,
    ]);
    box(s2, [7.8, 1.1, 6.2], [0, -0.45, sz], jade);
  }

  // Twin Celestial Que Gate Towers (南天汉白玉双阙) at the southern entrance
  for (const side of [-1, 1]) {
    const qx = side * 4.4,
      qz = 10.6;
    // Tall battered white-jade Que shaft + sub-que (母子阙)
    box(s2, [2.2, 5.4, 2.2], [qx, 2.7, qz], jade);
    box(s2, [2.5, 0.35, 2.5], [qx, 0.18, qz], stone);
    shape(
      s2,
      sweptRoofGeometry(3.2, 3.2, 1.15, 0.34, 12, 12),
      roofSlate,
      [qx, 5.45, qz],
    );
    box(s2, [0.85, 0.14, 0.14], [qx, 6.62, qz], warm);
    // Inner subsidiary Que
    const subX = side * 2.95;
    box(s2, [1.25, 3.5, 1.4], [subX, 1.75, qz], jade);
    shape(
      s2,
      sweptRoofGeometry(1.9, 2.0, 0.78, 0.24, 10, 10),
      roofSlate,
      [subX, 3.52, qz],
    );
  }

  // Sweeping Parabolic White-Jade Arched Bridge spanning z = -10.5 .. +10.5
  const bridgeSegs = 16;
  for (let i = 0; i < bridgeSegs; i++) {
    const t0 = i / bridgeSegs,
      t1 = (i + 1) / bridgeSegs,
      tm = (t0 + t1) * 0.5;
    const z0 = (t0 - 0.5) * 21,
      z1 = (t1 - 0.5) * 21,
      zm = (z0 + z1) * 0.5;
    const archY = Math.cos((tm - 0.5) * Math.PI) * 2.35;
    const slope = -Math.atan2(
      Math.cos((t1 - 0.5) * Math.PI) * 2.35 -
        Math.cos((t0 - 0.5) * Math.PI) * 2.35,
      z1 - z0,
    );
    const deck = group(s2, [0, archY, zm]);
    deck.rotation.x = slope;
    box(deck, [4.2, 0.36, 1.48], [0, 0, 0], jade);
    box(deck, [4.45, 0.1, 1.5], [0, 0.2, 0], stone);
    for (const side of [-1, 1]) {
      box(deck, [0.14, 0.52, 1.48], [side * 1.98, 0.46, 0], jade);
      if (i % 2 === 0) {
        box(deck, [0.22, 0.76, 0.22], [side * 1.98, 0.58, 0], jade);
        ball(
          deck,
          0.095,
          [side * 1.98, 1.02, 0],
          i === 8 || i === 6 || i === 10 ? warm : jade,
        );
      }
    }
  }
  // Central bridge lanterns that pulse warmly during performance
  const bridgeLamps: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const bl = group(s2, [side * 2.05, 2.55, 0], true);
    cyl(bl, 0.06, 1.15, [0, 0.58, 0], stone);
    ball(bl, 0.18, [0, 1.24, 0], warm);
    bridgeLamps.push(bl);
  }
  // Solitary white-robed figure standing near bridge crest gazing toward the Celestial Hall
  scholarFigure(s2, [0, 2.52, 1.2], Math.PI);
  lightPools.push({
    position: [
      celestialLocations[1].x,
      celestialLocations[1].y + 2.55,
      celestialLocations[1].z,
    ],
    size: [4.6, 5.2],
  });
  updates[1].push((_time, action) => {
    const glow = action > 0 ? Math.sin(Math.min(action / 6, 1) * Math.PI) : 0;
    bridgeLamps.forEach((bl) => {
      bl.scale.setScalar(1 + glow * 0.22);
    });
  });
  stageGroups.push(s2);
  root.add(s2);

  // =========================================================================
  // Stage 03: 听瀑 · 悬山清音 (Floating Celadon Crag & Plunging Silver Waterfall)
  // =========================================================================
  const s3 = new THREE.Group();
  s3.position.set(
    celestialLocations[2].x,
    celestialLocations[2].y,
    celestialLocations[2].z,
  );
  // Towering main floating crag + recessed cliff pedestal under waterside gallery (no floor poke!)
  shape(s3, cragGeometry(6.8, 9.2, 13.5, 3301), celadon, [2.2, -1.2, -2.2]);
  shape(s3, cragGeometry(4.8, 1.8, 11.5, 3302), stone, [-3.4, -1.75, 1.6]);

  // Cliffside viewing terrace & waterside pavilion
  box(s3, [6.4, 0.45, 5.2], [-3.2, 0.2, 1.6], jade);
  balustrade(s3, [-6.2, 0.42, 4.05], [-0.2, 0.42, 4.05], 4);
  balustrade(s3, [-6.2, 0.42, -0.8], [-6.2, 0.42, 4.05], 3);
  celestialHall(s3, [-3.5, 0.42, 0.8], 4.2, 3.4, 2.2, 1.45, false, 0.18);
  scholarFigure(s3, [-1.4, 0.44, 2.8], 0.75);
  // Summit pine anchored solidly into main peak crest
  ancientPine(s3, [2.1, 6.2, -2.1], 1.05, -0.35, 0.4);
  ancientPine(s3, [-5.5, 0.42, -1.3], 0.88, -0.28, 1.1);

  // Upper spring basin & plunging silver waterfall ribbon into the cloud sea
  cyl(s3, 1.6, 0.14, [1.6, 5.2, -0.4], water, 1.6, 14);
  const cascade = group(s3, [1.2, 0.2, 1.15], true);
  const fallGeo = new THREE.PlaneGeometry(1.75, 11.8, 6, 28);
  const fallMesh = new THREE.Mesh(fallGeo, materials[water]);
  fallMesh.position.set(0, -0.6, 0);
  fallMesh.rotation.x = -0.14;
  cascade.add(fallMesh);

  // Orbiting satellite floating monoliths (伴生浮石)
  const monoliths: THREE.Group[] = [];
  const monoCoords: [Vec, number][] = [
    [[-7.8, 1.8, -2.6], 1.5],
    [[6.8, 3.2, 3.8], 1.25],
    [[4.5, -0.4, 6.2], 1.1],
  ];
  monoCoords.forEach(([pos, r], idx) => {
    const mg = group(s3, pos, true);
    shape(mg, cragGeometry(r, r * 1.6, r * 2.3, 3400 + idx), celadon, [0, 0, 0]);
    monoliths.push(mg);
  });

  updates[2].push((time, action) => {
    const surge = action > 0 ? Math.sin(Math.min(action / 6, 1) * Math.PI) : 0;
    cascade.scale.x = 1 + surge * 0.38;
    monoliths.forEach((m, i) => {
      m.position.y =
        monoCoords[i][0][1] +
        Math.sin(time * 0.9 + i * 2.1) * (0.28 + surge * 0.55);
    });
  });
  stageGroups.push(s3);
  root.add(s3);

  // =========================================================================
  // Stage 04: 栖光 · 云顶天阙 (Summit Jade Celestial Palace)
  // =========================================================================
  const s4 = new THREE.Group();
  s4.position.set(
    celestialLocations[3].x,
    celestialLocations[3].y,
    celestialLocations[3].z,
  );
  // Colossal summit floating mountain foundation
  shape(s4, cragGeometry(15.5, 2.5, 19, 4401), stone, [0, -3.6, -1.5]);

  // Three-tiered White-Jade Sumeru Terrace (三层汉白玉须弥座)
  const tiers: [number, number, number, number][] = [
    [21, 16, 1.1, 0],
    [16.6, 12.6, 1.05, 1.1],
    [12.6, 9.4, 1.0, 2.15],
  ];
  tiers.forEach(([tw, td, th, ty]) => {
    box(s4, [tw, th, td], [0, ty + th * 0.5, 0], jade);
    box(s4, [tw + 0.45, 0.16, td + 0.45], [0, ty + th, 0], stone);
    balustrade(
      s4,
      [-tw * 0.48, ty + th + 0.08, td * 0.48],
      [-2.4, ty + th + 0.08, td * 0.48],
      3,
    );
    balustrade(
      s4,
      [2.4, ty + th + 0.08, td * 0.48],
      [tw * 0.48, ty + th + 0.08, td * 0.48],
      3,
    );
  });

  // Grand Imperial Stairway (云顶白玉御道长阶) descending southward toward the Jade Bridge
  for (let step = 0; step < 14; step++) {
    const sy = 3.05 - step * 0.24;
    const sz = 4.8 + step * 0.62;
    box(s4, [4.5, 0.24, 0.68], [0, sy, sz], jade);
  }
  // Carved cloud-ramp center slab (丹陛御路) & flanking stair rails
  rod(s4, [-2.35, 3.45, 4.7], [-2.35, 0.1, 13.2], 0.14, jade);
  rod(s4, [2.35, 3.45, 4.7], [2.35, 0.1, 13.2], 0.14, jade);

  // Main Double-Eave Hall of Resting Light (重檐庑殿主阙)
  celestialHall(s4, [0, 3.16, -0.8], 9.6, 6.4, 3.4, 2.65, true, 0);

  // Animated Celestial Gate Leaves that part open to reveal inner golden light
  const leftDoor = group(s4, [-0.95, 3.18, 1.66], true);
  box(leftDoor, [0.92, 2.4, 0.08], [0.46, 1.2, 0], cinnabar);
  const rightDoor = group(s4, [0.95, 3.18, 1.66], true);
  box(rightDoor, [0.92, 2.4, 0.08], [-0.46, 1.2, 0], cinnabar);

  // Flanking East & West Side Pavilions (东西配殿与飞廊)
  for (const side of [-1, 1]) {
    celestialHall(
      s4,
      [side * 7.6, 1.12, 1.4],
      3.8,
      3.4,
      2.2,
      1.45,
      false,
      side * -Math.PI * 0.5,
    );
    jadeLantern(s4, [side * 3.8, 3.16, 3.6], 2.35);
    ancientPine(s4, [side * 9.2, 0.1, 5.2], 1.1, side * 0.38, side * -0.4);
  }
  scholarFigure(s4, [0, 3.18, 3.5], Math.PI);

  lightPools.push({
    position: [
      celestialLocations[3].x,
      celestialLocations[3].y + 3.2,
      celestialLocations[3].z + 2.2,
    ],
    size: [6.8, 5.4],
  });

  updates[3].push((_time, action) => {
    const open = action > 0 ? Math.sin(Math.min(action / 6, 1) * Math.PI) : 0;
    leftDoor.rotation.y = -open * 1.25;
    rightDoor.rotation.y = open * 1.25;
  });
  stageGroups.push(s4);
  root.add(s4);

  // =========================================================================
  // Consolidate static meshes in each stage & backdrop for minimal draw calls
  // =========================================================================
  function consolidate(target: THREE.Object3D) {
    target.updateWorldMatrix(true, true);
    const batches = new Map<THREE.Material, THREE.Mesh[]>();
    const visit = (o: THREE.Object3D) => {
      for (const child of [...o.children]) {
        if (child.userData.dynamic) {
          consolidate(child);
          continue;
        }
        if (child instanceof THREE.Mesh) {
          const mat = child.material as THREE.Material;
          const list = batches.get(mat) ?? [];
          list.push(child);
          batches.set(mat, list);
        } else visit(child);
      }
    };
    visit(target);
    const inverse = target.matrixWorld.clone().invert();
    for (const [mat, meshes] of batches) {
      const geometries = meshes.map((mesh) => {
        const g = mesh.geometry.index
          ? mesh.geometry.toNonIndexed()
          : mesh.geometry.clone();
        g.deleteAttribute("uv");
        g.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
        mesh.removeFromParent();
        mesh.geometry.dispose();
        return g;
      });
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((g) => g.dispose());
      if (merged) target.add(new THREE.Mesh(merged, mat));
    }
  }
  consolidate(backdrop);
  stageGroups.forEach(consolidate);

  // =========================================================================
  // Soaring Immortal White Cranes circling gracefully across the sky (云间仙鹤)
  // =========================================================================
  const craneCount = 5;
  const craneGeo = new THREE.BufferGeometry();
  const craneVerts = new Float32Array(craneCount * 18);
  craneGeo.setAttribute("position", new THREE.BufferAttribute(craneVerts, 3));
  const skyCranes = new THREE.Mesh(craneGeo, materials[jade]);
  skyCranes.frustumCulled = false;
  root.add(skyCranes);

  function update(time: number, actions: number[]) {
    ambientUpdates.forEach((fn) => fn(time));
    updates.forEach((list, idx) =>
      list.forEach((fn) => fn(time, actions[idx] ?? 0)),
    );

    // Slow, majestic crane flight ("静中取动")
    for (let i = 0; i < craneCount; i++) {
      const a = time * 0.052 + i * 1.256;
      const r = 28 + (i % 2) * 11;
      const cx = Math.cos(a) * r;
      const cz = -6 + Math.sin(a * 0.85) * (r * 0.72);
      const cy = 17.5 + Math.sin(time * 0.6 + i * 1.7) * 1.6;
      // Tangent heading
      const tx = -Math.sin(a),
        tz = Math.cos(a * 0.85) * 0.85;
      const len = Math.hypot(tx, tz) || 1;
      const fx = tx / len,
        fz = tz / len;
      const rx = -fz,
        rz = fx;
      const wing = Math.sin(time * 3.1 + i * 1.3) * 0.42;
      const span = 0.95;
      const off = i * 18;
      craneVerts.set(
        [
          // Left wing
          cx - rx * span,
          cy + wing,
          cz - rz * span,
          cx + fx * 0.52,
          cy,
          cz + fz * 0.52,
          cx - fx * 0.42,
          cy,
          cz - fz * 0.42,
          // Right wing
          cx + fx * 0.52,
          cy,
          cz + fz * 0.52,
          cx + rx * span,
          cy + wing,
          cz + rz * span,
          cx - fx * 0.42,
          cy,
          cz - fz * 0.42,
        ],
        off,
      );
    }
    craneGeo.attributes.position.needsUpdate = true;
  }
  update(0, [0, 0, 0, 0]);

  return {
    root,
    groups: stageGroups,
    lightPools,
    update,
  };
}
