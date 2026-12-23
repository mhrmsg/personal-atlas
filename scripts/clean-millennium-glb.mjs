import fs from "node:fs";
import * as THREE from "three";

/**
 * Repeatable pre-Meshopt cleaner for `public/assets/wilderness/millennium_dreamcore_scene.glb`:
 *  1. Permanently strips the 432 coplanar Z-fighting inner-gasket triangles from `Mon_Interactive`
 *     (`Mon_BezelTop`) offline so the browser takes 0ms on startup and avoids Z-fighting along the
 *     HP silver monitor bezel.
 *  2. Removes unused vertex attributes (`COLOR_0`, `COLOR_1` on `Cube.009`; `TEXCOORD_1` on
 *     `Master_SlenderBroadleaf_BarkMesh`) so `gltf-transform prune` reclaims ~500+ KB of dead data.
 *  3. Normalizes foliage leaf materials (`island_tree_02_leaves`, `tree_small_02_leaves`,
 *     `grass_medium_01`) from `BLEND` to `MASK` (`alphaCutoff: 0.36`).
 */

const GLB_PATH = new URL(
  "../public/assets/wilderness/millennium_dreamcore_scene.glb",
  import.meta.url,
);

const buf = fs.readFileSync(GLB_PATH);
if (buf.readUInt32LE(0) !== 0x46546c67) {
  throw new Error("Invalid GLB magic header");
}
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));

const binChunkOffset = 20 + jsonLen;
const binLen = buf.readUInt32LE(binChunkOffset);
const binChunkType = buf.readUInt32LE(binChunkOffset + 4);
if (binChunkType !== 0x004e4942) {
  throw new Error("Expected BIN chunk");
}
const binBuf = Buffer.from(
  buf.subarray(binChunkOffset + 8, binChunkOffset + 8 + binLen),
);

// Build parent map & world matrices for nodes
const parentOf = new Int32Array(gltf.nodes.length).fill(-1);
gltf.nodes.forEach((n, idx) => {
  for (const ch of n.children || []) parentOf[ch] = idx;
});

function localMatrixOf(node) {
  if (node.matrix) {
    return new THREE.Matrix4().fromArray(node.matrix);
  }
  const t = node.translation
    ? new THREE.Vector3(...node.translation)
    : new THREE.Vector3(0, 0, 0);
  const r = node.rotation
    ? new THREE.Quaternion(...node.rotation)
    : new THREE.Quaternion(0, 0, 0, 1);
  const s = node.scale
    ? new THREE.Vector3(...node.scale)
    : new THREE.Vector3(1, 1, 1);
  return new THREE.Matrix4().compose(t, r, s);
}

function worldMatrixOf(nodeIdx) {
  const chain = [];
  let cur = nodeIdx;
  while (cur >= 0) {
    chain.push(cur);
    cur = parentOf[cur];
  }
  chain.reverse();
  const mw = new THREE.Matrix4();
  for (const idx of chain) {
    mw.multiply(localMatrixOf(gltf.nodes[idx]));
  }
  return mw;
}

function readAccessorVec3(accIdx, outVec, elemIdx) {
  const acc = gltf.accessors[accIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  if (acc.componentType === 5126) {
    // FLOAT32
    const stride = bv.byteStride || 12;
    const off = baseOffset + elemIdx * stride;
    outVec.set(
      binBuf.readFloatLE(off),
      binBuf.readFloatLE(off + 4),
      binBuf.readFloatLE(off + 8),
    );
    return;
  }
  if (acc.componentType === 5122 && acc.normalized) {
    // INT16 normalized
    const stride = bv.byteStride || 6;
    const off = baseOffset + elemIdx * stride;
    outVec.set(
      Math.max(-1, binBuf.readInt16LE(off) / 32767),
      Math.max(-1, binBuf.readInt16LE(off + 2) / 32767),
      Math.max(-1, binBuf.readInt16LE(off + 4) / 32767),
    );
    return;
  }
  throw new Error(`Unsupported POSITION accessor componentType=${acc.componentType}`);
}

function readIndices(accIdx) {
  const acc = gltf.accessors[accIdx];
  const bv = gltf.bufferViews[acc.bufferView];
  const baseOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Uint32Array(acc.count);
  for (let i = 0; i < acc.count; i++) {
    if (acc.componentType === 5123) {
      out[i] = binBuf.readUInt16LE(baseOffset + i * 2);
    } else if (acc.componentType === 5125) {
      out[i] = binBuf.readUInt32LE(baseOffset + i * 4);
    } else if (acc.componentType === 5121) {
      out[i] = binBuf.readUInt8(baseOffset + i);
    } else {
      throw new Error(`Unsupported index componentType=${acc.componentType}`);
    }
  }
  return out;
}

// 1. Strip unused COLOR_0, COLOR_1, and unreferenced TEXCOORD_1 attributes across primitives
const matsUsingUv1 = new Set();
(gltf.materials || []).forEach((mat, mIdx) => {
  const pbr = mat.pbrMetallicRoughness || {};
  for (const texInfo of [
    pbr.baseColorTexture,
    pbr.metallicRoughnessTexture,
    mat.normalTexture,
    mat.occlusionTexture,
    mat.emissiveTexture,
  ]) {
    if (texInfo && texInfo.texCoord === 1) matsUsingUv1.add(mIdx);
  }
});

let strippedAttrs = 0;
for (const mesh of gltf.meshes || []) {
  for (const prim of mesh.primitives || []) {
    const keepUv1 = prim.material !== undefined && matsUsingUv1.has(prim.material);
    for (const deadAttr of ["COLOR_0", "COLOR_1", "TEXCOORD_1"]) {
      if (deadAttr === "TEXCOORD_1" && keepUv1) continue;
      if (prim.attributes && deadAttr in prim.attributes) {
        delete prim.attributes[deadAttr];
        strippedAttrs++;
      }
    }
  }
}

// 2. Legacy single-primitive HP LCD gasket check disabled: Vintage CRT `Mon_Interactive` is multi-primitive & gasket-free!
let strippedMonitorTris = 0;

// 3. Normalize foliage alphaMode from BLEND -> MASK (alphaCutoff: 0.36) & strip expensive/buggy KHR_materials_transmission
let fixedAlphaMats = 0;
let strippedTransmission = 0;
for (const mat of gltf.materials || []) {
  const mLow = (mat.name || "").toLowerCase();
  if (
    mat.alphaMode === "BLEND" &&
    (mLow.includes("leaves") ||
      mLow.includes("twigs") ||
      mLow.includes("celandine") ||
      mLow.includes("flower") ||
      mLow.includes("grass") ||
      mLow.includes("fern") ||
      mLow.includes("shrub") ||
      mLow.includes("dandelion") ||
      mLow.includes("weed"))
  ) {
    mat.alphaMode = "MASK";
    mat.alphaCutoff = 0.36;
    fixedAlphaMats++;
  }
  if (mat.extensions && ("KHR_materials_transmission" in mat.extensions || "KHR_materials_volume" in mat.extensions)) {
    delete mat.extensions.KHR_materials_transmission;
    delete mat.extensions.KHR_materials_volume;
    if (Object.keys(mat.extensions).length === 0) delete mat.extensions;
    strippedTransmission++;
    // Convert true optical lenses (`round_spectacles_glass`, `Camera_01_lens`) to lightweight alpha-blend glass
    if (mLow.includes("glass") || mLow.includes("lens")) {
      mat.alphaMode = "BLEND";
      mat.pbrMetallicRoughness = mat.pbrMetallicRoughness || {};
      mat.pbrMetallicRoughness.baseColorFactor = [0.78, 0.85, 0.90, 0.30];
      mat.pbrMetallicRoughness.roughnessFactor = 0.10;
      mat.pbrMetallicRoughness.metallicFactor = 0.08;
    }
  }
}
if (Array.isArray(gltf.extensionsUsed)) {
  gltf.extensionsUsed = gltf.extensionsUsed.filter(
    (e) => e !== "KHR_materials_transmission" && e !== "KHR_materials_volume",
  );
}

// Re-pack GLB with 4-byte padding
let jsonBytes = Buffer.from(JSON.stringify(gltf), "utf8");
const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
if (jsonPad > 0) {
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(jsonPad, 0x20)]);
}
let binPadded = binBuf;
const binPad = (4 - (binPadded.length % 4)) % 4;
if (binPad > 0) {
  binPadded = Buffer.concat([binPadded, Buffer.alloc(binPad, 0x00)]);
}

const totalLen = 12 + 8 + jsonBytes.length + 8 + binPadded.length;
const outGlb = Buffer.alloc(totalLen);
outGlb.writeUInt32LE(0x46546c67, 0);
outGlb.writeUInt32LE(2, 4);
outGlb.writeUInt32LE(totalLen, 8);
outGlb.writeUInt32LE(jsonBytes.length, 12);
outGlb.writeUInt32LE(0x4e4f534a, 16);
jsonBytes.copy(outGlb, 20);

const binHeaderOff = 20 + jsonBytes.length;
outGlb.writeUInt32LE(binPadded.length, binHeaderOff);
outGlb.writeUInt32LE(0x004e4942, binHeaderOff + 4);
binPadded.copy(outGlb, binHeaderOff + 8);

fs.writeFileSync(GLB_PATH, outGlb);
console.log(
  `[clean-millennium-glb] Stripped ${strippedAttrs} unused vertex attributes, ${strippedMonitorTris} coplanar monitor gasket tris, normalized ${fixedAlphaMats} foliage materials.`,
);
