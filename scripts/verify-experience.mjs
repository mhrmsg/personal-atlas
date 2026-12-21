import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const moduleUrl = (source) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  ).toString("base64");
const read = (file) =>
  fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const { ChapterDirector } = await import(moduleUrl(read("choreography.ts")));
const events = [];
const director = new ChapterDirector((chapter, playing) =>
  events.push([chapter, playing]),
);
director.visit(0, true);
director.update(1, 0.5, true);
assert.equal(events.length, 0, "No performance during fast camera flight");
director.update(2, 0.9, true);
director.update(2.5, 1, true);
assert.deepEqual(events, [[0, true]], "Arrival triggers exactly once");
director.update(8.1, 1, true);
assert.deepEqual(events.at(-1), [0, false], "Performance finishes");
director.update(9, 0.9, true);
assert.equal(
  events.length,
  2,
  "Camera changes do not replay a finished performance",
);
director.visit(1, true);
director.visit(3, true);
director.update(10, 0.9, true);
assert.deepEqual(
  events.at(-1),
  [3, true],
  "Interrupted navigation plays only the final chapter",
);
director.cancel();
director.update(11, 1, true);
assert.deepEqual(
  events.at(-1),
  [3, false],
  "Map mode cancels the chapter performance",
);
const count = events.length;
director.visit(2, false);
director.update(12, 1, false);
director.update(13, 1, true);
assert.equal(
  events.length,
  count,
  "Reduced motion does not queue surprise playback",
);
director.visit(1, true);
director.pause();
director.update(14, 1, true);
assert.equal(
  events.length,
  count,
  "Pausing during travel cancels arrival playback",
);
director.play(1, 15);
const frozen = director.update(16, 1, false);
assert.deepEqual(
  director.update(16, 1, false),
  frozen,
  "Paused time preserves the performance pose",
);

const { profile, journey } = await import(moduleUrl(read("content.ts")));
assert.deepEqual(Object.keys(profile).sort(), ["homeTitle", "name", "tagline"]);
assert.equal(profile.name.zh, "MHR");
assert.equal(profile.homeTitle.en, "MHR");
assert.equal(journey.length, 4);
const publicCopy = JSON.stringify({ profile, journey });
assert(
  !/\b1[3-9]\d{9}\b|[\w.+-]+@[\w.-]+\.[A-Za-z]+|20\d{2}[.年/-]/.test(
    publicCopy,
  ),
  "Public copy must not include contact details or resume dates",
);

const motionUrl = moduleUrl(read("motion.ts"));
const landmarkSource = read("landmarks.ts")
  .replace('from "three"', `from "${import.meta.resolve("three")}"`)
  .replace(
    'from "three/addons/utils/BufferGeometryUtils.js"',
    `from "${import.meta.resolve("three/addons/utils/BufferGeometryUtils.js")}"`,
  )
  .replace('from "./motion"', `from "${motionUrl}"`);
const { createLandmarks } = await import(moduleUrl(landmarkSource));
const { createInkMaterial } = await import(
  moduleUrl(
    read("illustration.ts")
      .split("export class InkComposer")[0]
      .replace('import { WarmBloom } from "./lighting";', "")
      .replace('from "three"', `from "${import.meta.resolve("three")}"`),
  )
);
const materials = Array.from({ length: 15 }, (_, i) =>
  createInkMaterial(i, { value: 0 }),
);
const stages = createLandmarks(materials);
let emitters = 0;
stages.groups.forEach((root) =>
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    assert([...mesh.geometry.attributes.position.array].every(Number.isFinite));
    if (mesh.material.uniforms.uKind.value === 13)
      assert(mesh.geometry.attributes.uv, "Contact shadows retain UVs");
    if (mesh.material.uniforms.uKind.value === 14) emitters++;
  }),
);
for (let t = 0; t < 8; t += 0.1) stages.update(t, [t, t, t, t]);
assert(emitters >= 4, "All chapters contain luminous geometry");
assert(stages.lightPools.flat().length >= 5, "All chapters cast warm light pools");

const { wildernessMeta } = await import(
  moduleUrl(read("celestial-content.ts"))
);
assert.equal(wildernessMeta.id, "wilderness", "Wilderness metadata configured");
assert(wildernessMeta.title.zh.length > 0 && wildernessMeta.title.en.length > 0);

const wildernessSource = read("wilderness.ts")
  .replace('from "three"', `from "${import.meta.resolve("three")}"`)
  .replace(
    'from "three/addons/loaders/GLTFLoader.js"',
    `from "${import.meta.resolve("three/addons/loaders/GLTFLoader.js")}"`,
  )
  .replace(
    'from "three/addons/libs/meshopt_decoder.module.js"',
    `from "${import.meta.resolve("three/addons/libs/meshopt_decoder.module.js")}"`,
  )
  .replace(
    'from "three/addons/utils/BufferGeometryUtils.js"',
    `from "${import.meta.resolve("three/addons/utils/BufferGeometryUtils.js")}"`,
  )
  .replace('from "./motion"', `from "${motionUrl}"`);
const { WildernessStage, hillHeight } = await import(moduleUrl(wildernessSource));
assert(Number.isFinite(hillHeight(0, -10)), "Hillside height function is finite");
const wilderness = new WildernessStage(4);
wilderness.update(1.5, 0.016, true, { x: 0.1, y: -0.1 }, 0, 0, 0);
assert(wilderness.stepWalk(0.25) === true, "Walking forward in wilderness succeeds");
wilderness.dispose();
const sceneGlbUrl = new URL("../public/assets/wilderness/millennium_dreamcore_scene.glb", import.meta.url);
const girlsGlbUrl = new URL("../public/assets/wilderness/xp_anime_girls.glb", import.meta.url);
assert(fs.existsSync(sceneGlbUrl) && fs.statSync(sceneGlbUrl).size > 500000, "Cycles-baked Millennium CRT study GLB present");
assert(fs.existsSync(girlsGlbUrl) && fs.statSync(girlsGlbUrl).size > 500000, "VRoid 3D anime girls GLB present");
console.log(
  "PASS: arrival, cancellation, pause, replay, public identity, lamp geometry and animation checks",
);
stages.groups.forEach((root) =>
  root.traverse((mesh) => {
    if (mesh.isMesh) mesh.geometry.dispose();
  }),
);
materials.forEach((material) => material.dispose());
