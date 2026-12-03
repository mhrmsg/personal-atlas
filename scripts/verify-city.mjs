import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
import * as THREE from "three";

// Exercise procedural geometry without a browser or WebGL context.
const terrainUrl = new URL("../src/terrain.ts", import.meta.url);
const asModule = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  ).toString("base64");
const terrainModule = asModule(fs.readFileSync(terrainUrl, "utf8"));
const { locations } = await import(terrainModule);
const citySource = fs
  .readFileSync(new URL("../src/city.ts", import.meta.url), "utf8")
  .replace('from "three"', `from "${import.meta.resolve("three")}"`)
  .replace('from "./terrain"', `from "${terrainModule}"`);
const { createCity } = await import(asModule(citySource));
const materials = Array.from({ length: 15 }, () => new THREE.ShaderMaterial());
const city = createCity(materials);
const { frameSeconds } = await import(
  asModule(
    fs.readFileSync(new URL("../src/motion.ts", import.meta.url), "utf8"),
  )
);
assert.equal(
  frameSeconds(99.8, 100),
  0,
  "A stale first RAF timestamp cannot run traffic backwards",
);
assert.equal(frameSeconds(116, 100), 0.016);
city.update(frameSeconds(99.8, 100));
const roadsX = [-64, -43, 0, 43, 64],
  roadsZ = [-57, -38, 0, 38, 57];
let instances = 0;
city.root.traverse((object) => {
  if (!object.isInstancedMesh) return;
  instances += object.count;
  assert(
    [...object.instanceMatrix.array].every(Number.isFinite),
    "All transforms must be finite",
  );
});
for (const building of city.buildings) {
  for (const place of locations) {
    const overlap =
      Math.abs(building.x - place.x) < building.w / 2 + 8 &&
      Math.abs(building.z - place.z) < building.d / 2 + 6.7;
    assert(!overlap, `A building intrudes on ${place.id}`);
  }
  assert(
    !roadsX.some((x) => Math.abs(x - building.x) < building.w / 2 + 2.7),
    "Building intrudes on a north-south road",
  );
  assert(
    !roadsZ.some((z) => Math.abs(z - building.z) < building.d / 2 + 2.7),
    "Building intrudes on an east-west road",
  );
}
const cars = city.root.children.filter(
  (o) => o.isInstancedMesh && o.instanceMatrix.usage === THREE.DynamicDrawUsage,
);
const matrix = new THREE.Matrix4();
let maxRoadDistance = 0;
for (let time = 0; time < 180; time += 0.5) {
  city.update(time);
  for (let i = 0; i < city.stats.movingCars; i++) {
    cars[0].getMatrixAt(i, matrix);
    const e = matrix.elements;
    const distance = Math.min(
      ...roadsX.map((x) => Math.abs(e[12] - x)),
      ...roadsZ.map((z) => Math.abs(e[14] - z)),
    );
    maxRoadDistance = Math.max(maxRoadDistance, distance);
    assert(distance <= 2.2, `Car ${i} crosses the curb at ${time}s`);
  }
}
city.update(10);
const first = cars[0].instanceMatrix.array.slice();
city.update(10);
assert.deepEqual(
  cars[0].instanceMatrix.array,
  first,
  "Paused simulation must keep cars stationary",
);
console.log(
  JSON.stringify(
    {
      ...city.stats,
      instances,
      maxRoadDistance: +maxRoadDistance.toFixed(3),
      simulatedSeconds: 180,
      result: "Layout and traffic checks passed",
    },
    null,
    2,
  ),
);
const geometries = new Set();
city.root.traverse((o) => {
  if (o.isMesh) {
    geometries.add(o.geometry);
    if (o.isInstancedMesh) o.dispose();
  }
});
geometries.forEach((g) => g.dispose());
materials.forEach((m) => m.dispose());
