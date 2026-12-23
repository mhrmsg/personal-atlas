import * as THREE from "three";

export interface LightPool {
  position: [number, number, number];
  size: [number, number];
  coneHeight?: number;
  color?: [number, number, number];
}

/** Only emissive surfaces enter this low-resolution separable bloom pass. */
export class WarmBloom {
  source = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  horizontal = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  result = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  extract: THREE.ShaderMaterial;
  blur: THREE.ShaderMaterial;
  quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(data: THREE.Texture) {
    const vertexShader = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
    this.extract = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { tData: { value: data } },
      vertexShader,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tData;
        void main(){vec4 d=texture2D(tData,vUv);
        float emission=(1.-smoothstep(.06,.13,d.a))*(1.-step(.999,d.b));
        emission*=pow(1.-smoothstep(.16,.44,d.b),1.6);
        gl_FragColor=vec4(vec3(emission),1.);}`,
    });
    this.blur = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: this.source.texture },
        uStep: { value: new THREE.Vector2() },
      },
      vertexShader,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tInput;uniform vec2 uStep;
        void main(){vec3 c=texture2D(tInput,vUv).rgb*.227027;
        c+=(texture2D(tInput,vUv+uStep*1.384615).rgb+texture2D(tInput,vUv-uStep*1.384615).rgb)*.316216;
        c+=(texture2D(tInput,vUv+uStep*3.230769).rgb+texture2D(tInput,vUv-uStep*3.230769).rgb)*.070270;
        gl_FragColor=vec4(c,1.);}`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.extract);
    this.scene.add(this.quad);
  }
  resize(width: number, height: number) {
    [this.source, this.horizontal, this.result].forEach((target) =>
      target.setSize(
        Math.max(1, Math.ceil(width / 3)),
        Math.max(1, Math.ceil(height / 3)),
      ),
    );
  }
  render(renderer: THREE.WebGLRenderer) {
    this.quad.material = this.extract;
    renderer.setRenderTarget(this.source);
    renderer.render(this.scene, this.camera);
    this.quad.material = this.blur;
    this.blur.uniforms.tInput.value = this.source.texture;
    this.blur.uniforms.uStep.value.set(2.5 / this.source.width, 0);
    renderer.setRenderTarget(this.horizontal);
    renderer.render(this.scene, this.camera);
    this.blur.uniforms.tInput.value = this.horizontal.texture;
    this.blur.uniforms.uStep.value.set(0, 2.5 / this.source.height);
    renderer.setRenderTarget(this.result);
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    [this.source, this.horizontal, this.result].forEach((target) =>
      target.dispose(),
    );
    this.extract.dispose();
    this.blur.dispose();
    this.quad.geometry.dispose();
  }
}

/** Soft pools of lamplight and subtle volumetric cones preserve ink & depth occlusion. */
export class Lamplight {
  scene = new THREE.Scene();
  material: THREE.ShaderMaterial;
  coneMaterial: THREE.ShaderMaterial;
  geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  coneGeometry = new THREE.CylinderGeometry(0.18, 0.55, 1, 20, 1, true);
  constructor(depth: THREE.Texture, pools: LightPool[]) {
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        tDepth: { value: depth },
        uResolution: { value: new THREE.Vector2() },
        uOpacity: { value: 1 },
      },
      vertexShader: `attribute vec3 aTint;varying vec2 vUv;varying float vDepth;varying vec3 vTint;
        void main(){vUv=uv;vTint=aTint;vec4 p=modelViewMatrix*vec4(position,1.);vDepth=-p.z/260.;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 vUv;varying float vDepth;varying vec3 vTint;uniform sampler2D tDepth;uniform vec2 uResolution;uniform float uOpacity;
        void main(){float depth=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;
        if(vDepth>depth+.0009)discard;
        float lampFog=1.-smoothstep(.18,.46,vDepth);
        float pool=pow(1.-smoothstep(.02,.5,length(vUv-.5)),1.45)*lampFog;
        gl_FragColor=vec4(vTint,pool*.28*uOpacity);
        #include <colorspace_fragment>
        }`,
    });

    this.coneMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        tDepth: { value: depth },
        uResolution: { value: new THREE.Vector2() },
        uOpacity: { value: 1 },
      },
      vertexShader: `varying vec2 vUv;varying float vDepth;varying vec3 vViewNormal;
        void main(){vUv=uv;vViewNormal=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vDepth=-p.z/260.;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 vUv;varying float vDepth;varying vec3 vViewNormal;uniform sampler2D tDepth;uniform vec2 uResolution;uniform float uOpacity;
        void main(){float depth=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;
        if(vDepth>depth+.0012)discard;
        float lampFog=1.-smoothstep(.18,.46,vDepth);
        float edgeSoft=pow(abs(vViewNormal.z),.85);
        float vertical=smoothstep(0.,.25,vUv.y)*(1.-smoothstep(.45,1.,vUv.y));
        gl_FragColor=vec4(1.,.68,.28,edgeSoft*vertical*.13*uOpacity*lampFog);
        #include <colorspace_fragment>
        }`,
    });

    pools.forEach((pool) => {
      const geo = this.geometry.clone();
      const rgb = pool.color ?? [1, 0.62, 0.18];
      const count = geo.attributes.position.count;
      const tints = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) tints.set(rgb, i * 3);
      geo.setAttribute("aTint", new THREE.BufferAttribute(tints, 3));
      const mesh = new THREE.Mesh(geo, this.material);
      mesh.position.set(...pool.position);
      mesh.scale.set(pool.size[0], 1, pool.size[1]);
      this.scene.add(mesh);

      if (pool.coneHeight && pool.coneHeight > 0.2) {
        const cone = new THREE.Mesh(this.coneGeometry, this.coneMaterial);
        cone.position.set(
          pool.position[0],
          pool.position[1] + pool.coneHeight * 0.5,
          pool.position[2],
        );
        cone.scale.set(
          pool.size[0] * 0.65,
          pool.coneHeight,
          pool.size[1] * 0.65,
        );
        this.scene.add(cone);
      }
    });
  }
  resize(width: number, height: number, dpr: number) {
    const w = Math.floor(width * dpr),
      h = Math.floor(height * dpr);
    this.material.uniforms.uResolution.value.set(w, h);
    this.coneMaterial.uniforms.uResolution.value.set(w, h);
  }
  setOpacity(value: number) {
    this.material.uniforms.uOpacity.value = value;
    this.coneMaterial.uniforms.uOpacity.value = value;
  }
  dispose() {
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry !== this.coneGeometry)
        o.geometry.dispose();
    });
    this.geometry.dispose();
    this.coneGeometry.dispose();
    this.material.dispose();
    this.coneMaterial.dispose();
  }
}
