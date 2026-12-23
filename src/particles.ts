import * as THREE from "three";
import { locations, seededRandom } from "./terrain";

// Sparse, airy atmospheric fireflies (never clumping on walls or obscuring architectural linework).
export class PigmentParticles {
  readonly size = 12; // 144 wide-spaced aerial motes across the whole city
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
        uForce: { value: 0.2 },
        uBrush: { value: new THREE.Vector3(999, 999, 999) },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;
        uniform sampler2D uPrevious;uniform sampler2D uOrigin;
        uniform float uTime;uniform float uDelta;uniform float uReset;
        uniform float uForce;uniform vec3 uBrush;
        void main(){
          vec4 origin=texture2D(uOrigin,vUv);
          vec4 p=texture2D(uPrevious,vUv);
          if(uReset>.5){gl_FragColor=vec4(origin.xyz,origin.w);return;}
          p.w-=uDelta*(.055+origin.w*.07);
          if(p.w<=0.){p=vec4(origin.xyz,1.);}
          vec3 flow=vec3(
            sin(p.y*.22+uTime*.28)+cos(p.z*.18-uTime*.21),
            .18+sin(p.z*.16+p.x*.18+uTime*.24)*.4,
            cos(p.y*.2-uTime*.19)-sin(p.x*.17+uTime*.16)
          );
          vec3 diff=p.xyz-uBrush;
          float swirl=exp(-dot(diff,diff)/90.);
          vec3 tangent=vec3(-diff.z,.25,diff.x);
          vec3 impulse=normalize(tangent+vec3(.001))*swirl*4.5;
          p.xyz+=(flow*uForce*2.1+impulse)*uDelta;
          p.xyz=mix(p.xyz,origin.xyz,uDelta*.03);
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
          vDepth=-mv.z/260.;
          gl_Position=projectionMatrix*mv;
          float pulse=.76+.32*sin(uTime*1.7+aSeed*18.8);
          gl_PointSize=clamp((102.*pulse)*uPixelRatio/max(-mv.z,1.),1.8,7.2);
        }`,
      fragmentShader: `varying vec3 vColor;varying float vLife;varying float vDepth;varying float vSeed;
        uniform float uOpacity;uniform float uTwilight;
        uniform sampler2D tDepth;uniform vec2 uResolution;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float d=length(p);
          if(d>.5)discard;
          float terrain=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;
          if(vDepth>terrain+.002)discard;
          float depthFade=1.-smoothstep(.18,.52,vDepth);
          float fadeIn=smoothstep(0.,.22,vLife)*smoothstep(1.,.72,vLife);
          float glow=pow(1.-smoothstep(.0,.5,d),1.65);
          float alpha=glow*.52*uOpacity*fadeIn*depthFade;
          vec3 dayPigment=mix(vec3(.68,.46,.28),vec3(.38,.52,.42),step(.52,vSeed));
          vec3 duskTint=mix(vec3(1.,.76,.38),vec3(.96,.62,.32),vSeed);
          vec3 finalColor=mix(mix(vColor,dayPigment,.45),duskTint,uTwilight*.92);
          gl_FragColor=vec4(finalColor,alpha);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
    this.setWorldSource();
  }

  /** Wide, airy rooftop-level fireflies across the whole city — never dense or clinging to walls. */
  setWorldSource() {
    const n = this.size * this.size,
      rng = seededRandom(5913),
      data = this.origins.image.data as Float32Array,
      colors = this.points.geometry.attributes.color;
    for (let i = 0; i < n; i++) {
      let x = (rng() - 0.5) * 124,
        z = (rng() - 0.5) * 112,
        y = 4.2 + rng() * 13.5;
      if (rng() < 0.25) {
        const loc = locations[i % locations.length];
        const angle = rng() * Math.PI * 2;
        const radius = 8 + rng() * 14;
        x = loc.x + Math.cos(angle) * radius;
        z = loc.z + Math.sin(angle) * radius;
        y = 4.8 + rng() * 9.5;
      }
      data.set([x, y, z, rng()], i * 4);
      const c = new THREE.Color().setHSL(
        0.07 + rng() * 0.06,
        0.42 + rng() * 0.2,
        0.42 + rng() * 0.2,
      );
      colors.setXYZ(i, c.r, c.g, c.b);
    }
    colors.needsUpdate = true;
    this.origins.needsUpdate = true;
    this.position.set(0, 0, 0);
    this.worldMode = true;
    this.reset = true;
  }

  setSource(_root: THREE.Object3D, _origin: THREE.Vector3) {
    // Keep aerial world distribution at all times so dioramas stay crisp and speck-free.
    if (!this.worldMode) this.setWorldSource();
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
    this.compute.uniforms.uBrush.value.copy(worldCursor);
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
