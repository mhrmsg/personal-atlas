import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { LightPool } from "./lighting";
import { smooth } from "./motion";

type Update = (time: number, action: number) => void;
type Vec = [number, number, number];

// Four richly detailed miniature stages with articulated characters and interactive 3D performances.
export function createLandmarks(materials: THREE.ShaderMaterial[]) {
  const updates: Update[][] = [[], [], [], []];
  let stage = 0;
  const groups: THREE.Group[] = [];
  const lightPools: LightPool[][] = [[], [], [], []];
  const palette = {
    stone: 7,
    ink: 6,
    clay: 8,
    sage: 9,
    skin: 10,
    paper: 4,
    water: 5,
  };
  const { stone, ink, clay, sage, skin, paper, water } = palette;
  const warm = 14;
  function shadow(
    parent: THREE.Object3D,
    x: number,
    z: number,
    w: number,
    d: number,
    y = 0.05,
  ) {
    const geo = new THREE.PlaneGeometry(w, d);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, materials[13]);
    mesh.position.set(x, y, z);
    parent.add(mesh);
  }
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
    p: Vec,
  ) {
    const m = new THREE.Mesh(geometry, materials[mat]);
    m.position.set(...p);
    parent.add(m);
    return m;
  }
  const box = (p: THREE.Object3D, size: Vec, at: Vec, m = stone) =>
    shape(p, new THREE.BoxGeometry(...size), m, at);
  const cyl = (
    p: THREE.Object3D,
    r: number,
    h: number,
    at: Vec,
    m = ink,
    top = r,
  ) => shape(p, new THREE.CylinderGeometry(top, r, h, 16), m, at);
  const ball = (p: THREE.Object3D, r: number, at: Vec, m = skin) =>
    shape(p, new THREE.SphereGeometry(r, 12, 10), m, at);
  const ring = (
    p: THREE.Object3D,
    r: number,
    thickness: number,
    at: Vec,
    m = ink,
  ) => shape(p, new THREE.TorusGeometry(r, thickness, 6, 48), m, at);
  function rod(p: THREE.Object3D, a: Vec, b: Vec, r = 0.045, mat = ink) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const v = end.clone().sub(start);
    const o = cyl(p, r, v.length(), [0, 0, 0], mat);
    o.position.copy(start).add(end).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    return o;
  }
  function plant(p: THREE.Object3D, x: number, z: number, y = 0, scale = 1) {
    shadow(p, x, z, 1.6 * scale, 1.4 * scale, y + 0.05);
    const g = group(p, [x, y, z]);
    g.scale.setScalar(scale);
    cyl(g, 0.35, 0.55, [0, 0.275, 0], clay, 0.45);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        r = i === 0 ? 0 : 0.34;
      rod(
        g,
        [0, 0.45, 0],
        [Math.cos(a) * r, 1.1 + i * 0.08, Math.sin(a) * r],
        0.025,
        sage,
      );
      const leaf = ball(
        g,
        0.29,
        [Math.cos(a) * r, 1.1 + i * 0.08, Math.sin(a) * r],
        sage,
      );
      leaf.scale.set(0.45, 1.5, 0.8);
      leaf.rotation.z = Math.cos(a) * 0.6;
    }
  }
  function book(p: THREE.Object3D, at: Vec, mat = clay) {
    const g = group(p, at);
    box(g, [0.45, 0.055, 0.6], [0, 0, 0], mat);
    box(g, [0.4, 0.08, 0.56], [0, 0.065, 0], paper);
    box(g, [0.45, 0.035, 0.6], [0, 0.12, 0], mat);
    return g;
  }
  function mug(p: THREE.Object3D, at: Vec, withSteam = false) {
    const g = group(p, at);
    cyl(g, 0.13, 0.25, [0, 0.125, 0], paper);
    cyl(g, 0.095, 0.008, [0, 0.253, 0], ink);
    ring(g, 0.09, 0.023, [0.14, 0.14, 0], paper);
    if (withSteam) {
      const wisps: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const w = ball(p, 0.045, [at[0], at[1] + 0.36 + i * 0.16, at[2]], paper);
        w.userData.dynamic = true;
        wisps.push(w);
      }
      updates[stage].push((time) => {
        wisps.forEach((w, i) => {
          const cycle = (time * 0.45 + i * 0.33) % 1;
          w.position.set(
            at[0] + Math.sin(time * 1.8 + i * 2) * 0.06,
            at[1] + 0.32 + cycle * 0.62,
            at[2] + Math.cos(time * 1.5 + i) * 0.04,
          );
          const s = Math.sin(cycle * Math.PI) * 1.15;
          w.scale.set(s * 0.85, s * 1.35, s * 0.85);
        });
      });
    }
  }
  function laptop(p: THREE.Object3D, at: Vec, rotation = 0) {
    const g = group(p, at);
    g.rotation.y = rotation;
    box(g, [0.9, 0.065, 0.65], [0, 0.02, 0], ink);
    box(g, [0.73, 0.01, 0.33], [0, 0.06, -0.06], stone);
    for (let i = 0; i < 3; i++)
      box(g, [0.67, 0.015, 0.025], [0, 0.07, -0.16 + i * 0.1], ink);
    const lid = group(g, [0, 0.07, -0.3]);
    lid.rotation.x = -0.17;
    box(lid, [0.92, 0.6, 0.055], [0, 0.3, 0], ink);
    box(lid, [0.8, 0.49, 0.01], [0, 0.3, 0.032], sage);
    for (let i = 0; i < 3; i++)
      box(
        lid,
        [0.42 - i * 0.08, 0.022, 0.012],
        [-0.1, 0.4 - i * 0.09, 0.04],
        paper,
      );
  }
  function deskLamp(parent: THREE.Object3D, at: Vec) {
    const g = group(parent, at);
    cyl(g, 0.28, 0.07, [0, 0.04, 0], ink);
    rod(g, [0, 0.07, 0], [0, 0.7, 0], 0.035);
    rod(g, [0, 0.7, 0], [0.36, 1.05, 0], 0.045);
    const shade = cyl(g, 0.34, 0.3, [0.4, 1, 0], warm, 0.16);
    shade.rotation.z = -0.25;
    cyl(g, 0.28, 0.025, [0.37, 0.84, 0], warm);
    lightPools[stage].push({
      position: [at[0] + 0.38, at[1] + 0.005, at[2]],
      size: [2.3, 1.6],
      coneHeight: 0.85,
    });
  }
  function table(p: THREE.Object3D, at: Vec, w: number, d: number, h = 1.5) {
    const g = group(p, at);
    shadow(g, 0.14, 0.1, w + 1.2, d + 0.9);
    box(g, [w, 0.18, d], [0, h, 0], stone);
    box(g, [w + 0.03, 0.045, d + 0.03], [0, h + 0.1, 0], clay);
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2])
      for (const z of [-d / 2 + 0.18, d / 2 - 0.18])
        rod(g, [x, 0, z], [x, h, z], 0.065, ink);
    return g;
  }
  function chair(p: THREE.Object3D, at: Vec, rotation = 0) {
    const g = group(p, at);
    shadow(g, 0, 0.1, 1.5, 1.5);
    g.rotation.y = rotation;
    box(g, [0.85, 0.14, 0.8], [0, 0.75, 0], sage);
    box(g, [0.84, 0.76, 0.12], [0, 1.22, -0.34], sage);
    cyl(g, 0.055, 0.7, [0, 0.36, 0], ink);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const x = Math.cos(a) * 0.4,
        z = Math.sin(a) * 0.4;
      rod(g, [0, 0.16, 0], [x, 0.1, z], 0.035);
      ball(g, 0.075, [x, 0.08, z], ink);
    }
  }
  function person(
    p: THREE.Object3D,
    at: Vec,
    opts: {
      seated?: boolean;
      coat?: number;
      yaw?: number;
      graduate?: boolean;
      pose?: "wave" | "remote" | "type" | "point";
      phase?: number;
    } = {},
  ) {
    const root = group(p, at, true);
    shadow(root, 0.12, 0.08, 1.65, 1.3, 0.025);
    root.rotation.y = opts.yaw ?? 0;
    const body = group(root, [0, opts.seated ? 0.72 : 1.1, 0], true);
    const coat = opts.coat ?? sage;
    const torso = cyl(body, 0.36, 0.68, [0, 0.3, 0], coat, 0.27);
    torso.scale.z = 0.7;
    if (opts.graduate) {
      const gown = cyl(body, 0.45, 0.8, [0, 0.02, 0], ink, 0.29);
      gown.scale.z = 0.8;
      box(body, [0.12, 0.6, 0.045], [-0.16, 0.35, 0.27], clay);
      box(body, [0.12, 0.6, 0.045], [0.16, 0.35, 0.27], clay);
    } else {
      box(body, [0.055, 0.55, 0.035], [0, 0.34, 0.26], paper);
      box(body, [0.14, 0.12, 0.03], [-0.16, 0.43, 0.28], paper);
    }
    cyl(body, 0.105, 0.15, [0, 0.72, 0], skin);
    const head = group(body, [0, 1.02, 0], true);
    const face = ball(head, 0.29, [0, 0, 0], skin);
    face.scale.set(0.87, 1.08, 0.9);
    const hair = ball(head, 0.295, [0, 0.12, -0.045], ink);
    hair.scale.set(0.92, 0.63, 0.89);
    ball(head, 0.075, [-0.26, 0, 0], skin);
    ball(head, 0.075, [0.26, 0, 0], skin);
    ball(head, 0.06, [0, -0.035, 0.26], skin);
    for (const x of [-0.1, 0.1]) ball(head, 0.025, [x, 0.035, 0.25], ink);
    const arms: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      const arm = group(body, [side * 0.33, 0.57, 0], true);
      const elbow: Vec = [
        side * 0.1,
        opts.pose === "type" ? -0.1 : -0.33,
        0.02,
      ];
      rod(arm, [0, 0, 0], elbow, 0.105, coat);
      const hand: Vec =
        opts.pose === "remote" || opts.pose === "type"
          ? [
              side * 0.06,
              opts.pose === "type" ? 0.2 : -0.36,
              opts.pose === "type" ? 0.62 : 0.36,
            ]
          : [side * 0.13, -0.61, 0.05];
      rod(arm, elbow, hand, 0.085, coat);
      ball(arm, 0.1, hand, skin);
      arms.push(arm);
    }
    if (opts.pose === "remote") {
      box(body, [0.55, 0.18, 0.29], [0, 0.17, 0.45], ink);
      box(body, [0.3, 0.1, 0.1], [0, 0.31, 0.46], sage);
      for (const x of [-0.17, 0.17])
        rod(body, [x, 0.25, 0.46], [x, 0.33, 0.46], 0.025);
      rod(body, [0.22, 0.22, 0.41], [0.3, 0.5, 0.4], 0.02);
    }
    for (const side of [-1, 1]) {
      const hip: Vec = [side * 0.17, -0.08, 0];
      const knee: Vec = [
        side * 0.18,
        opts.seated ? -0.1 : -0.58,
        opts.seated ? 0.48 : 0.02,
      ];
      const ankle: Vec = [
        side * 0.18,
        opts.seated ? -0.66 : -1.04,
        opts.seated ? 0.51 : 0.03,
      ];
      rod(body, hip, knee, 0.125, ink);
      rod(body, knee, ankle, 0.105, ink);
      box(body, [0.23, 0.14, 0.39], [ankle[0], ankle[1], ankle[2] + 0.1], ink);
    }
    if (opts.graduate) {
      const cap = group(root, [0, 2.43, 0], true);
      cyl(cap, 0.23, 0.12, [0, 0, 0], ink);
      box(cap, [0.67, 0.065, 0.67], [0, 0.07, 0], ink).rotation.y = 0.3;
      rod(cap, [0, 0.12, 0], [0.33, 0.12, 0.27], 0.015, clay);
      rod(cap, [0.33, 0.12, 0.27], [0.33, -0.18, 0.27], 0.02, clay);
      updates[stage].push((_time, action) => {
        const toss =
          action > 0 ? Math.sin(Math.min(action / 2.6, 1) * Math.PI) : 0;
        cap.position.y = 2.43 + toss * 2.65;
        cap.rotation.z = toss * 0.85;
        cap.rotation.y = toss * 3.8;
        arms[1].rotation.z = -0.25 - toss * 2.25;
      });
      const scroll = cyl(body, 0.065, 0.6, [-0.48, -0.03, 0.18], paper);
      scroll.rotation.z = 0.3;
      ring(body, 0.07, 0.022, [-0.48, -0.03, 0.18], clay).rotation.x =
        Math.PI / 2;
    }
    const phase = opts.phase ?? 0;
    updates[stage].push((time, action) => {
      const performing = smooth(0, 0.55, action) * (1 - smooth(5.2, 6, action));
      body.rotation.z = Math.sin(time * 1.25 + phase) * 0.025;
      head.rotation.y = Math.sin(time * 0.7 + phase) * 0.14;
      if (opts.pose === "wave")
        arms[0].rotation.z =
          0.12 + performing * (2.23 + Math.sin(action * 5) * 0.28);
      if (opts.pose === "point")
        arms[0].rotation.z =
          0.25 + performing * (1.4 + Math.sin(action * 2) * 0.24);
      if (opts.pose === "type")
        arms.forEach(
          (a, i) =>
            (a.rotation.x =
              Math.sin(time * 6 + i * 2) * (0.025 + performing * 0.155)),
        );
      if (opts.pose === "remote" && action > 0) {
        head.rotation.x = -0.15 * Math.sin(Math.min(action / 6, 1) * Math.PI);
        arms.forEach(
          (a, i) => (a.rotation.x = Math.sin(action * 3 + i) * 0.07),
        );
      } else {
        head.rotation.x = 0;
        if (opts.pose === "remote") arms.forEach((a) => (a.rotation.x = 0));
      }
    });
    return root;
  }
  function plinth(g: THREE.Group, w = 12, d = 10) {
    box(g, [w, 0.55, d], [0, -0.3, 0], stone);
    box(g, [w + 0.24, 0.1, d + 0.24], [0, -0.02, 0], paper);
    for (let x = -w / 2; x <= w / 2; x += 1)
      box(g, [0.016, 0.012, d], [x, 0.04, 0], 1);
    for (let z = -d / 2; z <= d / 2; z += 1)
      box(g, [w, 0.012, 0.016], [0, 0.04, z], 1);
  }

  // Stage 01: Campus Clocktower, Courtyard Fountain & Swirling Autumn Leaves
  function campus(g: THREE.Group) {
    plinth(g, 15, 12);
    shadow(g, 0, -1.6, 15, 8);
    for (let i = 0; i < 3; i++)
      box(
        g,
        [5.8 - i * 0.6, 0.2, 1.5 - i * 0.3],
        [0, 0.1 + i * 0.2, 1.35 - i * 0.2],
        stone,
      );
    box(g, [6, 4.4, 3.4], [0, 2.7, -2.3], stone);
    for (const side of [-1, 1]) {
      box(g, [3.1, 3.5, 3.9], [side * 4.55, 2.2, -2.05], stone);
      box(g, [3.5, 0.18, 4.3], [side * 4.55, 4, -2.05], paper);
      const roof = shape(g, new THREE.CylinderGeometry(0, 2.5, 1.1, 4), 3, [
        side * 4.55,
        4.6,
        -2.05,
      ]);
      roof.rotation.y = Math.PI / 4;
      roof.scale.z = 1.2;
      for (let floor = 0; floor < 2; floor++)
        for (let i = 0; i < 3; i++) {
          const x = side * 4.55 + (i - 1) * 0.9,
            y = 1.45 + floor * 1.4;
          box(g, [0.51, 0.86, 0.05], [x, y, -0.075], ink);
          if ((floor + i + side) % 2 === 0)
            box(g, [0.4, 0.74, 0.012], [x, y, -0.043], warm);
          box(g, [0.63, 0.08, 0.17], [x, y - 0.48, -0.02], paper);
          box(g, [0.035, 0.86, 0.08], [x, y, -0.04], paper);
          box(g, [0.51, 0.04, 0.08], [x, y + 0.12, -0.04], paper);
        }
    }
    box(g, [1.5, 2.4, 0.12], [0, 1.65, -0.55], ink);
    box(g, [0.04, 2.4, 0.14], [0, 1.65, -0.48], clay);
    for (const x of [-2.45, -1.65, 1.65, 2.45]) {
      cyl(g, 0.2, 3.5, [x, 2.25, 0.05], paper, 0.15);
      box(g, [0.5, 0.18, 0.6], [x, 0.59, 0.05], stone);
      box(g, [0.5, 0.18, 0.6], [x, 4, 0.05], stone);
    }
    box(g, [6.1, 0.35, 1.2], [0, 4.18, -0.1], paper);
    const pediment = new THREE.Shape();
    pediment.moveTo(-3.15, 0);
    pediment.lineTo(3.15, 0);
    pediment.lineTo(0, 1.6);
    pediment.closePath();
    shape(
      g,
      new THREE.ExtrudeGeometry(pediment, { depth: 0.45, bevelEnabled: false }),
      stone,
      [0, 4.35, -0.35],
    );
    box(g, [1.65, 2, 1.65], [0, 5.6, -2], stone);
    box(g, [1.9, 0.2, 1.9], [0, 6.6, -2], paper);
    shape(g, new THREE.ConeGeometry(1.4, 1.35, 4), 3, [0, 7.38, -2]).rotation.y =
      Math.PI / 4;
    rod(g, [0, 8.05, -2], [0, 8.65, -2], 0.025, ink);
    cyl(g, 0.45, 0.05, [0, 5.85, -1.15], warm).rotation.x = Math.PI / 2;
    ring(g, 0.45, 0.035, [0, 5.85, -1.1], ink);
    const clockHand = group(g, [0, 5.85, -1.06], true);
    rod(clockHand, [0, 0, 0], [0, 0.29, 0], 0.022);
    rod(g, [0, 5.85, -1.06], [0.22, 5.75, -1.06], 0.022);

    // Courtyard stone basin fountain
    cyl(g, 1.05, 0.28, [-4.2, 0.16, 4.1], stone, 1.12);
    cyl(g, 0.9, 0.06, [-4.2, 0.29, 4.1], water);
    cyl(g, 0.16, 0.58, [-4.2, 0.42, 4.1], paper, 0.1);
    cyl(g, 0.36, 0.08, [-4.2, 0.72, 4.1], stone, 0.42);

    for (const x of [-5.8, 5.8]) {
      plant(g, x, 3.7, 0, 1.2);
      rod(g, [x, 0, 1.6], [x, 3, 1.6], 0.055);
      ball(g, 0.22, [x, 3.12, 1.6], warm);
      lightPools[stage].push({
        position: [x, 0.05, 1.6],
        size: [2.6, 2.6],
        coneHeight: 2.9,
      });
    }
    person(g, [0, 0.1, 3.1], { graduate: true, coat: ink });
    person(g, [-2, 0.1, 2.5], {
      graduate: true,
      coat: ink,
      yaw: 0.35,
      phase: 1.7,
    });
    person(g, [2.4, 0.1, 2.7], {
      coat: sage,
      pose: "wave",
      yaw: -0.4,
      phase: 2.5,
    });

    // Swirling paper/ginkgo leaves in courtyard breeze (bursting higher during cap toss)
    const leaves: THREE.Mesh[] = [];
    const leafGeo = new THREE.BoxGeometry(0.16, 0.015, 0.11);
    for (let i = 0; i < 10; i++) {
      const lf = new THREE.Mesh(leafGeo, materials[i % 2 === 0 ? clay : warm]);
      lf.userData.dynamic = true;
      g.add(lf);
      leaves.push(lf);
    }
    updates[stage].push((time, action) => {
      clockHand.rotation.z = -time * 0.08;
      const burst = action > 0 ? Math.sin(Math.min(action / 4, 1) * Math.PI) : 0;
      leaves.forEach((lf, i) => {
        const a = time * 0.55 + i * 0.63 + burst * 1.6;
        const r = 1.8 + (i % 4) * 0.85 + burst * 0.9;
        lf.position.set(
          Math.cos(a) * r,
          1.2 + ((i * 0.37 + time * 0.28) % 2.8) + burst * 1.9,
          2.2 + Math.sin(a * 0.9) * r * 0.65,
        );
        lf.rotation.set(time * 1.8 + i, a, Math.sin(time * 2.4 + i) * 0.7);
      });
    });

    box(g, [2, 0.15, 0.65], [-4.1, 0.8, 2.1], clay);
    box(g, [2, 0.6, 0.1], [-4.1, 1.12, 1.8], clay);
    for (const x of [-4.8, -3.4]) rod(g, [x, 0, 2.1], [x, 0.8, 2.1], 0.05);
    book(g, [-3.7, 0.9, 2.1], sage);
    const bike = group(g, [4.7, 0.55, 4.3]);
    for (const x of [-0.7, 0.7]) ring(bike, 0.52, 0.045, [x, 0, 0], ink);
    for (const [a, b] of [
      [
        [-0.7, 0, 0],
        [-0.2, 0.7, 0],
      ],
      [
        [-0.2, 0.7, 0],
        [0.1, 0, 0],
      ],
      [
        [0.1, 0, 0],
        [-0.7, 0, 0],
      ],
      [
        [0.1, 0, 0],
        [0.5, 0.65, 0],
      ],
      [
        [0.5, 0.65, 0],
        [0.7, 0, 0],
      ],
      [
        [-0.2, 0.7, 0],
        [0.5, 0.65, 0],
      ],
    ] as [Vec, Vec][])
      rod(bike, a, b, 0.035, clay);
    box(bike, [0.35, 0.07, 0.2], [-0.25, 0.75, 0], ink);
    rod(bike, [0.5, 0.65, 0], [0.48, 1, 0], 0.035);
    rod(bike, [0.48, 1, 0], [0.48, 1, 0.3], 0.035);
  }

  // Stage 02: Drone Survey Pad, LiDAR Scan Ring & Spinning Anemometer
  function droneSite(g: THREE.Group) {
    plinth(g, 13, 11);
    cyl(g, 2.75, 0.1, [-1, 0.12, 0.3], sage);
    ring(g, 2.4, 0.045, [-1, 0.19, 0.3], paper).rotation.x = Math.PI / 2;
    ring(g, 1.7, 0.025, [-1, 0.19, 0.3], paper).rotation.x = Math.PI / 2;
    for (const x of [-1.6, -0.4])
      box(g, [0.17, 0.02, 1.7], [x, 0.19, 0.3], paper);
    box(g, [1.3, 0.02, 0.17], [-1, 0.19, 0.3], paper);

    // Perimeter landing pad beacons
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const bx = -1 + Math.cos(a) * 2.58,
        bz = 0.3 + Math.sin(a) * 2.58;
      cyl(g, 0.09, 0.14, [bx, 0.16, bz], ink);
      ball(g, 0.075, [bx, 0.25, bz], warm);
    }
    lightPools[stage].push({
      position: [-1, 0.19, 0.3],
      size: [4.8, 4.8],
      coneHeight: 3.3,
    });

    // Animated LiDAR scan ring sweeping across the pad
    const scanRing = group(g, [-1, 0.22, 0.3], true);
    ring(scanRing, 1.2, 0.032, [0, 0, 0], warm).rotation.x = Math.PI / 2;

    const aircraft = group(g, [-1, 3.7, 0.3], true);
    const aircraftShadow = group(g, [-1, 0.21, 0.3], true);
    shadow(aircraftShadow, 0, 0, 5.4, 4.5, 0);
    const body = ball(aircraft, 0.6, [0, 0, 0], stone);
    body.scale.set(1, 0.45, 1.35);
    box(aircraft, [0.35, 0.11, 0.8], [0, 0.26, -0.1], ink);
    const rotors: THREE.Group[] = [];
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        rod(
          aircraft,
          [x * 0.25, 0, z * 0.4],
          [x * 1.5, 0.08, z * 1.35],
          0.09,
          ink,
        );
        cyl(aircraft, 0.18, 0.32, [x * 1.5, 0.1, z * 1.35], stone);
        const rotor = group(aircraft, [x * 1.5, 0.3, z * 1.35], true);
        const blade = box(rotor, [1.55, 0.025, 0.13], [0, 0, 0], ink);
        blade.rotation.y = 0.3;
        box(rotor, [0.13, 0.025, 1.55], [0, 0, 0], ink);
        cyl(rotor, 0.08, 0.06, [0, 0.04, 0], clay);
        rotors.push(rotor);
        ball(aircraft, 0.085, [x * 1.5, -0.1, z * 1.35], warm);
      }
    for (const x of [-0.48, 0.48]) {
      rod(aircraft, [x, -0.15, -0.35], [x, -0.7, -0.5], 0.045);
      rod(aircraft, [x, -0.15, 0.35], [x, -0.7, 0.5], 0.045);
      rod(aircraft, [x, -0.7, -0.65], [x, -0.7, 0.65], 0.055);
    }
    ball(aircraft, 0.14, [0, -0.36, 0.5], ink);
    box(aircraft, [0.35, 0.3, 0.32], [0, -0.52, 0.65], ink);
    cyl(aircraft, 0.11, 0.08, [0, -0.52, 0.84], warm).rotation.x = Math.PI / 2;

    person(g, [3.1, 0.1, 2.5], { coat: clay, pose: "remote", yaw: -0.65 });
    person(g, [3.2, 0.1, -1.2], { coat: sage, yaw: -0.5, phase: 2 });
    table(g, [-3.3, 0, -3.2], 3, 1.3, 1.3);
    deskLamp(g, [-2.2, 1.43, -3.5]);
    laptop(g, [-3.5, 1.43, -3.2], -0.15);

    // Spinning weather anemometer alongside field desk
    rod(g, [-5.2, 0, -3.2], [-5.2, 2.8, -3.2], 0.035, ink);
    const anemometer = group(g, [-5.2, 2.82, -3.2], true);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      rod(
        anemometer,
        [0, 0, 0],
        [Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38],
        0.02,
      );
      ball(
        anemometer,
        0.075,
        [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4],
        clay,
      );
    }

    box(g, [1.1, 0.5, 0.75], [-4, 0.3, 3.2], ink);
    box(g, [0.4, 0.1, 0.1], [-4, 0.6, 3.2], stone);
    for (const x of [-4.4, -3.6])
      box(g, [0.07, 0.52, 0.77], [x, 0.3, 3.2], stone);
    for (const [x, z] of [
      [-3.8, 2.4],
      [1.6, -2.4],
      [-3.8, -1.8],
    ]) {
      box(g, [0.55, 0.08, 0.55], [x, 0.08, z], ink);
      shape(g, new THREE.ConeGeometry(0.22, 0.65, 12), clay, [x, 0.43, z]);
      cyl(g, 0.12, 0.12, [x, 0.46, z], paper, 0.08);
    }
    rod(g, [4.7, 0, -3.4], [4.7, 4.7, -3.4], 0.04);
    const sock = group(g, [4.7, 4.5, -3.4], true);
    const fabric = shape(
      sock,
      new THREE.CylinderGeometry(0.22, 0.12, 1.3, 12, 1, true),
      clay,
      [0.65, 0, 0],
    );
    fabric.rotation.z = Math.PI / 2;
    ring(sock, 0.23, 0.025, [0, 0, 0], paper).rotation.y = Math.PI / 2;

    updates[stage].push((time, action) => {
      const flight =
        action > 0 ? Math.sin(Math.min(action / 6, 1) * Math.PI) : 0;
      const arc = action > 0 ? (action / 6) * Math.PI * 2 : 0;
      aircraft.position.set(
        -1 + Math.sin(time * 0.65) * 0.16 + Math.sin(arc) * flight * 1.45,
        3.7 + Math.sin(time * 1.8) * 0.15 + flight * 2.2,
        0.3 + Math.cos(time * 0.7) * 0.12 + Math.cos(arc * 2) * flight * 0.85,
      );
      aircraftShadow.position.x = aircraft.position.x + 0.3;
      aircraftShadow.position.z = aircraft.position.z + 0.2;
      aircraftShadow.scale.setScalar(1 + flight * 0.25);
      aircraft.rotation.set(
        Math.sin(time * 1.4) * 0.035 + Math.cos(arc) * flight * 0.08,
        Math.sin(time * 0.3) * 0.12 + flight * 0.75,
        Math.cos(time) * 0.03 - Math.sin(arc) * flight * 0.1,
      );
      scanRing.position.x = aircraft.position.x;
      scanRing.position.z = aircraft.position.z;
      const pulse = 0.55 + ((time * 0.65) % 1) * (0.95 + flight * 0.55);
      scanRing.scale.setScalar(pulse);
      rotors.forEach((r, i) => (r.rotation.y = time * (i % 2 ? 36 : -36)));
      anemometer.rotation.y = time * (3.2 + flight * 4);
      sock.rotation.y = Math.sin(time * 1.4) * 0.18;
      sock.rotation.z = Math.sin(time * 2) * 0.07;
    });
  }

  // Stage 03: Atelier Meeting Room, Floating 3D Polyhedron & Steaming Coffee Mugs
  function meeting(g: THREE.Group) {
    plinth(g, 13, 11);
    box(g, [13, 4.8, 0.22], [0, 2.4, -5.3], stone);
    box(g, [0.22, 2, 8], [-6.4, 1, -1.3], stone);
    box(g, [12.7, 0.12, 0.08], [0, 0.25, -5.14], clay);
    for (const x of [-4.4, 4.3]) {
      box(g, [2.1, 2.7, 0.05], [x, 2.7, -5.16], warm);
      box(g, [0.08, 2.8, 0.08], [x, 2.7, -5.1], paper);
      box(g, [2.2, 0.08, 0.08], [x, 2.5, -5.1], paper);
      box(g, [2.4, 0.12, 0.35], [x, 1.32, -5], paper);
    }
    box(g, [3.5, 2.1, 0.15], [0, 2.9, -5.03], ink);
    box(g, [3.25, 1.85, 0.02], [0, 2.9, -4.94], paper);
    for (let i = 0; i < 4; i++) {
      const bar = group(g, [-1.15 + i * 0.58, 2.24, -4.91], true);
      const height = 0.32 + i * 0.22;
      box(bar, [0.33, height, 0.025], [0, height / 2, 0], i % 2 ? clay : sage);
      updates[stage].push((_time, action) => {
        bar.scale.y =
          action > 0
            ? Math.max(0.08, Math.min(1, (action - i * 0.3) / 1.2))
            : 1;
      });
    }
    box(g, [1.5, 0.06, 0.02], [-0.5, 3.55, -4.91], ink);
    table(g, [0, 0, 0], 5.8, 2.3, 1.45);

    // Floating 3D Architectural Polyhedron & Gimbal Rings above center of table
    cyl(g, 0.32, 0.07, [-0.35, 1.59, 0], ink, 0.26);
    cyl(g, 0.2, 0.03, [-0.35, 1.64, 0], warm);
    const holo = group(g, [-0.35, 2.48, 0], true);
    const outerRing = ring(holo, 0.62, 0.022, [0, 0, 0], clay);
    const innerRing = ring(holo, 0.44, 0.018, [0, 0, 0], sage);
    innerRing.rotation.x = Math.PI / 3;
    const core = shape(
      holo,
      new THREE.OctahedronGeometry(0.26, 0),
      warm,
      [0, 0, 0],
    );
    updates[stage].push((time, action) => {
      const unfold =
        action > 0 ? Math.sin(Math.min(action / 6, 1) * Math.PI) : 0;
      holo.position.y = 2.42 + Math.sin(time * 1.5) * 0.07 + unfold * 0.42;
      holo.scale.setScalar(0.86 + unfold * 0.42);
      holo.rotation.y = time * (0.55 + unfold * 1.6);
      outerRing.rotation.x = Math.sin(time * 0.9) * 0.55 + unfold * 0.8;
      core.rotation.z = -time * 0.85;
    });

    for (const x of [-1.75, 1.6])
      for (const side of [-1, 1]) {
        const z = side * 2.05,
          yaw = side > 0 ? Math.PI : 0;
        chair(g, [x, 0, z], yaw);
        person(g, [x, 0.05, z], {
          seated: true,
          coat: x < 0 && side < 0 ? clay : sage,
          yaw,
          pose: "type",
          phase: x + side * 2,
        });
        laptop(g, [x, 1.6, side * 0.68], yaw);
        mug(g, [x + 0.65, 1.6, side * 0.55], side > 0);
      }
    book(g, [0.48, 1.6, 0.15], sage);
    deskLamp(g, [2.25, 1.6, 0.12]);
    deskLamp(g, [-4.8, 2.28, -2.5]);
    person(g, [2.1, 0.1, -3.7], { coat: clay, pose: "point", yaw: -0.6 });
    plant(g, 4.9, -4.1, 0, 1.4);
    plant(g, -4.8, 3.4, 0, 1.3);
    for (const y of [0.4, 1.3, 2.2])
      box(g, [2, 0.12, 0.75], [-4.8, y, -2.5], clay);
    for (const x of [-5.7, -3.9])
      box(g, [0.09, 2.3, 0.75], [x, 1.2, -2.5], ink);
    for (let i = 0; i < 6; i++)
      box(
        g,
        [0.18, 0.58 + (i % 2) * 0.12, 0.48],
        [-5.5 + i * 0.25, 1.64, -2.5],
        i % 2 ? sage : paper,
      );
    const hand = group(g, [4.3, 4.3, -5.07], true);
    cyl(g, 0.34, 0.05, [4.3, 4.3, -5.13], paper).rotation.x = Math.PI / 2;
    ring(g, 0.34, 0.025, [4.3, 4.3, -5.08], ink);
    rod(hand, [0, 0, 0], [0, 0.25, 0], 0.02);
    rod(hand, [0, 0, 0], [0.17, 0, 0], 0.018);
    updates[stage].push((time) => {
      hand.rotation.z = -time * 0.035;
    });
  }

  function tripod(p: THREE.Object3D, at: Vec, height: number) {
    const g = group(p, at);
    rod(g, [0, 0.2, 0], [0, height, 0], 0.045);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      rod(
        g,
        [0, height * 0.55, 0],
        [Math.cos(a) * 0.65, 0.05, Math.sin(a) * 0.65],
        0.04,
      );
    }
    return g;
  }

  // Stage 04: Film Studio, Sliding Camera Dolly, Volumetric Lights & Timeline Montage
  function studio(g: THREE.Group) {
    plinth(g, 13, 11);
    box(g, [6.3, 4.6, 0.12], [-2.4, 2.3, -4.4], sage);
    box(g, [6.3, 0.04, 4.2], [-2.4, 0.08, -2.3], sage);
    for (const x of [-5.65, 0.8]) {
      rod(g, [x, 0, -4.4], [x, 4.9, -4.4], 0.05);
      rod(g, [x - 0.5, 0.06, -4.4], [x + 0.5, 0.06, -4.4], 0.05);
    }
    rod(g, [-5.7, 4.9, -4.4], [0.9, 4.9, -4.4], 0.05);
    cyl(g, 0.14, 6.5, [-2.4, 4.7, -4.3], paper).rotation.z = Math.PI / 2;
    person(g, [-2.4, 0.12, -1.7], { coat: clay, pose: "wave", yaw: 0.18 });

    // Precision dolly rail + sliding vertical camera rig
    for (const dz of [1.62, 1.98])
      rod(g, [-3.2, 0.12, dz], [-0.9, 0.12, dz], 0.032, ink);
    for (let rx = -3.1; rx <= -1.0; rx += 0.42)
      box(g, [0.06, 0.04, 0.46], [rx, 0.09, 1.8], stone);

    const dolly = group(g, [-2, 0.12, 1.8], true);
    box(dolly, [0.62, 0.08, 0.52], [0, 0.04, 0], ink);
    const phone = tripod(dolly, [0, 0.04, 0], 2.25);
    box(phone, [0.48, 0.88, 0.1], [0, 2.65, 0], ink);
    box(phone, [0.38, 0.72, 0.015], [0, 2.65, 0.06], sage);
    ball(phone, 0.042, [0.12, 2.98, 0.075], warm);
    box(phone, [0.17, 0.22, 0.02], [0, 2.7, 0.077], clay);
    box(phone, [0.27, 0.13, 0.02], [0, 2.47, 0.077], paper);

    const light = tripod(g, [-4.5, 0, 0.7], 2.7);
    ring(light, 0.65, 0.065, [0, 3.2, 0], warm);
    ring(light, 0.71, 0.025, [0, 3.2, 0], ink);
    const softbox = tripod(g, [0.4, 0, -0.6], 3.3);
    box(softbox, [1.25, 0.95, 0.18], [0, 3.55, 0], ink).rotation.y = -0.55;
    box(softbox, [1.13, 0.84, 0.03], [-0.06, 3.55, 0.1], warm).rotation.y =
      -0.55;
    person(g, [-0.3, 0.1, 2.4], {
      coat: sage,
      pose: "remote",
      yaw: -0.65,
      phase: 2,
    });

    table(g, [3.8, 0, -2], 3.2, 1.45, 1.5);
    deskLamp(g, [5, 1.63, -2.4]);
    lightPools[stage].push({
      position: [-2.4, 0.14, -0.8],
      size: [4.5, 3.4],
      coneHeight: 3.1,
    });
    box(g, [0.65, 0.06, 0.45], [3.8, 1.66, -2.3], ink);
    rod(g, [3.8, 1.65, -2.3], [3.8, 2.2, -2.3], 0.06);
    box(g, [2.15, 1.3, 0.12], [3.8, 2.5, -2.3], ink);
    box(g, [1.98, 1.12, 0.025], [3.8, 2.5, -2.22], paper);
    box(g, [0.65, 0.62, 0.03], [3.5, 2.68, -2.2], sage);
    box(g, [0.72, 0.62, 0.03], [4.3, 2.68, -2.2], stone);
    // Studio monitor speakers
    for (const sx of [2.52, 5.08]) {
      box(g, [0.32, 0.52, 0.3], [sx, 1.86, -2.28], ink);
      cyl(g, 0.09, 0.02, [sx, 1.82, -2.12], paper).rotation.x = Math.PI / 2;
    }
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++)
        box(
          g,
          [0.28 + (col % 2) * 0.1, 0.075, 0.025],
          [3.05 + col * 0.45, 2.29 - row * 0.1, -2.19],
          (col + row) % 2 ? clay : sage,
        );
    const playhead = group(g, [3, 2.18, -2.16], true);
    box(playhead, [0.025, 0.37, 0.025], [0, 0, 0], warm);
    updates[stage].push((time, action) => {
      playhead.position.x = 3 + ((time * 0.16) % 1.65);
      if (action > 0) playhead.position.x = 3 + Math.min(action / 6, 1) * 1.65;
      const slide =
        action > 0
          ? Math.sin((Math.min(action, 6) / 6) * Math.PI * 2) * 0.78
          : Math.sin(time * 0.45) * 0.28;
      dolly.position.x = -2.05 + slide;
    });
    box(g, [1.15, 0.05, 0.4], [3.7, 1.64, -1.65], ink);
    for (let i = 0; i < 3; i++)
      box(g, [1.05, 0.01, 0.025], [3.7, 1.67, -1.78 + i * 0.1], paper);
    mug(g, [4.9, 1.63, -1.8], true);
    chair(g, [3.8, 0, -0.4], Math.PI);
    person(g, [3.8, 0.07, -0.4], {
      seated: true,
      coat: sage,
      yaw: Math.PI,
      pose: "type",
      phase: 1.6,
    });
    box(g, [1.4, 0.65, 1], [3.7, 0.4, 3.2], clay);
    const slate = group(g, [3.7, 1, 3.3]);
    slate.rotation.x = -0.15;
    box(slate, [1.15, 0.75, 0.12], [0, 0.3, 0], ink);
    for (let i = 0; i < 3; i++)
      box(slate, [0.83, 0.025, 0.01], [0, 0.45 - i * 0.15, 0.066], paper);
    const clapper = group(slate, [-0.57, 0.75, 0], true);
    box(clapper, [1.15, 0.18, 0.14], [0.575, 0, 0], paper);
    for (let i = 0; i < 4; i++)
      box(
        clapper,
        [0.12, 0.18, 0.01],
        [0.15 + i * 0.25, 0, 0.08],
        ink,
      ).rotation.z = -0.4;
    updates[stage].push((_time, action) => {
      clapper.rotation.z =
        action > 0 && action < 1.2
          ? Math.sin((action / 1.2) * Math.PI) * 0.55
          : 0.04;
    });
    plant(g, 5.3, 3.7, 0, 1.2);
    const board = group(g, [-5.1, 0, 3.5]);
    rod(board, [-0.65, 0, 0], [-0.65, 2.8, 0], 0.04);
    rod(board, [0.65, 0, 0], [0.65, 2.8, 0], 0.04);
    box(board, [1.65, 1.2, 0.1], [0, 2.3, 0], stone);
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 3; col++) {
        box(
          board,
          [0.37, 0.39, 0.02],
          [-0.5 + col * 0.5, 2.54 - row * 0.5, 0.065],
          paper,
        );
        box(
          board,
          [0.22, 0.13, 0.025],
          [-0.5 + col * 0.5, 2.57 - row * 0.5, 0.08],
          col % 2 ? clay : sage,
        );
      }
  }

  [campus, droneSite, meeting, studio].forEach((build, index) => {
    stage = index;
    const g = new THREE.Group();
    groups.push(g);
    build(g);
    consolidate(g);
  });

  // Merge static details by material, retaining articulated joints and animated props.
  function consolidate(root: THREE.Object3D) {
    root.updateWorldMatrix(true, true);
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
    visit(root);
    const inverse = root.matrixWorld.clone().invert();
    for (const [mat, meshes] of batches) {
      const geometries = meshes.map((mesh) => {
        const g = mesh.geometry.index
          ? mesh.geometry.toNonIndexed()
          : mesh.geometry.clone();
        if (mat !== materials[13]) g.deleteAttribute("uv");
        g.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
        mesh.removeFromParent();
        mesh.geometry.dispose();
        return g;
      });
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((g) => g.dispose());
      if (merged) root.add(new THREE.Mesh(merged, mat));
    }
  }
  return {
    groups,
    lightPools,
    update(time: number, actions: number[]) {
      updates.forEach((callbacks, i) =>
        callbacks.forEach((update) => update(time, actions[i])),
      );
    },
  };
}
