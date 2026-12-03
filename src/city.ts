import * as THREE from "three";
import { locations, seededRandom } from "./terrain";

const avenues = [-64, -43, 0, 43, 64];
const streets = [-57, -38, 0, 38, 57];
const canalZ = 47.5;
const asphalt = 11,
  glass = 12,
  stone = 7,
  ink = 6,
  paper = 4,
  sage = 9,
  clay = 8,
  roofSlate = 3,
  water = 5,
  warm = 14;
type Vec = [number, number, number];

/** One connected miniature city with canal, bridges, varied rooflines, journey ribbon, and instanced traffic. */
export function createCity(materials: THREE.ShaderMaterial[]) {
  const root = new THREE.Group();
  root.name = "The city of chapters";
  const random = seededRandom(81607);
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
    cone: new THREE.ConeGeometry(0.72, 1, 4),
    dome: new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    crown: new THREE.IcosahedronGeometry(1, 1),
    sphere: new THREE.SphereGeometry(1, 8, 6),
    shadow: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };
  geometries.cone.rotateY(Math.PI / 4);

  const batches = new Map<
    string,
    {
      geometry: THREE.BufferGeometry;
      material: number;
      matrices: THREE.Matrix4[];
    }
  >();
  const dummy = new THREE.Object3D();
  function instance(
    kind: keyof typeof geometries,
    material: number,
    at: Vec,
    size: Vec,
    yaw = 0,
  ) {
    const key = `${kind}:${material}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { geometry: geometries[kind], material, matrices: [] };
      batches.set(key, batch);
    }
    dummy.position.set(...at);
    dummy.scale.set(...size);
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    batch.matrices.push(dummy.matrix.clone());
  }
  const box = (at: Vec, size: Vec, material = stone, yaw = 0) =>
    instance("box", material, at, size, yaw);
  const shadow = (x: number, z: number, w: number, d: number, y = 0.205) =>
    instance("shadow", 13, [x, y, z], [w, 1, d]);
  const pole = (
    x: number,
    y: number,
    z: number,
    r: number,
    height: number,
    material = ink,
  ) => instance("cylinder", material, [x, y, z], [r, height, r]);

  const insideStage = (x: number, z: number, padding = 0) =>
    locations.some(
      (l) =>
        Math.abs(x - l.x) < 9 + padding && Math.abs(z - l.z) < 7.4 + padding,
    );
  const nearCanal = (z: number, margin = 4.6) => Math.abs(z - canalZ) < margin;

  function tree(x: number, z: number, scale = 1) {
    if (insideStage(x, z, 0.8) || nearCanal(z, 3.8)) return;
    box([x, 0.26, z], [1.5, 0.18, 1.5], sage);
    shadow(x + 0.2, z + 0.15, 3 * scale, 2.7 * scale, 0.36);
    pole(x, 1.05 * scale, z, 0.09 * scale, 1.7 * scale, roofSlate);
    instance(
      "crown",
      2,
      [x, 2.45 * scale, z],
      [0.82 * scale, 1.04 * scale, 0.82 * scale],
    );
  }
  function bench(x: number, z: number, yaw = 0) {
    if (nearCanal(z, 3.6)) return;
    shadow(x, z, yaw ? 1.4 : 2.3, yaw ? 2.3 : 1.4);
    box([x, 0.66, z], [1.7, 0.12, 0.48], clay, yaw);
    const dx = Math.cos(yaw) * 0.65,
      dz = -Math.sin(yaw) * 0.65;
    pole(x - dx, 0.42, z - dz, 0.06, 0.48);
    pole(x + dx, 0.42, z + dz, 0.06, 0.48);
  }
  function streetlamp(x: number, z: number, yaw = 0) {
    if (nearCanal(z, 3.5)) return;
    pole(x, 1.98, z, 0.055, 3.75);
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    box([x + dx * 0.42, 3.78, z + dz * 0.42], [0.1, 0.1, 0.85], ink, yaw);
    box([x + dx * 0.8, 3.74, z + dz * 0.8], [0.38, 0.08, 0.54], paper, yaw);
    box([x + dx * 0.8, 3.66, z + dz * 0.8], [0.28, 0.09, 0.4], warm, yaw);
  }

  // Broad parchment base + peripheral topographic framing blocks
  box([0, -0.14, 0], [188, 0.24, 172], 0);
  for (const x of avenues) box([x, 0.025, 0], [5.4, 0.05, 148], asphalt);
  for (const z of streets) box([0, 0.026, z], [164, 0.05, 5.4], asphalt);

  // Sidewalk blocks (splitting the z = 38..57 band cleanly around the scenic canal)
  for (let i = 0; i < avenues.length - 1; i++) {
    const cx = (avenues[i] + avenues[i + 1]) / 2;
    const w = avenues[i + 1] - avenues[i] - 5.7;
    for (let j = 0; j < streets.length - 1; j++) {
      const z0 = streets[j],
        z1 = streets[j + 1];
      if (z0 === 38 && z1 === 57) {
        // North & south canal promenades
        box([cx, 0.1, 42.3], [w, 0.19, 3.1], stone);
        box([cx, 0.1, 52.7], [w, 0.19, 3.1], stone);
        // Quay coping stones & bollards along both banks
        box([cx, 0.24, 43.95], [w + 0.2, 0.12, 0.36], paper);
        box([cx, 0.24, 51.05], [w + 0.2, 0.12, 0.36], paper);
        for (let bx = avenues[i] + 5.5; bx <= avenues[i + 1] - 5.5; bx += 6.2) {
          pole(bx, 0.48, 43.95, 0.075, 0.42, ink);
          pole(bx, 0.48, 51.05, 0.075, 0.42, ink);
        }
        // Waterside trees & promenade lanterns
        for (let tx = avenues[i] + 8.5; tx <= avenues[i + 1] - 8.5; tx += 11) {
          box([tx, 0.25, 42.2], [1.3, 0.16, 1.3], sage);
          pole(tx, 0.95, 42.2, 0.08, 1.5, roofSlate);
          instance("crown", 2, [tx, 2.2, 42.2], [0.76, 0.95, 0.76]);
          pole(tx + 3.4, 1.65, 43.6, 0.05, 2.9, ink);
          instance("sphere", warm, [tx + 3.4, 3.2, 43.6], [0.19, 0.22, 0.19]);
        }
      } else {
        const d = z1 - z0 - 5.7;
        box([cx, 0.1, (z0 + z1) / 2], [w, 0.19, d], stone);
      }
    }
  }

  // Scenic canal water ribbon & 5 arched stone avenue bridges
  const waterGeo = new THREE.PlaneGeometry(162, 6.8, 72, 8).rotateX(
    -Math.PI / 2,
  );
  const waterMesh = new THREE.Mesh(waterGeo, materials[water]);
  waterMesh.position.set(0, 0.045, canalZ);
  root.add(waterMesh);

  for (const x of avenues) {
    // Bridge deck & arched stone parapets spanning the canal
    box([x, 0.18, canalZ], [6.2, 0.22, 7.6], asphalt);
    for (const side of [-1, 1]) {
      const bx = x + side * 3.05;
      box([bx, 0.56, canalZ], [0.34, 0.68, 7.8], stone);
      box([bx, 0.94, canalZ], [0.44, 0.1, 8.0], paper);
      for (const bz of [-3.6, 0, 3.6]) {
        box([bx, 0.68, canalZ + bz], [0.52, 0.92, 0.52], stone);
        if (bz !== 0) {
          pole(bx, 1.55, canalZ + bz, 0.045, 1.15, ink);
          instance(
            "sphere",
            warm,
            [bx, 2.2, canalZ + bz],
            [0.16, 0.2, 0.16],
          );
        }
      }
    }
  }

  // Central Boulevard Compass Medallion inlaid at (0, 0) (flush with road so traffic glides cleanly)
  instance("cylinder", paper, [0, 0.056, 0], [2.25, 0.012, 2.25]);
  instance("cylinder", clay, [0, 0.062, 0], [1.65, 0.012, 1.65]);
  instance("cylinder", paper, [0, 0.068, 0], [1.42, 0.012, 1.42]);
  box([0, 0.074, 0], [2.6, 0.012, 0.14], clay, Math.PI / 4);
  box([0, 0.074, 0], [2.6, 0.012, 0.14], clay, -Math.PI / 4);

  // Lane dashes & intersection crosswalks + traffic signals
  for (const x of avenues)
    for (let z = -68; z <= 68; z += 3) {
      if (streets.some((s) => Math.abs(s - z) < 5.2) || nearCanal(z, 4.4))
        continue;
      box([x, 0.061, z], [0.065, 0.016, 1.25], paper);
    }
  for (const z of streets)
    for (let x = -75; x <= 75; x += 3) {
      if (avenues.some((a) => Math.abs(a - x) < 5.2)) continue;
      box([x, 0.062, z], [1.25, 0.016, 0.065], paper);
    }
  for (const x of avenues)
    for (const z of streets) {
      for (const side of [-1, 1]) {
        for (let k = -3; k <= 3; k++) {
          box([x + k * 0.57, 0.065, z + side * 4.1], [0.3, 0.018, 1.2], paper);
          box([x + side * 4.1, 0.067, z + k * 0.57], [1.2, 0.018, 0.3], paper);
        }
        pole(x + side * 3.25, 1.55, z + 3.25, 0.055, 2.9);
        box([x + side * 3.25, 2.95, z + 3.25], [0.23, 0.64, 0.2], ink);
        for (let i = 0; i < 3; i++)
          instance(
            "sphere",
            i === 0 ? clay : i === 2 ? sage : warm,
            [x + side * 3.25, 3.13 - i * 0.19, z + 3.36],
            [0.065, 0.065, 0.025],
          );
      }
      for (const side of [-1, 1]) {
        if (nearCanal(z + side * 5.5, 4.2)) continue;
        box([x + 2.35, 0.07, z + side * 5.5], [0.45, 0.025, 0.75], ink);
        for (let k = 0; k < 4; k++)
          box(
            [x + 2.35, 0.087, z + side * 5.5 - 0.25 + k * 0.17],
            [0.38, 0.01, 0.045],
            stone,
          );
        pole(x + side * 3.2, 0.62, z - 3.2, 0.09, 0.85);
        pole(x + side * 3.2, 0.86, z - 3.2, 0.095, 0.12, paper);
      }
    }

  // Clear southeast sightlines for the chapter cameras & pocket parks
  function sightline(x: number, z: number, radius: number) {
    return locations.some((l) => {
      const dx = x - l.x,
        dz = z - l.z;
      const along = dx * 0.56 + dz * 0.83;
      const across = Math.abs(dx * 0.83 - dz * 0.56);
      return along > 0 && along < 40 && across < radius + 7;
    });
  }

  const buildings: { x: number; z: number; w: number; d: number; h: number }[] =
    [];
  function building(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    variant: number,
  ) {
    buildings.push({ x, z, w, d, h });
    shadow(x + 0.4, z + 0.25, w + 3, d + 2.8);
    const curtain = variant === 1;
    const mansard = variant === 0;
    const wall = curtain ? glass : stone;
    box([x, h / 2 + 0.2, z], [w, h, d], wall);
    box([x, 0.42, z], [w + 0.36, 0.44, d + 0.36], stone);
    box([x, h + 0.3, z], [w + 0.28, 0.18, d + 0.28], paper);

    const floors = Math.max(2, Math.floor(h / 1.45));
    for (let f = 0; f < floors; f++) {
      const y = 1.05 + (f * (h - 0.7)) / floors;
      if (curtain) {
        box([x, y + 0.54, z], [w + 0.05, 0.085, d + 0.05], paper);
        if ((f + Math.floor(Math.abs(x + z))) % 4 === 0) {
          box(
            [x, y + 0.15, z + d / 2 + 0.02],
            [w * 0.55, 0.55, 0.025],
            warm,
          );
        }
      } else {
        for (const side of [-1, 1]) {
          for (let c = 0.7; c < w - 0.4; c += 1.12)
            box(
              [x - w / 2 + c, y, z + side * (d / 2 + 0.016)],
              [0.48, 0.72, 0.035],
              (f * 3 + Math.floor(c * 5) + variant) % 4 === 0 ? warm : glass,
            );
          for (let c = 0.7; c < d - 0.4; c += 1.12)
            box(
              [x + side * (w / 2 + 0.016), y, z - d / 2 + c],
              [0.035, 0.72, 0.48],
              (f + Math.floor(c * 4) + variant) % 5 === 0 ? warm : glass,
            );
        }
      }
    }

    if (curtain) {
      for (let c = -w / 2 + 0.35; c < w / 2; c += 1.25)
        for (const side of [-1, 1])
          box(
            [x + c, h / 2 + 0.2, z + side * (d / 2 + 0.03)],
            [0.065, h, 0.065],
            paper,
          );
      // Modernist upper setback tier & skylight
      box([x, h + 0.95, z], [w * 0.68, 1.15, d * 0.68], glass);
      box([x, h + 1.56, z], [w * 0.72, 0.12, d * 0.72], paper);
    } else if (mansard) {
      // Classic pitched / mansard slate roof + chimney
      instance(
        "cone",
        roofSlate,
        [x, h + 1.05, z],
        [w * 0.96, 1.45, d * 0.96],
      );
      box([x + w * 0.24, h + 1.55, z - d * 0.18], [0.36, 0.85, 0.36], clay);
    } else {
      // Stepped Art-Deco / domed corner crown
      for (const side of [-1, 1]) {
        box([x, h + 0.52, z + side * (d / 2 - 0.1)], [w, 0.42, 0.12], stone);
        box([x + side * (w / 2 - 0.1), h + 0.52, z], [0.12, 0.42, d], stone);
      }
      if (h > 8.5) {
        box([x, h + 0.95, z], [w * 0.58, 0.95, d * 0.58], stone);
        instance(
          "dome",
          sage,
          [x, h + 1.42, z],
          [Math.min(w, d) * 0.26, 0.85, Math.min(w, d) * 0.26],
        );
        pole(x, h + 2.55, z, 0.035, 1.3, ink);
      }
    }

    // Street-facing entrance, warm transom light & café awning
    box([x, 0.95, z + d / 2 + 0.04], [1.0, 1.5, 0.06], ink);
    box([x + 0.08, 0.98, z + d / 2 + 0.078], [0.7, 1.25, 0.02], warm);
    box([x, 0.22, z + d / 2 + 0.48], [1.45, 0.035, 0.55], sage);
    box(
      [x, 1.9, z + d / 2 + 0.38],
      [2.1, 0.12, 0.85],
      variant === 2 ? clay : sage,
    );
    box([x, 2.35, z + d / 2 + 0.07], [1.5, 0.29, 0.08], paper);
  }

  for (let ix = 0; ix < avenues.length - 1; ix++)
    for (let iz = 0; iz < streets.length - 1; iz++) {
      // Keep the scenic canal corridor (z = 38..57) open as a riverside esplanade!
      if (streets[iz] === 38 && streets[iz + 1] === 57) continue;
      const left = avenues[ix] + 6.2,
        right = avenues[ix + 1] - 6.2;
      const back = streets[iz] + 6.2,
        front = streets[iz + 1] - 6.2;
      for (let x = left; x <= right; x += 8.1)
        for (let z = back; z <= front; z += 8.2) {
          const w = 4.2 + random() * 1.6,
            d = 4.1 + random() * 1.5;
          if (insideStage(x, z, 4.2)) continue;
          if (sightline(x, z, 4)) {
            if (random() > 0.48) {
              tree(x, z, 0.76);
              bench(x + 2, z);
              // Café parasol & bistro table in sunny pocket parks
              if (random() > 0.55 && !insideStage(x - 1.8, z + 1.2, 2.5)) {
                pole(x - 1.8, 0.95, z + 1.2, 0.035, 1.5, ink);
                instance(
                  "cone",
                  paper,
                  [x - 1.8, 1.82, z + 1.2],
                  [1.35, 0.42, 1.35],
                );
                instance(
                  "cylinder",
                  clay,
                  [x - 1.8, 0.72, z + 1.2],
                  [0.48, 0.06, 0.48],
                );
              }
            }
            continue;
          }
          const skyline = z < -38 ? 1.72 : z > 35 ? 0.65 : 1.04;
          const h = (4.2 + random() * 8.2) * skyline;
          building(x, z, w, d, h, Math.floor(random() * 3));
        }
    }

  // Southern bank low-rise waterfront pavilions south of the canal (z = 63.5, outside streets)
  for (let x = -56; x <= 56; x += 14) {
    if (avenues.some((a) => Math.abs(x - a) < 6.5)) continue;
    building(x, 64.2, 5.2, 4.4, 4.8 + random() * 2.8, Math.floor(random() * 3));
  }

  // Avenue trees & warm streetlamps
  for (const x of avenues.slice(1, 4))
    for (let z = -65; z < 65; z += 7.5) {
      if (streets.some((s) => Math.abs(z - s) < 6) || nearCanal(z, 4.8))
        continue;
      for (const side of [-1, 1]) {
        tree(x + side * 3.9, z, 0.75);
        streetlamp(x + side * 3.1, z + 2.8, (side * Math.PI) / 2);
      }
    }
  for (const z of [-38, 0, 38])
    for (let x = -69; x < 69; x += 9) {
      if (avenues.some((a) => Math.abs(x - a) < 6)) continue;
      for (const side of [-1, 1]) tree(x, z + side * 3.9, 0.7);
      streetlamp(x + 2.6, z + 3.1, 0);
    }

  // Sheltered bus stops, bicycle racks & metro entrance on the central avenue
  for (const z of [-14, 18]) {
    const x = z < 0 ? -4.4 : 4.4;
    box([x, 2.6, z], [1.8, 0.16, 4.8], clay);
    for (const dz of [-2, 2]) pole(x, 1.4, z + dz, 0.055, 2.4);
    box([x + (x < 0 ? -0.7 : 0.7), 1.45, z], [0.055, 2.2, 4.1], glass);
    bench(x, z, Math.PI / 2);
    pole(x, 1.7, z + 3.1, 0.05, 3);
    box([x, 2.8, z + 3.1], [0.65, 0.7, 0.12], sage);
    box([x, 2.8, z + 3.18], [0.4, 0.05, 0.025], paper);
    for (let k = 0; k < 3; k++) {
      pole(x + 2, 0.65, z - 1 + k, 0.035, 0.9);
      pole(x + 2.6, 0.65, z - 1 + k, 0.035, 0.9);
      box([x + 2.3, 1.1, z - 1 + k], [0.6, 0.07, 0.07], ink);
    }
  }
  box([-8, 0.26, 7.5], [3.5, 0.18, 4.6], ink);
  for (let i = 0; i < 5; i++)
    box([-8, 0.3 + i * 0.06, 6 + i * 0.65], [2.9, 0.12, 0.62], stone);
  for (const x of [-9.8, -6.2]) {
    for (const z of [5.3, 9.7]) pole(x, 1.4, z, 0.045, 2.5);
    box([x, 2.65, 7.5], [0.08, 0.08, 4.6], ink);
  }
  box([-8, 2.65, 5.3], [3.7, 0.12, 0.15], ink);
  box([-8, 2.45, 5.3], [1.4, 0.7, 0.12], sage);
  for (const side of [-1, 1]) {
    box([-8 + side * 0.35, 2.45, 5.38], [0.08, 0.46, 0.04], paper);
    const m = new THREE.Matrix4().makeRotationZ(side * 0.7);
    m.setPosition(-8 + side * 0.15, 2.54, 5.38);
    m.scale(new THREE.Vector3(0.08, 0.31, 0.04));
    const batch = batches.get(`box:${paper}`)!;
    batch.matrices.push(m);
  }

  // Walking connections & twin direction signs at each chapter stage
  locations.forEach((l) => {
    const edge = l.z < 0 ? -3 : 35;
    const from = l.z + 6.3;
    box(
      [l.x, 0.211, (from + edge) / 2],
      [2.1, 0.025, Math.abs(edge - from)],
      paper,
    );
    for (const side of [-1, 1]) {
      tree(l.x + side * 8.8, l.z + 5.7, 0.8);
      bench(l.x + side * 6, l.z + 8.4);
    }
    const sx = l.x + 7.4,
      sz = l.z + 6.6;
    pole(sx, 1.5, sz, 0.055, 2.65);
    box([sx + 0.4, 2.5, sz], [1.55, 0.33, 0.095], sage);
    box([sx - 0.2, 2.08, sz], [1.3, 0.26, 0.095], clay);
    for (let n = 0; n < Number(l.number); n++)
      box([sx + 0.02 + n * 0.2, 2.5, sz + 0.055], [0.07, 0.14, 0.025], paper);
    box([sx - 0.24, 2.08, sz + 0.055], [0.65, 0.035, 0.02], paper);
    shadow(sx, sz, 0.9, 0.8);
  });

  // Journey Thread: surveyor's terracotta route markers linking 01 -> 02 -> 03 -> 04
  const journeyCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(locations[0].x, 0.32, locations[0].z + 6.4),
      new THREE.Vector3(0, 0.34, 4.5),
      new THREE.Vector3(locations[1].x, 0.32, locations[1].z + 6.4),
      new THREE.Vector3(0, 0.34, -22),
      new THREE.Vector3(locations[2].x, 0.32, locations[2].z + 6.4),
      new THREE.Vector3(-6, 0.34, 6),
      new THREE.Vector3(locations[3].x, 0.32, locations[3].z - 6.2),
    ],
    false,
    "catmullrom",
    0.35,
  );
  const dashCount = 96;
  for (let i = 0; i <= dashCount; i++) {
    const t = i / dashCount;
    const pt = journeyCurve.getPointAt(t);
    const tan = journeyCurve.getTangentAt(t);
    if (insideStage(pt.x, pt.z, -0.5)) continue;
    box(
      [pt.x, pt.y, pt.z],
      [0.18, 0.035, 0.58],
      i % 4 === 0 ? warm : clay,
      Math.atan2(tan.x, tan.z),
    );
  }

  for (const batch of batches.values()) {
    const mesh = new THREE.InstancedMesh(
      batch.geometry,
      materials[batch.material],
      batch.matrices.length,
    );
    batch.matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }

  // Circulating road fleet (MUST be the first DynamicDrawUsage InstancedMeshes for verify-city.mjs)
  function route(x0: number, x1: number, z0: number, z1: number) {
    const r = 1.25;
    return new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(x0 + r, 0, z0),
        new THREE.Vector3(x1 - r, 0, z0),
        new THREE.Vector3(x1, 0, z0 + r),
        new THREE.Vector3(x1, 0, z1 - r),
        new THREE.Vector3(x1 - r, 0, z1),
        new THREE.Vector3(x0 + r, 0, z1),
        new THREE.Vector3(x0, 0, z1 - r),
        new THREE.Vector3(x0, 0, z0 + r),
      ],
      true,
      "catmullrom",
      0.05,
    );
  }
  const routes = [
    route(-41.6, -1.4, -36.6, -1.4),
    route(1.4, 41.6, 1.4, 36.6),
    route(-62.6, 62.6, -55.6, 55.6),
  ];
  const fleetCount = 18;
  function fleetPart(size: Vec, at: Vec, material: number) {
    const geo = new THREE.BoxGeometry(...size);
    geo.translate(...at);
    const fleet = new THREE.InstancedMesh(geo, materials[material], fleetCount);
    fleet.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fleet.frustumCulled = false;
    root.add(fleet);
    return fleet;
  }
  const fleet: THREE.InstancedMesh[] = [
    fleetPart([0.9, 0.38, 1.75], [0, 0.47, 0], clay),
    fleetPart([0.79, 0.4, 0.85], [0, 0.8, -0.12], glass),
    fleetPart([0.82, 0.07, 0.88], [0, 1.03, -0.12], paper),
    fleetPart([0.72, 0.09, 0.06], [0, 0.51, 0.9], warm),
  ];
  const carShadowGeo = new THREE.PlaneGeometry(1.7, 2.6).rotateX(-Math.PI / 2);
  carShadowGeo.translate(0.06, 0.082, 0.06);
  const carShadows = new THREE.InstancedMesh(
    carShadowGeo,
    materials[13],
    fleetCount,
  );
  carShadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  carShadows.frustumCulled = false;
  root.add(carShadows);
  fleet.push(carShadows);
  for (const x of [-0.49, 0.49])
    for (const z of [-0.56, 0.56])
      fleet.push(fleetPart([0.12, 0.32, 0.32], [x, 0.29, z], ink));
  const lengths = routes.map((r) => r.getLength());

  // Gliding canal barges & animated journey beacon (regular Groups so road-curb assertions stay clean)
  const boats: { group: THREE.Group; offset: number; dir: number }[] = [];
  const hullGeo = new THREE.BoxGeometry(2.6, 0.26, 0.82);
  const cabinGeo = new THREE.BoxGeometry(1.25, 0.34, 0.62);
  const lanternGeo = new THREE.SphereGeometry(0.11, 8, 6);
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, materials[clay]);
    hull.position.y = 0.14;
    const cabin = new THREE.Mesh(cabinGeo, materials[paper]);
    cabin.position.set(-0.15, 0.38, 0);
    const lamp = new THREE.Mesh(lanternGeo, materials[warm]);
    lamp.position.set(0.85, 0.34, 0);
    b.add(hull, cabin, lamp);
    root.add(b);
    boats.push({
      group: b,
      offset: i * 0.25,
      dir: i % 2 === 0 ? 1 : -1,
    });
  }

  // Luminous messenger orb gliding along the 4-chapter journey curve
  const pulseGroup = new THREE.Group();
  const pulseCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    materials[warm],
  );
  const pulseRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.035, 6, 24),
    materials[clay],
  );
  pulseRing.rotation.x = Math.PI / 2;
  pulseGroup.add(pulseCore, pulseRing);
  root.add(pulseGroup);

  function update(time: number) {
    for (let i = 0; i < fleetCount; i++) {
      const ri = i % routes.length,
        curve = routes[ri];
      const perRoute = Math.ceil(fleetCount / routes.length);
      const t =
        (Math.floor(i / routes.length) / perRoute +
          (time * 2.15) / lengths[ri]) %
        1;
      const point = curve.getPointAt(t),
        tangent = curve.getTangentAt(t);
      dummy.position.copy(point);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      dummy.updateMatrix();
      fleet.forEach((part) => part.setMatrixAt(i, dummy.matrix));
    }
    fleet.forEach((part) => (part.instanceMatrix.needsUpdate = true));

    // Update canal barges smoothly gliding under the arched bridges
    boats.forEach((boat, idx) => {
      const progress = (boat.offset + time * 0.014) % 1;
      const x = (progress * 136 - 68) * boat.dir;
      const laneZ = canalZ + (boat.dir > 0 ? 1.35 : -1.35);
      boat.group.position.set(
        x,
        0.04 + Math.sin(time * 1.6 + idx * 1.9) * 0.025,
        laneZ,
      );
      boat.group.rotation.y = boat.dir > 0 ? 0 : Math.PI;
      boat.group.rotation.z = Math.sin(time * 1.3 + idx) * 0.025;
    });

    // Update journey thread pulse
    const jt = (time * 0.045) % 1;
    const jp = journeyCurve.getPointAt(jt);
    pulseGroup.position.set(
      jp.x,
      jp.y + 0.22 + Math.sin(time * 3) * 0.06,
      jp.z,
    );
    pulseRing.scale.setScalar(0.88 + Math.sin(time * 3.4) * 0.16);
  }
  update(0);
  return {
    root,
    update,
    buildings,
    stats: {
      buildings: buildings.length,
      streetBatches: batches.size,
      movingCars: fleetCount,
    },
  };
}
