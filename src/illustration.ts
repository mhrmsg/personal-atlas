import * as THREE from "three";
import { WarmBloom } from "./lighting";

// R = diffuse information, G = engraved marks, B = linear camera depth.
export function createInkMaterial(kind: number, time: THREE.IUniform<number>) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uKind: { value: kind },
      uTime: time,
      uDissolve: { value: 0 },
      uStory: { value: new THREE.Vector2() },
      uFocus: { value: 0 },
    },
    transparent: kind === 13,
    depthWrite: kind !== 13,
    blending: kind === 13 ? THREE.CustomBlending : THREE.NormalBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.SrcColorFactor,
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime;uniform float uKind;varying vec3 vWorld;varying vec3 vNormal;varying float vDepth;varying vec2 vUv;
      void main(){vec3 p=position; vec3 n=normal;
      vUv=uv;
      #ifdef USE_INSTANCING
        vec4 wp=modelMatrix*instanceMatrix*vec4(p,1.);n=mat3(modelMatrix*instanceMatrix)*n;
      #else
        vec4 wp=modelMatrix*vec4(p,1.);n=mat3(modelMatrix)*n;
      #endif
      if(uKind==2.)wp.x+=sin(wp.z*.6+wp.x*.2+uTime*.65)*.055*max(p.y,0.);
      vWorld=wp.xyz;vNormal=normalize(n);vec4 view=viewMatrix*wp;vDepth=-view.z/240.;gl_Position=projectionMatrix*view;}`,
    fragmentShader: `uniform float uKind;uniform float uTime;uniform float uDissolve;uniform vec2 uStory;uniform float uFocus;varying vec3 vWorld;varying vec3 vNormal;varying float vDepth;varying vec2 vUv;
      float line(float x,float w){return 1.-smoothstep(w,w+fwidth(x)*1.3,abs(fract(x-.5)-.5));}
      void main(){float dissolve=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);if(dissolve<uDissolve)discard;
      if(uKind==13.){float shadow=1.-smoothstep(.08,.5,length(vUv-.5));shadow*=1.-smoothstep(13.,46.,distance(vWorld.xz,uStory))*uFocus*.68;gl_FragColor=vec4(1.-shadow*.4,1.,1.,1.);return;}
      vec3 n=normalize(vNormal);float light=dot(n,normalize(vec3(-.65,1.,.4)))*.5+.5;
      float density=.97-light*.35;float h=0.;float tint=1.;
      if(uKind==0.){
        h=(line(vWorld.x*.5,.012)+line(vWorld.z*.5,.012))*.045;
        density=.97;
      }else if(uKind==1.){h=line(vWorld.x*6.+vWorld.z*3.+vWorld.y*1.6,.035)*(.38-light*.22);density=.64+light*.31;}
      else if(uKind==2.){h=line(vWorld.x*7.+vWorld.y*4.+vWorld.z*3.,.06)*.32;density=.56+light*.35;}
      else if(uKind==3.){h=line(vWorld.y*5.,.035)*.16;density=.55+light*.32;}
      else if(uKind==4.){density=.995;h=0.;}
      else if(uKind==5.){density=.88;h=line(vWorld.z*4.+sin(vWorld.x*1.5+uTime*.5)*.35,.025)*.22;}
      else if(uKind==6.){density=.36;h=.15;}
      else if(uKind==7.){density=.76+light*.21;h=line(vWorld.y*7.+vWorld.x*3.,.022)*.035;}
      else if(uKind==8.){density=.57+light*.2;tint=.25;}
      else if(uKind==9.){density=.59+light*.22;tint=.55;}
      else if(uKind==10.){density=.84+light*.14;tint=.8;}
      else if(uKind==11.){density=.64;h=.018;}
      else if(uKind==12.){density=.48+light*.24+sin(vWorld.x*.45+vWorld.z*.3+vWorld.y*.65)*.045;h=line(vWorld.y*3.,.018)*.025;tint=.55;}
      else if(uKind==14.){density=.96;h=0.;tint=.035;}
      float focus=1.-smoothstep(13.,46.,distance(vWorld.xz,uStory))*uFocus*.68;
      density=mix(1.,density,focus);h*=focus;tint=mix(1.,tint,focus);
      if(uKind==14.)tint=.035;
      gl_FragColor=vec4(density,clamp(h,0.,1.),clamp(vDepth,0.,.999),tint);}`,
  });
}

export class InkComposer {
  data: THREE.WebGLRenderTarget;
  highlight: THREE.WebGLRenderTarget;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  material: THREE.ShaderMaterial;
  plane: THREE.Mesh;
  bloom: WarmBloom;
  constructor(samples = 0) {
    this.data = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      samples,
    });
    this.highlight = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.bloom = new WarmBloom(this.data.texture);
    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tData: { value: this.data.texture },
        tHighlight: { value: this.highlight.texture },
        tBloom: { value: this.bloom.result.texture },
        uEffects: { value: 1 },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uPaper: { value: new THREE.Color("#f3eed7") },
        uInk: { value: new THREE.Color("#404539") },
        uRed: { value: new THREE.Color("#a95742") },
        uReveal: { value: 0 },
        uWash: { value: 0 },
        uMap: { value: 0 },
        uTravel: { value: 0 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.52) },
        uReading: { value: 0 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tData;uniform sampler2D tHighlight;uniform sampler2D tBloom;uniform float uEffects;uniform vec2 uResolution;uniform vec3 uPaper;uniform vec3 uInk;uniform vec3 uRed;uniform float uReveal;uniform float uWash;uniform float uMap;uniform float uTravel;uniform vec2 uOrigin;uniform float uReading;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      float cloud(vec2 p){return noise(p)*.58+noise(p*2.07+19.1)*.28+noise(p*4.13+7.2)*.14;}
      float signal(vec2 uv){vec3 s=texture2D(tData,uv).rgb;return s.r*.7-s.g*.16;}
      void main(){
        vec2 px=1./uResolution;float grain=hash(gl_FragCoord.xy);vec2 uv=vUv+vec2(sin(vUv.y*330.),cos(vUv.x*270.))*px*.28;
        vec3 data=texture2D(tData,uv).rgb;
        float tl=signal(uv+px*vec2(-1.,1.)),t=signal(uv+px*vec2(0.,1.)),tr=signal(uv+px);
        float l=signal(uv-px*vec2(1.,0.)),r=signal(uv+px*vec2(1.,0.));
        float bl=signal(uv-px),b=signal(uv-px*vec2(0.,1.)),br=signal(uv+px*vec2(1.,-1.));
        float edge=length(vec2(-tl-2.*l-bl+tr+2.*r+br,-bl-2.*b-br+tl+2.*t+tr));
        float depthEdge=abs(data.b-texture2D(tData,uv+px*1.3).b);
        float occupied=1.-step(.999,data.b);
        float ink=((1.-data.r)*.48+data.g*.54+edge*1.1+smoothstep(.006,.04,depthEdge)*.25)*occupied;
        float fog=1.-smoothstep(.16,.55,data.b);ink*=mix(fog,.92,uMap);
        float fade=smoothstep(0.,.12,vUv.x)*smoothstep(0.,.12,1.-vUv.x)*smoothstep(0.,.16,vUv.y);
        ink*=mix(.25,1.,fade);ink*=.93+grain*.12;
        float selected=texture2D(tHighlight,uv).r*.4;
        selected+=(texture2D(tHighlight,uv+px*vec2(9.,0.)).r+texture2D(tHighlight,uv-px*vec2(9.,0.)).r+texture2D(tHighlight,uv+px*vec2(0.,9.)).r+texture2D(tHighlight,uv-px*vec2(0.,9.)).r)*.15;
        float tint=texture2D(tData,uv).a;
        float emission=(1.-smoothstep(.06,.13,tint))*occupied;
        tint=mix(tint,.55,emission);
        vec3 materialInk = tint<.4 ? vec3(.57,.22,.12) : tint<.68 ? vec3(.22,.33,.24) : tint<.9 ? vec3(.62,.38,.22) : uInk;
        vec3 pencil=mix(materialInk,uRed,selected*.35);vec3 paper=uPaper*(.988+grain*.018);
        paper-=vec3(.004)*cloud(vUv*vec2(54.,81.));
        float absorption=.7+cloud(vUv*vec2(14.,18.))*.6;
        float tintAmount=(1.-tint)*mix(.14,.52*absorption,uReading)*occupied;
        vec3 color=mix(paper,pencil,clamp(ink + tintAmount,0.,.9));color=mix(color,uRed,selected*.025);
        float glow=texture2D(tBloom,vUv).r;
        color=mix(color,vec3(1.,.69,.28),emission*uEffects*.78);
        color=mix(color,vec3(1.,.65,.24),clamp(glow*1.7,0.,.34)*uEffects);
        color+=vec3(.06,.025,.005)*glow*uEffects;
        float vignette=pow(length((vUv-.5)*vec2(1.,.75)),2.);color-=vignette*.018;
        float fiber=cloud(vUv*vec2(6.,8.));
        float field=length((vUv-uOrigin)*vec2(1.,.85))*.72+fiber*.38+min(data.b,.5)*.16;
        float reveal=smoothstep(field-.15,field+.18,uReveal*1.12-.14);
        float edgeFade=1.-smoothstep(.42,.76,length((vUv-.5)*vec2(1.14,1.0))+fiber*.07);
        float travelWash=clamp(uTravel*(.76+fiber*.27),0.,.94);
        color=mix(paper,color,reveal*mix(edgeFade,1.,uMap)*(1.-travelWash));
        color=mix(color,paper,uWash*.2);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
    });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.scene.add(this.plane);
  }
  resize(w: number, h: number, dpr: number) {
    const x = Math.floor(w * dpr),
      y = Math.floor(h * dpr);
    this.data.setSize(x, y);
    this.highlight.setSize(Math.ceil(x / 4), Math.ceil(y / 4));
    this.bloom.resize(x, y);
    this.material.uniforms.uResolution.value.set(x, y);
  }
  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    highlightScene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    renderer.setRenderTarget(this.data);
    renderer.setClearColor(new THREE.Color(1, 0, 1));
    renderer.clear();
    renderer.render(scene, camera);
    if (this.material.uniforms.uEffects.value > 0.001)
      this.bloom.render(renderer);
    renderer.setRenderTarget(this.highlight);
    renderer.setClearColor(0x000000);
    renderer.clear();
    renderer.render(highlightScene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.data.dispose();
    this.highlight.dispose();
    this.material.dispose();
    this.bloom.dispose();
    this.plane.geometry.dispose();
  }
}
