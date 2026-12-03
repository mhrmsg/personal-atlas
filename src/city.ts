import * as THREE from "three";
import { locations, seededRandom } from "./terrain";

const avenues = [-64, -43, 0, 43, 64];
const streets = [-57, -38, 0, 38, 57];
const asphalt = 11,
  glass = 12,
  stone = 7,
  ink = 6,
  paper = 4,
  sage = 9,
  clay = 8;
type Vec = [number, number, number];

/** One connected city; repeated street furniture and facade details share draw calls. */
export function createCity(materials: THREE.ShaderMaterial[]) {
  const root = new THREE.Group();
  root.name = "The city of chapters";
  const random = seededRandom(81607);
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
    crown: new THREE.IcosahedronGeometry(1, 1),
    sphere: new THREE.SphereGeometry(1, 8, 6),
    shadow: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };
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
  function tree(x: number, z: number, scale = 1) {
    if (insideStage(x, z, 0.8)) return;
    box([x, 0.26, z], [1.5, 0.18, 1.5], sage);
    shadow(x + 0.2, z + 0.15, 3 * scale, 2.7 * scale, 0.36);
    pole(x, 1.05 * scale, z, 0.09 * scale, 1.7 * scale, 3);
    instance(
      "crown",
      9,
      [x, 2.45 * scale, z],
      [0.78 * scale, 1.0 * scale, 0.78 * scale],
    );
  }
  function bench(x: number, z: number, yaw = 0) {
    shadow(x, z, yaw ? 1.4 : 2.3, yaw ? 2.3 : 1.4);
    box([x, 0.66, z], [1.7, 0.12, 0.48], clay, yaw);
    const dx = Math.cos(yaw) * 0.65,
      dz = -Math.sin(yaw) * 0.65;
    pole(x - dx, 0.42, z - dz, 0.06, 0.48);
    pole(x + dx, 0.42, z + dz, 0.06, 0.48);
  }
  function streetlamp(x: number, z: number, yaw = 0) {
    pole(x, 1.98, z, 0.055, 3.75);
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    box([x + dx * 0.42, 3.78, z + dz * 0.42], [0.1, 0.1, 0.85], ink, yaw);
    box([x + dx * 0.8, 3.72, z + dz * 0.8], [0.36, 0.1, 0.52], paper, yaw);
  }

  // Asphalt is continuous through intersections; sidewalks stop at the curb.
  box([0, -0.1, 0], [160, 0.2, 144], 0);
  for (const x of avenues) box([x, 0.025, 0], [5.4, 0.05, 140], asphalt);
  for (const z of streets) box([0, 0.026, z], [156, 0.05, 5.4], asphalt);
  for (let i = 0; i < avenues.length - 1; i++)
    for (let j = 0; j < streets.length - 1; j++) {
      const w = avenues[i + 1] - avenues[i] - 5.7,
        d = streets[j + 1] - streets[j] - 5.7;
      box(
        [
          (avenues[i] + avenues[i + 1]) / 2,
          0.1,
          (streets[j] + streets[j + 1]) / 2,
        ],
        [w, 0.19, d],
        stone,
      );
    }
  for (const x of avenues)
    for (let z = -68; z <= 68; z += 3) {
      if (streets.some((s) => Math.abs(s - z) < 5.2)) continue;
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
            i === 0 ? clay : i === 2 ? sage : paper,
            [x + side * 3.25, 3.13 - i * 0.19, z + 3.36],
            [0.065, 0.065, 0.025],
          );
      }
      // Curb drains and reflective bollards frame the pedestrian corners.
      for (const side of [-1, 1]) {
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

  // Clear southeast sight lines for the chapter cameras. This also creates small urban parks.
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
    const wall = curtain ? glass : stone;
    box([x, h / 2 + 0.2, z], [w, h, d], wall);
    box([x, 0.4, z], [w + 0.35, 0.4, d + 0.35], stone);
    box([x, h + 0.3, z], [w + 0.25, 0.18, d + 0.25], paper);
    for (const side of [-1, 1]) {
      box([x, h + 0.52, z + side * (d / 2 - 0.1)], [w, 0.4, 0.12], stone);
      box([x + side * (w / 2 - 0.1), h + 0.52, z], [0.12, 0.4, d], stone);
    }
    const floors = Math.max(2, Math.floor(h / 1.45));
    for (let f = 0; f < floors; f++) {
      const y = 1.05 + (f * (h - 0.7)) / floors;
      if (curtain) {
        box([x, y + 0.54, z], [w + 0.045, 0.085, d + 0.045], paper);
      } else {
        for (const side of [-1, 1]) {
          for (let c = 0.7; c < w - 0.4; c += 1.12)
            box(
              [x - w / 2 + c, y, z + side * (d / 2 + 0.016)],
              [0.48, 0.72, 0.035],
              (f * 3 + Math.floor(c * 5) + variant) % 5 === 0 ? 14 : glass,
            );
          for (let c = 0.7; c < d - 0.4; c += 1.12)
            box(
              [x + side * (w / 2 + 0.016), y, z - d / 2 + c],
              [0.035, 0.72, 0.48],
              (f + Math.floor(c * 4) + variant) % 6 === 0 ? 14 : glass,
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
      for (let c = -d / 2 + 0.35; c < d / 2; c += 1.25)
        for (const side of [-1, 1])
          box(
            [x + side * (w / 2 + 0.03), h / 2 + 0.2, z + c],
            [0.065, h, 0.065],
            paper,
          );
    }
    // Street-facing entrance, awning, shop sign and rooftop equipment.
    box([x, 0.95, z + d / 2 + 0.04], [1.0, 1.5, 0.06], ink);
    box([x + 0.1, 0.98, z + d / 2 + 0.078], [0.7, 1.25, 0.02], glass);
    box([x + 0.32, 0.91, z + d / 2 + 0.1], [0.035, 0.22, 0.035], paper);
    box([x, 0.22, z + d / 2 + 0.48], [1.45, 0.035, 0.55], sage);
    box(
      [x, 1.9, z + d / 2 + 0.38],
      [2.1, 0.12, 0.85],
      variant === 2 ? clay : sage,
    );
    box([x, 2.35, z + d / 2 + 0.07], [1.5, 0.29, 0.08], paper);
    box([x - w * 0.2, h + 0.66, z - d * 0.15], [0.9, 0.65, 1.1], stone);
    for (let k = 0; k < 4; k++)
      box(
        [x - w * 0.2, h + 1, z - d * 0.15 - 0.35 + k * 0.23],
        [0.7, 0.025, 0.045],
        ink,
      );
    if (h > 10) {
      box(
        [x + w * 0.15, h + 1.15, z + d * 0.1],
        [w * 0.42, 1.6, d * 0.4],
        stone,
      );
      pole(x + w * 0.15, h + 2.8, z + d * 0.1, 0.045, 2.0);
    }
  }
  for (let ix = 0; ix < avenues.length - 1; ix++)
    for (let iz = 0; iz < streets.length - 1; iz++) {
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
            if (random() > 0.55) {
              tree(x, z, 0.7);
              bench(x + 2, z);
            }
            continue;
          }
          const skyline = z < -38 ? 1.7 : z > 35 ? 0.6 : 1;
          const h = (4 + random() * 8) * skyline;
          building(x, z, w, d, h, Math.floor(random() * 3));
        }
    }

  // Regular street trees replace the former continuous woodland.
  for (const x of avenues.slice(1, 4))
    for (let z = -65; z < 65; z += 7.5) {
      if (streets.some((s) => Math.abs(z - s) < 6)) continue;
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

  // A sheltered bus stop, bicycle racks and a small metro entrance on the central avenue.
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
  // Stylized M on the entrance sign.
  for (const side of [-1, 1]) {
    box([-8 + side * 0.35, 2.45, 5.38], [0.08, 0.46, 0.04], paper);
    const m = new THREE.Matrix4().makeRotationZ(side * 0.7);
    m.setPosition(-8 + side * 0.15, 2.54, 5.38);
    m.scale(new THREE.Vector3(0.08, 0.31, 0.04));
    const batch = batches.get(`box:${paper}`)!;
    batch.matrices.push(m);
  }

  // Short walking connections join each life scene to the nearest sidewalk.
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
    // A twin direction sign gives each memory a physical address in the city.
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

  // Two circulating lanes. Each car's body, glazing and wheels are instanced as a fleet.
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
  const routes = [route(-41.6, -1.4, -36.6, -1.4), route(1.4, 41.6, 1.4, 36.6)];
  const fleetCount = 12;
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
    fleetPart([0.7, 0.09, 0.055], [0, 0.51, 0.9], paper),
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
  function update(time: number) {
    for (let i = 0; i < fleetCount; i++) {
      const ri = i % 2,
        curve = routes[ri];
      const t =
        (Math.floor(i / 2) / (fleetCount / 2) + (time * 2.1) / lengths[ri]) % 1;
      const point = curve.getPointAt(t),
        tangent = curve.getTangentAt(t);
      dummy.position.copy(point);
      dummy.scale.setScalar(1);
      dummy.rotation.set(0, Math.atan2(tangent.x, tangent.z), 0);
      dummy.updateMatrix();
      fleet.forEach((part) => part.setMatrixAt(i, dummy.matrix));
    }
    fleet.forEach((part) => (part.instanceMatrix.needsUpdate = true));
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
