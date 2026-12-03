import * as THREE from "three";

export interface LightPool {
  position: [number, number, number];
  size: [number, number];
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
        emission*=1.-smoothstep(.18,.58,d.b);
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
    this.blur.uniforms.uStep.value.set(2.4 / this.source.width, 0);
    renderer.setRenderTarget(this.horizontal);
    renderer.render(this.scene, this.camera);
    this.blur.uniforms.tInput.value = this.horizontal.texture;
    this.blur.uniforms.uStep.value.set(0, 2.4 / this.source.height);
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

/** Soft pools of lamplight preserve the ink and test against the scene's depth. */
export class Lamplight {
  scene = new THREE.Scene();
  material: THREE.ShaderMaterial;
  geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  constructor(depth: THREE.Texture, pools: LightPool[]) {
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: depth },
        uResolution: { value: new THREE.Vector2() },
        uOpacity: { value: 1 },
      },
      vertexShader: `varying vec2 vUv;varying float vDepth;
        void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vDepth=-p.z/240.;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 vUv;varying float vDepth;uniform sampler2D tDepth;uniform vec2 uResolution;uniform float uOpacity;
        void main(){float depth=texture2D(tDepth,gl_FragCoord.xy/uResolution).b;
        if(vDepth>depth+.0007)discard;
        float pool=1.-smoothstep(.03,.5,length(vUv-.5));
        gl_FragColor=vec4(1.,.57,.12,pool*.32*uOpacity);
        #include <colorspace_fragment>
        }`,
    });
    pools.forEach((pool) => {
      const mesh = new THREE.Mesh(this.geometry, this.material);
      mesh.position.set(...pool.position);
      mesh.scale.set(pool.size[0], 1, pool.size[1]);
      this.scene.add(mesh);
    });
  }
  resize(width: number, height: number, dpr: number) {
    this.material.uniforms.uResolution.value.set(
      Math.floor(width * dpr),
      Math.floor(height * dpr),
    );
  }
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}
