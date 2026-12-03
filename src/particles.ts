import * as THREE from "three";
import { seededRandom } from "./terrain";

// Position + lifetime ping-pong textures; integration takes place on the GPU.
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
  constructor(depth: THREE.Texture) {
    const n = this.size * this.size,
      rnd = seededRandom(7531),
      data = new Float32Array(n * 4),
      uv = new Float32Array(n * 2),
      color = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2,
        h = rnd(),
        r = Math.sin(h * Math.PI) * 3.4 * (0.4 + rnd() * 0.6);
      data.set([Math.cos(a) * r, h * 6.5, Math.sin(a) * r, rnd()], i * 4);
      uv.set(
        [
          ((i % this.size) + 0.5) / this.size,
          (Math.floor(i / this.size) + 0.5) / this.size,
        ],
        i * 2,
      );
      const c = new THREE.Color().setHSL(
        0.09 + rnd() * 0.14,
        0.2 + rnd() * 0.17,
        0.26 + rnd() * 0.2,
      );
      color.set([c.r, c.g, c.b], i * 3);
    }
    this.origins = new THREE.DataTexture(
      data,
      this.size,
      this.size,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    this.origins.needsUpdate = true;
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
        uForce: { value: 0.2 },
        uPointer: { value: new THREE.Vector2() },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;uniform sampler2D uPrevious;uniform sampler2D uOrigin;uniform float uTime;uniform float uDelta;uniform float uReset;uniform float uForce;uniform vec2 uPointer;
        void main(){vec4 origin=texture2D(uOrigin,vUv);vec4 p=texture2D(uPrevious,vUv);
        if(uReset>.5){gl_FragColor=vec4(origin.xyz,origin.w);return;}
        p.w-=uDelta*(.11+origin.w*.13);if(p.w<=0.){p=vec4(origin.xyz,1.);}
        vec3 f=vec3(sin(p.y*.9+uTime*.3)+cos(p.z*.8-uTime*.2),sin(p.z*.5+p.x*.6+uTime*.2),cos(p.y*.8-uTime*.2)-sin(p.x*.7+uTime*.15));
        vec3 brush=vec3(uPointer.x*3.,2.5,uPointer.y*3.);vec3 diff=p.xyz-brush;float repulse=exp(-dot(diff,diff)*.15);
        p.xyz+=(f*uForce*.75+normalize(diff+.001)*repulse*uForce)*uDelta;p.xyz=mix(p.xyz,origin.xyz,uDelta*.065);
        gl_FragColor=p;}`,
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
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexColors: true,
      uniforms: {
        uPosition: { value: this.targets[0].texture },
        uOpacity: { value: 0 },
        uPixelRatio: { value: 1 },
        tDepth: { value: depth },
        uResolution: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: `attribute vec2 aUv;uniform sampler2D uPosition;uniform float uPixelRatio;varying vec3 vColor;varying float vLife;varying float vDepth;
        void main(){vec4 particle=texture2D(uPosition,aUv);vLife=particle.w;vColor=color;vec4 mv=modelViewMatrix*vec4(particle.xyz,1.);vDepth=-mv.z/240.;gl_Position=projectionMatrix*mv;gl_PointSize=clamp(105.*uPixelRatio/-mv.z,1.,9.);}`,
      fragmentShader: `varying vec3 vColor;varying float vLife;varying float vDepth;uniform float uOpacity;uniform sampler2D tDepth;uniform vec2 uResolution;
        void main(){vec2 p=gl_PointCoord-.5;float d=length(p);if(d>.5)discard;float terrain=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;if(vDepth>terrain+.002)discard;
        float alpha=(1.-smoothstep(.07,.5,d))*.38*uOpacity*smoothstep(0.,.12,vLife);
        gl_FragColor=vec4(vColor,alpha);
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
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
      if (mat.uniforms.uKind?.value >= 13) return;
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
        area += b.clone().sub(a).cross(c.clone().sub(a)).length() * 0.5;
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
      data.set([p.x, p.y, p.z, rng()], i * 4);
      const c = new THREE.Color().setHSL(
        tri.kind === 2 ? 0.18 + rng() * 0.06 : 0.06 + rng() * 0.07,
        0.18 + rng() * 0.18,
        0.24 + rng() * 0.16,
      );
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
    this.origins.needsUpdate = true;
    this.position.copy(origin);
    this.reset = true;
  }
  update(
    renderer: THREE.WebGLRenderer,
    time: number,
    delta: number,
    force: number,
    pointer: THREE.Vector2,
  ) {
    this.compute.uniforms.uPrevious.value = this.targets[this.current].texture;
    this.compute.uniforms.uTime.value = time;
    this.compute.uniforms.uDelta.value = delta;
    this.compute.uniforms.uReset.value = this.reset ? 1 : 0;
    this.compute.uniforms.uForce.value = force;
    this.compute.uniforms.uPointer.value.copy(pointer);
    this.current = 1 - this.current;
    renderer.setRenderTarget(this.targets[this.current]);
    renderer.render(this.computeScene, this.computeCamera);
    renderer.setRenderTarget(null);
    this.material.uniforms.uPosition.value = this.targets[this.current].texture;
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
