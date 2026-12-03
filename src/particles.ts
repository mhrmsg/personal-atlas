import * as THREE from "three";
import { locations, seededRandom } from "./terrain";

// Position + lifetime ping-pong textures; curl-noise + 3D cursor vortex integrated on GPU.
export class PigmentParticles {
  readonly size = 128;
  targets: THREE.WebGLRenderTarget[];
  current = 0;
  computeScene = new THREE.Scene();
  computeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene = new THREE.Scene();
  origins: THREE.DataTexture;
  compute: THREE.ShaderMaterial;
  material: THREE.ShaderMaterial;
  quad: THREE.Mesh;
  points: THREE.Points;
  position = new THREE.Vector3();
  reset = true;
  worldMode = true;
  constructor(depth: THREE.Texture) {
    const n = this.size * this.size,
      rnd = seededRandom(7531),
      data = new Float32Array(n * 4),
      uv = new Float32Array(n * 2),
      color = new Float32Array(n * 3),
      seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      uv.set(
        [
          ((i % this.size) + 0.5) / this.size,
          (Math.floor(i / this.size) + 0.5) / this.size,
        ],
        i * 2,
      );
      seed[i] = rnd();
    }
    this.origins = new THREE.DataTexture(
      data,
      this.size,
      this.size,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    this.targets = [0, 1].map(
      () =>
        new THREE.WebGLRenderTarget(this.size, this.size, {
          type: THREE.HalfFloatType,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          depthBuffer: false,
        }),
    );
    this.compute = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uPrevious: { value: this.targets[0].texture },
        uOrigin: { value: this.origins },
        uTime: { value: 0 },
        uDelta: { value: 0 },
        uReset: { value: 1 },
        uForce: { value: 0.25 },
        uBrush: { value: new THREE.Vector3(999, 999, 999) },
        uWorldScale: { value: 1 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;
        uniform sampler2D uPrevious;uniform sampler2D uOrigin;
        uniform float uTime;uniform float uDelta;uniform float uReset;
        uniform float uForce;uniform vec3 uBrush;uniform float uWorldScale;
        void main(){
          vec4 origin=texture2D(uOrigin,vUv);
          vec4 p=texture2D(uPrevious,vUv);
          if(uReset>.5){gl_FragColor=vec4(origin.xyz,origin.w);return;}
          p.w-=uDelta*(.085+origin.w*.11);
          if(p.w<=0.){p=vec4(origin.xyz,1.);}
          float freq=mix(.75,.16,uWorldScale);
          vec3 flow=vec3(
            sin(p.y*freq+uTime*.34)+cos(p.z*freq*.9-uTime*.24),
            .28+sin(p.z*freq*.7+p.x*freq*.8+uTime*.26)*.55,
            cos(p.y*freq*.85-uTime*.22)-sin(p.x*freq*.75+uTime*.19)
          );
          vec3 diff=p.xyz-uBrush;
          float radius=mix(3.6,11.5,uWorldScale);
          float swirl=exp(-dot(diff,diff)/(radius*radius));
          vec3 tangent=vec3(-diff.z,.35,diff.x);
          vec3 impulse=(normalize(tangent+vec3(.001))*1.35+normalize(diff+vec3(.001))*.65)*swirl*mix(2.2,6.8,uWorldScale);
          p.xyz+=(flow*uForce*mix(.85,2.6,uWorldScale)+impulse)*uDelta;
          p.xyz=mix(p.xyz,origin.xyz,uDelta*mix(.07,.035,uWorldScale));
          gl_FragColor=p;
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compute);
    this.computeScene.add(this.quad);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3),
    );
    geometry.setAttribute("aUv", new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexColors: true,
      uniforms: {
        uPosition: { value: this.targets[0].texture },
        uOpacity: { value: 0 },
        uPixelRatio: { value: 1 },
        uTime: { value: 0 },
        uTwilight: { value: 0 },
        uBlueprint: { value: 0 },
        tDepth: { value: depth },
        uResolution: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: `attribute vec2 aUv;attribute float aSeed;
        uniform sampler2D uPosition;uniform float uPixelRatio;uniform float uTime;
        varying vec3 vColor;varying float vLife;varying float vDepth;varying float vSeed;
        void main(){
          vec4 particle=texture2D(uPosition,aUv);
          vLife=particle.w;vColor=color;vSeed=aSeed;
          vec4 mv=modelViewMatrix*vec4(particle.xyz,1.);
          vDepth=-mv.z/240.;
          gl_Position=projectionMatrix*mv;
          float pulse=.78+.34*sin(uTime*2.1+aSeed*18.8);
          gl_PointSize=clamp((128.*pulse)*uPixelRatio/max(-mv.z,1.),1.2,10.5);
        }`,
      fragmentShader: `varying vec3 vColor;varying float vLife;varying float vDepth;varying float vSeed;
        uniform float uOpacity;uniform float uTwilight;uniform float uBlueprint;
        uniform sampler2D tDepth;uniform vec2 uResolution;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float d=length(p);
          if(d>.5)discard;
          float terrain=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;
          if(vDepth>terrain+.0035)discard;
          float fadeIn=smoothstep(0.,.16,vLife)*smoothstep(1.,.78,vLife);
          float alpha=(1.-smoothstep(.06,.5,d))*.56*uOpacity*fadeIn;
          vec3 duskTint=mix(vec3(1.,.73,.34),vec3(.96,.56,.28),vSeed);
          vec3 blueTint=mix(vec3(.88,.93,.98),vec3(.95,.78,.46),step(.68,vSeed));
          vec3 finalColor=mix(vColor,duskTint,uTwilight*.86);
          finalColor=mix(finalColor,blueTint,uBlueprint*.9);
          gl_FragColor=vec4(finalColor,alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.setWorldSource();
  }

  /** Populate drifting atmospheric motes across avenues, canal, and chapter landmarks. */
  setWorldSource() {
    const n = this.size * this.size,
      rng = seededRandom(5913),
      data = this.origins.image.data as Float32Array,
      colors = this.points.geometry.attributes.color;
    for (let i = 0; i < n; i++) {
      let x = 0,
        y = 0,
        z = 0;
      const roll = rng();
      if (roll < 0.48) {
        // Cluster softly around the four life chapters & connecting path
        const loc = locations[i % locations.length];
        const angle = rng() * Math.PI * 2;
        const radius = Math.pow(rng(), 0.65) * 12.5;
        x = loc.x + Math.cos(angle) * radius;
        z = loc.z + Math.sin(angle) * radius;
        y = 0.6 + rng() * 9.5;
      } else if (roll < 0.72) {
        // Drift along the scenic southern canal & central plaza
        x = (rng() - 0.5) * 126;
        z = 47.5 + (rng() - 0.5) * 7.5;
        y = 0.5 + rng() * 5.2;
      } else {
        // Wide atmospheric veil over the miniature city
        x = (rng() - 0.5) * 118;
        z = (rng() - 0.5) * 104;
        y = 1.2 + rng() * 14.5;
      }
      data.set([x, y, z, rng()], i * 4);
      const warmAccent = rng() > 0.58;
      const c = new THREE.Color().setHSL(
        warmAccent ? 0.045 + rng() * 0.055 : 0.23 + rng() * 0.08,
        warmAccent ? 0.42 + rng() * 0.22 : 0.22 + rng() * 0.16,
        0.30 + rng() * 0.22,
      );
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
    this.origins.needsUpdate = true;
    this.position.set(0, 0, 0);
    this.worldMode = true;
    this.reset = true;
  }

  setSource(root: THREE.Object3D, origin: THREE.Vector3) {
    root.updateWorldMatrix(true, true);
    const triangles: {
      a: THREE.Vector3;
      b: THREE.Vector3;
      c: THREE.Vector3;
      area: number;
      kind: number;
    }[] = [];
    let area = 0;
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const p = object.geometry.attributes.position,
        indices = object.geometry.index,
        count = indices ? indices.count : p.count;
      const mat = object.material as THREE.ShaderMaterial;
      if (mat.uniforms.uKind?.value === 13) return;
      for (let i = 0; i < count; i += 3) {
        const a = new THREE.Vector3()
          .fromBufferAttribute(p, indices ? indices.getX(i) : i)
          .applyMatrix4(object.matrixWorld)
          .sub(origin);
        const b = new THREE.Vector3()
          .fromBufferAttribute(p, indices ? indices.getX(i + 1) : i + 1)
          .applyMatrix4(object.matrixWorld)
          .sub(origin);
        const c = new THREE.Vector3()
          .fromBufferAttribute(p, indices ? indices.getX(i + 2) : i + 2)
          .applyMatrix4(object.matrixWorld)
          .sub(origin);
        const cross = b.clone().sub(a).cross(c.clone().sub(a));
        const triArea = cross.length() * 0.5;
        // Skip flat ground plinths so floor tiles remain clean and speck-free
        if (triArea > 0.0001) {
          const ny = Math.abs(cross.y / (triArea * 2));
          if (ny > 0.9 && a.y < 0.35 && b.y < 0.35 && c.y < 0.35) continue;
        }
        area += triArea;
        triangles.push({
          a,
          b,
          c,
          area,
          kind: mat.uniforms?.uKind?.value ?? 1,
        });
      }
    });
    if (!triangles.length) return;
    const rng = seededRandom(319),
      data = this.origins.image.data as Float32Array,
      colors = this.points.geometry.attributes.color;
    for (let i = 0; i < this.size * this.size; i++) {
      const target = rng() * area;
      let lo = 0,
        hi = triangles.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (triangles[mid].area < target) lo = mid + 1;
        else hi = mid;
      }
      const tri = triangles[lo],
        u = Math.sqrt(rng()),
        v = rng();
      const p = tri.a
        .clone()
        .multiplyScalar(1 - u)
        .addScaledVector(tri.b, u * (1 - v))
        .addScaledVector(tri.c, u * v);
      // Mix surface silhouette sampling with gentle upward ambient halo
      if (rng() > 0.76) {
        p.x += (rng() - 0.5) * 4.2;
        p.y += rng() * 3.8;
        p.z += (rng() - 0.5) * 4.2;
      }
      data.set([p.x, p.y, p.z, rng()], i * 4);
      const isWarm = tri.kind === 14 || tri.kind === 8;
      const isGreen = tri.kind === 2 || tri.kind === 9;
      const c = new THREE.Color().setHSL(
        isWarm
          ? 0.05 + rng() * 0.05
          : isGreen
            ? 0.24 + rng() * 0.06
            : 0.08 + rng() * 0.06,
        isWarm ? 0.48 + rng() * 0.2 : 0.24 + rng() * 0.18,
        0.28 + rng() * 0.2,
      );
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
    this.origins.needsUpdate = true;
    this.position.copy(origin);
    this.worldMode = false;
    this.reset = true;
  }

  update(
    renderer: THREE.WebGLRenderer,
    time: number,
    delta: number,
    force: number,
    worldCursor: THREE.Vector3,
    twilight = 0,
    blueprint = 0,
  ) {
    this.compute.uniforms.uPrevious.value = this.targets[this.current].texture;
    this.compute.uniforms.uTime.value = time;
    this.compute.uniforms.uDelta.value = delta;
    this.compute.uniforms.uReset.value = this.reset ? 1 : 0;
    this.compute.uniforms.uForce.value = force;
    this.compute.uniforms.uWorldScale.value = this.worldMode ? 1 : 0;
    this.compute.uniforms.uBrush.value.copy(worldCursor).sub(this.position);
    this.current = 1 - this.current;
    renderer.setRenderTarget(this.targets[this.current]);
    renderer.render(this.computeScene, this.computeCamera);
    renderer.setRenderTarget(null);
    this.material.uniforms.uPosition.value = this.targets[this.current].texture;
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uTwilight.value = twilight;
    this.material.uniforms.uBlueprint.value = blueprint;
    this.reset = false;
    this.points.position.copy(this.position);
  }
  resize(w: number, h: number, dpr: number) {
    this.material.uniforms.uResolution.value.set(w * dpr, h * dpr);
    this.material.uniforms.uPixelRatio.value = dpr;
  }
  dispose() {
    this.targets.forEach((t) => t.dispose());
    this.origins.dispose();
    this.compute.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
    this.points.geometry.dispose();
  }
}
