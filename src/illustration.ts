import * as THREE from "three";
import { WarmBloom } from "./lighting";

// R = diffuse tonal value, G = engraved cross-hatching, B = linear camera depth, A = watercolor pigment id.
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
      if(uKind==2.){
        float sway=sin(wp.z*.55+wp.x*.28+uTime*.85)*.06+cos(wp.x*.45-uTime*.6)*.025;
        wp.x+=sway*max(p.y,0.);
        wp.z+=sway*.45*max(p.y,0.);
      }else if(uKind==5.){
        wp.y+=sin(wp.x*1.35+uTime*1.35)*.018+cos(wp.z*1.75-uTime*1.1)*.014;
      }
      vWorld=wp.xyz;vNormal=normalize(n);vec4 view=viewMatrix*wp;vDepth=-view.z/240.;gl_Position=projectionMatrix*view;}`,
    fragmentShader: `uniform float uKind;uniform float uTime;uniform float uDissolve;uniform vec2 uStory;uniform float uFocus;varying vec3 vWorld;varying vec3 vNormal;varying float vDepth;varying vec2 vUv;
      float line(float x,float w){return 1.-smoothstep(w,w+fwidth(x)*1.35,abs(fract(x-.5)-.5));}
      void main(){float dissolve=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);if(dissolve<uDissolve)discard;
      if(uKind==13.){float shadow=1.-smoothstep(.08,.5,length(vUv-.5));shadow*=1.-smoothstep(15.,52.,distance(vWorld.xz,uStory))*uFocus*.62;gl_FragColor=vec4(1.-shadow*.42,1.,1.,1.);return;}
      vec3 n=normalize(vNormal);
      float sun=dot(n,normalize(vec3(-.62,1.05,.44)))*.5+.5;
      float sky=n.y*.5+.5;
      float light=clamp(sun*.78+sky*.22,0.,1.);
      float shade=1.-light;
      float density=.97-shade*.36;float h=0.;float tint=1.;
      if(uKind==0.){
        h=(line(vWorld.x*.4,.01)+line(vWorld.z*.4,.01))*.038;
        density=.975;
      }else if(uKind==1.){
        float h1=line(vWorld.x*5.6+vWorld.z*2.8+vWorld.y*1.6,.036);
        float h2=line(vWorld.x*4.2-vWorld.z*4.8+vWorld.y*2.2,.028)*smoothstep(.45,.78,shade);
        h=(h1*.34+h2*.24)*(0.25+shade*.75);
        density=.63+light*.33;
      }else if(uKind==2.){
        float h1=line(vWorld.x*6.8+vWorld.y*4.2+vWorld.z*3.1,.058);
        float h2=line(vWorld.z*5.4-vWorld.y*3.8,.042)*smoothstep(.38,.75,shade);
        h=h1*.28+h2*.18;
        density=.54+light*.37;
        tint=.52;
      }else if(uKind==3.){
        h=line(vWorld.y*6.2,.038)*.18+line((vWorld.x+vWorld.z)*4.5,.024)*.07;
        density=.54+light*.33;
        tint=.32;
      }else if(uKind==4.){
        density=.994;h=0.;
      }else if(uKind==5.){
        float ripple=sin(vWorld.x*1.8+uTime*1.45)*.32+cos(vWorld.z*2.4-uTime*1.05)*.22;
        float glint=line(vWorld.z*3.4+ripple,.028)*.22+line(vWorld.x*1.2-ripple*.7,.018)*.1;
        density=.84+sin(vWorld.x*.8-uTime*.9)*.04;
        h=glint;
        tint=.72;
      }else if(uKind==6.){
        density=.34+light*.12;h=.16;
      }else if(uKind==7.){
        float courses=line(vWorld.y*6.8,.02)*.035;
        float shadowHatch=line(vWorld.x*5.2+vWorld.y*3.4+vWorld.z*5.2,.03)*smoothstep(.52,.86,shade)*.16;
        density=.74+light*.23;h=courses+shadowHatch;
      }else if(uKind==8.){
        h=line(vWorld.x*5.+vWorld.y*4.,.028)*smoothstep(.45,.82,shade)*.14;
        density=.56+light*.24;tint=.24;
      }else if(uKind==9.){
        h=line(vWorld.z*4.6+vWorld.y*3.2,.026)*smoothstep(.48,.85,shade)*.12;
        density=.58+light*.24;tint=.52;
      }else if(uKind==10.){
        density=.84+light*.14;tint=.8;
      }else if(uKind==11.){
        density=.63+light*.08;h=line(vWorld.x*2.4+vWorld.z*2.4,.016)*.024;
      }else if(uKind==12.){
        float sheen=sin(vWorld.x*.58+vWorld.y*.85-vWorld.z*.42);
        density=.50+light*.24+sheen*.065;
        h=line(vWorld.y*3.2,.02)*.03+line(vWorld.x*2.6+vWorld.y*2.6,.022)*max(0.,sheen)*.06;
        tint=.66;
      }else if(uKind==14.){
        density=.97;h=0.;tint=.035;
      }
      float focus=1.-smoothstep(15.,50.,distance(vWorld.xz,uStory))*uFocus*.64;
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
        uTime: { value: 0 },
        uTwilight: { value: 0 },
        uBlueprint: { value: 0 },
        uCelestial: { value: 0 },
        uPortal: { value: 0 },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uPaper: { value: new THREE.Color("#f3eed7") },
        uInk: { value: new THREE.Color("#3b4135") },
        uRed: { value: new THREE.Color("#a95742") },
        uReveal: { value: 0 },
        uWash: { value: 0 },
        uMap: { value: 0 },
        uTravel: { value: 0 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.52) },
        uReading: { value: 0 },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;
      uniform sampler2D tData;uniform sampler2D tHighlight;uniform sampler2D tBloom;
      uniform float uEffects;uniform float uTime;uniform float uTwilight;uniform float uBlueprint;
      uniform float uCelestial;uniform float uPortal;
      uniform vec2 uResolution;uniform vec3 uPaper;uniform vec3 uInk;uniform vec3 uRed;
      uniform float uReveal;uniform float uWash;uniform float uMap;uniform float uTravel;
      uniform vec2 uOrigin;uniform float uReading;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
      float cloud(vec2 p){return noise(p)*.58+noise(p*2.07+19.1)*.28+noise(p*4.13+7.2)*.14;}
      float signal(vec2 uv){vec3 s=texture2D(tData,uv).rgb;return s.r*.72-s.g*.18;}
      void main(){
        vec2 px=1./uResolution;
        float grain=hash(gl_FragCoord.xy);
        float tooth=cloud(vUv*vec2(68.,92.));
        vec2 wobble=vec2(noise(vUv*85.+3.1)-.5,noise(vUv*85.+17.4)-.5)*px*1.05;
        vec2 uv=vUv+wobble;
        vec3 data=texture2D(tData,uv).rgb;
        float tl=signal(uv+px*vec2(-1.,1.)),t=signal(uv+px*vec2(0.,1.)),tr=signal(uv+px);
        float l=signal(uv-px*vec2(1.,0.)),r=signal(uv+px*vec2(1.,0.));
        float bl=signal(uv-px),b=signal(uv-px*vec2(0.,1.)),br=signal(uv+px*vec2(1.,-1.));
        float edge=length(vec2(-tl-2.*l-bl+tr+2.*r+br,-bl-2.*b-br+tl+2.*t+tr));
        float d1=abs(data.b-texture2D(tData,uv+px*vec2(1.35,0.)).b);
        float d2=abs(data.b-texture2D(tData,uv+px*vec2(0.,1.35)).b);
        float depthEdge=max(d1,d2);
        float occupied=1.-step(.999,data.b);
        float nib=.88+tooth*.24;
        float ink=((1.-data.r)*.46+data.g*.56+edge*1.16*nib+smoothstep(.0045,.032,depthEdge)*.34)*occupied;
        float fog=1.-smoothstep(.17,.58,data.b);
        ink*=mix(fog,.93,uMap);
        float fade=smoothstep(0.,.11,vUv.x)*smoothstep(0.,.11,1.-vUv.x)*smoothstep(0.,.14,vUv.y);
        ink*=mix(.26,1.,fade);
        ink*=.93+grain*.12;

        float selected=texture2D(tHighlight,uv).r*.42;
        selected+=(texture2D(tHighlight,uv+px*vec2(9.,0.)).r+texture2D(tHighlight,uv-px*vec2(9.,0.)).r+texture2D(tHighlight,uv+px*vec2(0.,9.)).r+texture2D(tHighlight,uv-px*vec2(0.,9.)).r)*.15;

        float tint=texture2D(tData,uv).a;
        float rawEmission=(1.-smoothstep(.06,.13,tint))*occupied;
        // Keep 100% full original window warmth across foreground & mid-ground (data.b <= 0.44),
        // fading ONLY far-distance lights (data.b >= 0.53) where distant building walls dissolve into fog!
        float farLightFade=mix(1.-smoothstep(.44,.53,data.b),.90,uMap);
        float emission=rawEmission*farLightFade;
        tint=mix(tint,.55,rawEmission);

        // Watercolor pigment family: terracotta, sage, cerulean-water/glass, warm skin/ochre, charcoal ink
        vec3 pigmentColor = tint<.38 ? vec3(.61,.26,.16)
          : tint<.58 ? vec3(.25,.38,.27)
          : tint<.76 ? vec3(.23,.39,.44)
          : tint<.9  ? vec3(.64,.42,.24)
          : uInk;

        // Base substrates across Urban Parchment / Celestial Sky-Jade, Twilight Dusk, and Cyanotype Blueprint
        vec3 skyGrad=mix(vec3(.88,.918,.912),vec3(.765,.842,.842),smoothstep(.12,.96,vUv.y));
        vec3 celestialPaper=skyGrad*(.99+grain*.014)-vec3(.004)*tooth;
        vec3 baseDayPaper=mix(uPaper*(.988+grain*.018)-vec3(.006)*tooth,celestialPaper,uCelestial);
        vec3 duskPaper=mix(vec3(.115,.142,.188),vec3(.095,.135,.185),uCelestial)*(.96+grain*.05)-vec3(.008)*tooth;
        vec3 bluePaper=vec3(.102,.218,.318)*(.97+grain*.045)-vec3(.007)*tooth;

        // Subtle architectural drafting grid in Blueprint mode
        vec2 gridUv=gl_FragCoord.xy/max(uResolution.y,1.)*22.;
        float gridMinor=max(1.-smoothstep(.0,.045,abs(fract(gridUv.x)-.5)),1.-smoothstep(.0,.045,abs(fract(gridUv.y)-.5)));
        float gridMajor=max(1.-smoothstep(.0,.02,abs(fract(gridUv.x*.25)-.5)),1.-smoothstep(.0,.02,abs(fract(gridUv.y*.25)-.5)));
        bluePaper+=vec3(.05,.09,.12)*(gridMinor*.22+gridMajor*.45);

        vec3 paper=mix(baseDayPaper,duskPaper,uTwilight);
        paper=mix(paper,bluePaper,uBlueprint);

        vec3 baseInk=mix(pigmentColor,mix(pigmentColor,vec3(.14,.24,.25),.52),uCelestial);
        vec3 morningInk=mix(baseInk,uRed,selected*.38);

        // Luminous white-jade fill strictly on pure jade surfaces (uKind == 4, data.r > .985)
        if(uCelestial>.01 && uTwilight<.5 && uBlueprint<.5 && occupied>.5 && tint>.95 && data.r>.985){
          paper=mix(paper,vec3(.975,.98,.968),uCelestial*(1.-uTwilight)*(1.-uBlueprint)*.88);
        }
        vec3 duskInk=mix(mix(vec3(.78,.76,.68),pigmentColor*1.55,.38),vec3(.95,.65,.38),selected*.55);
        vec3 blueInk=mix(vec3(.91,.89,.81),vec3(.93,.74,.43),selected*.65+step(.001,1.-step(.38,tint))*.32);

        vec3 strokeColor=mix(morningInk,duskInk,uTwilight);
        strokeColor=mix(strokeColor,blueInk,uBlueprint);

        float absorption=.68+cloud(vUv*vec2(13.,17.))*.64;
        float baseWash=mix(.24,.56,uReading)*(1.-uBlueprint*.75)*(1.-uTwilight*.35);
        float tintAmount=(1.-tint)*baseWash*absorption*occupied*fog;

        vec3 color=mix(paper,strokeColor,clamp(ink+tintAmount,0.,.92));
        color=mix(color,uRed,selected*.03*(1.-uBlueprint));

        // Warm selective bloom + twilight lantern amplification + sunbeams
        float glow=texture2D(tBloom,vUv).r*farLightFade;
        float lanternBoost=mix(1.,1.68,uTwilight)*mix(1.,.85,uBlueprint);
        float activeGlow=max(uEffects,uTwilight*.88);
        vec3 emberCore=mix(vec3(1.,.71,.31),vec3(1.,.76,.42),uTwilight);
        vec3 emberHalo=mix(vec3(1.,.64,.22),vec3(1.,.58,.20),uTwilight);
        color=mix(color,emberCore,clamp(emission*activeGlow*lanternBoost*.82,0.,.96));
        color=mix(color,emberHalo,clamp(glow*1.85*lanternBoost,0.,.48)*activeGlow);
        color+=vec3(.075,.036,.008)*glow*activeGlow*lanternBoost;

        // Soft diagonal sun-shafts / moonlight veil
        float rayCoord=vUv.x*.82+vUv.y*.56;
        float sunbeam=smoothstep(.42,.92,sin(rayCoord*9.5-uTime*.12)*.5+.5)*smoothstep(1.1,.15,length(vUv-vec2(.18,.86)));
        vec3 rayTint=mix(vec3(.032,.024,.008),vec3(.022,.032,.052),uTwilight);
        color+=rayTint*sunbeam*activeGlow*(1.-uBlueprint*.7)*(1.-uMap*.6);

        float vignette=pow(length((vUv-.5)*vec2(1.,.78)),2.);
        color-=vignette*mix(.02,.055,max(uTwilight,uBlueprint));

        float fiber=cloud(vUv*vec2(6.,8.));
        float field=length((vUv-uOrigin)*vec2(1.,.85))*.72+fiber*.38+min(data.b,.5)*.16;
        float reveal=smoothstep(field-.15,field+.18,uReveal*1.12-.14);
        float edgeFade=1.-smoothstep(.44,.79,length((vUv-.5)*vec2(1.12,.98))+fiber*.07);
        float travelWash=clamp(uTravel*(.74+fiber*.26),0.,.92);
        color=mix(paper,color,reveal*mix(edgeFade,1.,uMap)*(1.-travelWash));
        // Billowing silk-cloud portal veil during cross-realm transition
        if(uPortal>.001){
          float mist=cloud(vUv*vec2(4.2,3.4)+vec2(uTime*.18,-uTime*.12));
          float curtain=smoothstep(1.-uPortal*1.32,1.12-uPortal*1.32,mist*.42+.58-length((vUv-.5)*vec2(.85,.75))*.45);
          vec3 veilTint=mix(mix(vec3(.95,.965,.955),vec3(.16,.21,.28),uTwilight),vec3(.13,.28,.40),uBlueprint);
          color=mix(color,veilTint,clamp(curtain,0.,1.));
        }
        color=mix(color,paper,uWash*.18);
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
    if (
      this.material.uniforms.uEffects.value > 0.001 ||
      this.material.uniforms.uTwilight.value > 0.01
    )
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
