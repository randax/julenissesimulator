import { TERRAIN_CHANNELS_GLSL } from "./terrain.ts";
const INSTANCE = `
 attribute vec4 aInstance;
 attribute float aAngle;
 uniform bool uInstanced;uniform vec2 uBreeze;
 vec3 rotateTree(vec3 p){float c=cos(aAngle),s=sin(aAngle);return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
 vec3 instancePosition(vec3 p){vec3 q=rotateTree(p*aInstance.w)+aInstance.xyz;
   float bend=p.y*.04;
   q.x+=bend*bend*uBreeze.y*sin(uBreeze.x*1.35+aInstance.x*.035+aInstance.z*.02618);
   return q;}
`;
const NOISE = `
 float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 float fbm(vec2 p){return noise(p)*.57+noise(p*2.03+13.7)*.28+noise(p*4.11-8.4)*.15;}
`;
// Integrate a finite cloud layer along each camera ray in world space.
const CLOUDS = `
 vec2 cloudLayer(vec3 eye,vec3 ray,float limit,float cover,float clock,float quality){
  if(quality<1.5||cover<.16)return vec2(0.0);
  float vy=abs(ray.y)<.001?.001:ray.y;
  float a=(110.0-eye.y)/vy,b=(193.0-eye.y)/vy;
  float start=max(0.0,min(a,b)),end=min(min(1800.0,limit),max(a,b));
  if(end<=start)return vec2(0.0);
  float steps=quality>2.5?9.0:5.0;
  float stepSize=(end-start)/steps;
  float transmission=1.0,energy=0.0;
  for(int i=0;i<9;i++){
   if(float(i)>=steps||transmission<.025)break;
   vec3 pos=eye+ray*(start+(float(i)+.5)*stepSize);
   float altitude=(pos.y-110.0)/83.0;
   vec2 flow=pos.xz*.005+vec2(clock*-.014,clock*.002);
   float field=noise(flow+altitude*.7)*.62+noise(flow*2.47-altitude*.94)*.28+noise(flow*6.71+altitude*2.5)*.10;
   float density=smoothstep(.57-.34*cover,.78-.29*cover,field)*smoothstep(.0,.19,altitude)*(1.0-smoothstep(.73,1.0,altitude));
   float opacity=1.0-exp(-density*min(stepSize,155.0)*.018*cover);
   energy+=transmission*opacity*(.58+.48*altitude+.18*(1.0-density));
   transmission*=1.0-opacity;
  }
  return vec2(1.0-transmission,energy);
 }
`;
export const VERTEX = `
 attribute vec3 aPosition;attribute vec3 aNormal;attribute vec3 aColour;attribute float aEmission;
 uniform mat4 uModel;uniform mat4 uViewProjection;uniform mat4 uView;uniform mat4 uLight;uniform bool uLocalMaterial;
 varying vec4 vShadow;varying vec3 vColour;varying vec3 vNormal;varying vec3 vWorld;varying vec3 vSurface;varying float vDepth;varying float vEmission;
 ${INSTANCE}
 void main(){
  vec3 p=uInstanced?instancePosition(aPosition):aPosition;
  vec4 world=uModel*vec4(p,1.0);gl_Position=uViewProjection*world;
  vNormal=mat3(uModel)*(uInstanced?rotateTree(aNormal):aNormal);
  vWorld=world.xyz;vSurface=uLocalMaterial?aPosition:world.xyz;vShadow=uLight*world;vColour=aColour;
  if(uInstanced)vColour*=.93+fract(aAngle*3.71)*.12;
  vDepth=length((uView*world).xyz);vEmission=aEmission;
 }
`;
export const FRAGMENT = `
 precision highp float;
 varying vec3 vColour;varying vec3 vNormal;varying vec3 vWorld;varying vec3 vSurface;varying float vDepth;varying float vEmission;varying vec4 vShadow;
 uniform vec3 uLantern;uniform vec3 uCamera;uniform sampler2D uShadowMap;uniform vec4 uWarmLights[6];uniform vec4 uEnvironment;uniform vec4 uWeather;uniform vec3 uLightDirection;uniform float uRenderOrigin;uniform float uShadowTexel;uniform float uQuality;
 ${NOISE}
 ${TERRAIN_CHANNELS_GLSL}
 ${CLOUDS}
 uniform vec2 uClimate;
 uniform vec3 uSleigh;
 uniform float uHdr;
 // Cook-Torrance GGX distribution with Schlick Fresnel and Smith masking.
 vec3 specularGGX(vec3 n,vec3 v,vec3 l,vec3 f0,float rough){
  vec3 h=normalize(l+v);
  float nl=max(dot(n,l),.0),nv=max(dot(n,v),.001);
  float nh=max(dot(n,h),.0),vh=clamp(dot(v,h),.0,1.0);
  float a=rough*rough,a2=a*a;
  float d=nh*nh*(a2-1.0)+1.0;
  float distribution=a2/(3.141593*d*d+.00001);
  float k=(rough+1.0)*(rough+1.0)*.125;
  float geometry=(nl/(nl*(1.0-k)+k))*(nv/(nv*(1.0-k)+k));
  vec3 fresnel=f0+(vec3(1.0)-f0)*pow(1.0-vh,5.0);
  return fresnel*distribution*geometry/(4.0*nv+.001);
 }
 float unpackDepth(vec4 value){return dot(value,vec4(1.0/16777216.0,1.0/65536.0,1.0/256.0,1.0))*(255.0/256.0);}
 float visibility(vec3 normal){
  vec3 p=vShadow.xyz/vShadow.w*.5+.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0)return 1.0;
  float result=0.0;float bias=.0011+(.0008*(1.0-abs(normal.y)));
  if(uQuality<.5)return step(p.z-bias,unpackDepth(texture2D(uShadowMap,p.xy)));
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
   vec2 uv=p.xy+(vec2(float(x),float(y)))*1.28*uShadowTexel;
   result+=step(p.z-bias,unpackDepth(texture2D(uShadowMap,uv)));
  }return result/9.0;
 }
 void main(){
  vec3 normal=normalize(vNormal);if(!gl_FrontFacing)normal=-normal;
  float snow=smoothstep(.64,.83,min(vColour.r,vColour.g))*smoothstep(.62,.82,vColour.b);
  float close=1.0-smoothstep(90.0,350.0,vDepth);
  float grain=noise(vSurface.xz*8.0+vSurface.y*.53);
  vec3 detail=vec3(noise(vSurface.xy*4.7)-.5,0.0,noise(vSurface.zy*4.7)-.5);
  normal=normalize(normal+detail*snow*.065*close);
  vec3 lightDirection=normalize(uLightDirection);
  float sunlight=max(dot(normal,lightDirection),0.0)*visibility(normal);
  float skylight=max(normal.y,0.0);
  vec3 ambient=mix(vec3(.10,.15,.25),vec3(.31,.405,.54),uEnvironment.x);
  vec3 direct=mix(vec3(.13,.19,.32),vec3(.55,.48,.40),uEnvironment.x)*(1.0-uEnvironment.w*.48);
  vec3 skyLight=mix(vec3(.05,.079,.14),vec3(.17,.205,.25),uEnvironment.x);
  float cavity=.86+.14*smoothstep(-.35,.68,normal.y);
  vec3 lighting=cavity*(ambient+skylight*skyLight)+sunlight*direct;
  lighting+=vec3(.018,.047,.038)*uEnvironment.z*skylight;
  vec3 lamp=uLantern-vWorld;
  float warmth=max(dot(normal,normalize(lamp)),0.0)*min(.7,16.0/max(dot(lamp,lamp),1.0));
  lighting+=vec3(1.0,.62,.26)*warmth;
  float localWarmth=0.0;
  for(int i=0;i<6;i++){
    vec3 delta=uWarmLights[i].xyz-vWorld;
    float distanceSquared=dot(delta,delta);
    localWarmth+=max(dot(normal,normalize(delta)),0.0)*uWarmLights[i].w*8.0/(distanceSquared+12.0)*exp(-sqrt(distanceSquared)*.028);
  }
  lighting+=vec3(1.0,.46,.10)*min(localWarmth,.68);
  vec3 albedo=vColour;
  // These coordinates share the terrain's winding stream and village path.
  float globalZ=vWorld.z-uRenderOrigin;
  float riverCenter=streamCenterAt(globalZ);
  float roadCenter=pathCenterAt(globalZ);
  float ground=snow*(1.0-smoothstep(4.5,7.0,vWorld.y-valleyFloorAt(globalZ)))*smoothstep(.65,.9,normal.y);
  float iceWidth=iceWidthAt(globalZ);
  float river=(1.0-smoothstep(iceWidth-.35,iceWidth+.35,abs(vWorld.x-riverCenter)))*ground;
  float road=(1.0-smoothstep(5.5,7.0,abs(vWorld.x-roadCenter)))*ground;
  albedo=mix(albedo,vec3(.78,.83,.92),road*.50);
  float track=1.0-smoothstep(.045,.14,abs(abs(vWorld.x-roadCenter)-2.0));
  albedo*=1.0-track*road*.11;
  albedo=mix(albedo,vec3(.47,.60,.74),river*.82);
  float rock=step(.28,vColour.b)*(1.0-smoothstep(.60,.79,vColour.r))*(1.0-snow);
  albedo*=1.0+rock*(fbm(vSurface.xz*.18+vSurface.y*.35)-.5)*.22;
  albedo*=1.0+snow*(grain-.5)*.065*close;
  float wood=step(.04,vColour.r-vColour.b)*(1.0-snow)*(1.0-smoothstep(.65,.79,vColour.r));
  float along=abs(normal.z)>abs(normal.x)?vSurface.x:vSurface.z;
  float fibres=sin(along*7.0+noise(vec2(along*.23,vSurface.y*4.0))*9.0);
  albedo*=1.0+wood*fibres*.065;
  float emit=max(0.0,vEmission);
  float brass=1.0-step(.25,abs(vEmission+1.0));
  float glass=1.0-step(.25,abs(vEmission+2.0));
  float cascade=1.0-step(.25,abs(vEmission+3.0));
  float metal=max(brass,step(.66,vColour.r)*(1.0-smoothstep(.50,.60,vColour.b))*step(.40,vColour.g)*(1.0-step(.5,emit)));
  float crust=uClimate.y*smoothstep(.53,.93,normal.y)*smoothstep(.10,.81,grain)*.64*(1.0-max(snow,step(.5,emit)));
  albedo=mix(albedo,vec3(.86,.92,.99),crust);
  vec3 viewDirection=normalize(uCamera-vWorld);
  float rough=mix(mix(.73,.94,snow),.28,metal);
  rough=mix(rough,.16,max(glass,river));
  vec3 f0=mix(vec3(.038),albedo*.82,metal);
  vec3 lit=albedo*lighting*(1.0-metal*.28);
  if(uQuality>.5 && (vDepth<380.0 || river>.01)){
   vec3 highlights=specularGGX(normal,viewDirection,lightDirection,f0,rough)*direct;
   highlights+=specularGGX(normal,viewDirection,normalize(lamp),f0,rough)*warmth*vec3(1.0,.6,.22);
   lit+=min(vec3(3.0),highlights)*(.54+.46*sunlight);
  }
  vec3 envRay=reflect(-viewDirection,normal);
  vec3 skyReflection=mix(vec3(.07,.13,.25),vec3(.59,.74,.95),uEnvironment.x);
  vec3 reflectedSky=mix(vec3(.07,.11,.18),skyReflection,smoothstep(-.42,.57,envRay.y));
  lit+=reflectedSky*(metal*albedo*.42+glass*vec3(.44,.58,.74));
  // The pilots wear smoked amber lenses and the cockpit reflects warm lamplight.
  if(glass>.5 && distance(vWorld,uSleigh)<7.0){
    float gleam=smoothstep(.2,.5,envRay.y);
    lit=albedo*vec3(.83,.59,.38)*(.5+.48*uEnvironment.x)+reflectedSky*(.09+.24*gleam);
  }
  if(abs(vEmission+7.0)<.25){
    lit=albedo*(lighting+.07)+reflectedSky*.045+vec3(.24)*pow(max(dot(envRay,lightDirection),0.0),42.0);
  }
  if(abs(vEmission+6.0)<.25){
    lit=albedo*(vec3(.41,.285,.23)+lighting*.68)+vec3(.03,.009,.004);
  }
  vec3 offset=vWorld-uSleigh;
  float contact=exp(-dot(offset.xz,offset.xz)*.052)*exp(-abs(offset.y)*.22);
  lit*=1.0-ground*contact*.42;
  if(cascade>.5){
   vec2 ribbon=vec2((vWorld.x+globalZ)*.55,(vWorld.y+uClimate.x*11.0)*.12);
   float spray=fbm(ribbon)*.75+.25*noise(ribbon*vec2(6.4,1.3));
   float froth=smoothstep(.45,.70,spray)+.25*pow(max(0.0,1.0-abs(dot(viewDirection,normal))),3.0);
   lit=mix(albedo,vec3(.92,.97,1.0),clamp(froth,0.0,1.0))*(ambient+direct*.64+skyLight);
  }
  if(emit>.0){
    vec3 lampColour=albedo*vec3(1.10,.94,.86)*(1.0+max(emit-1.0,.0)*(.34+uHdr*.85));
    lit=mix(lit,lampColour,min(emit,1.0));
  }
  float sparkle=pow(max(dot(normal,normalize(lightDirection+viewDirection)),0.0),72.0);
  lit+=vec3(.12,.14,.18)*sparkle*snow*close;
  // Fine crystals and elongated splits in the ice catch the low winter sun.
  if(river>.001){
    vec2 iceUv=vec2(vWorld.x,globalZ);
    float crack=1.0-smoothstep(.0,.023,abs(noise(iceUv*vec2(.22,.07)+fbm(iceUv*.42)*.19)-.51));
    vec3 reflected=reflect(-viewDirection,normalize(normal+detail*.045));
    float fresnel=.15+.7*pow(1.0-clamp(dot(normal,viewDirection),0.0,1.0),3.0);
    float treeLine=.16+.075*sin(reflected.x*13.0)+.065*noise(reflected.xz*17.0+iceUv*.011);
    float ridge=smoothstep(treeLine-.02,treeLine+.035,reflected.y);
    vec3 reflection=mix(vec3(.11,.18,.25)*(.36+.64*uEnvironment.x),skyReflection,ridge);
    reflection+=vec3(1.0,.53,.19)*min(localWarmth,.8)*.7;
    reflection+=vec3(.13,.62,.46)*uEnvironment.z*(.4+.6*sin(reflected.x*17.0+reflected.z*4.0));
    reflection+=vec3(1.0,.76,.54)*pow(max(dot(reflected,lightDirection),0.0),52.0);
    lit=mix(lit,reflection,river*fresnel)+crack*river*vec3(.17,.22,.26)*close;
  }
  float glitter=pow(max(grain,0.0),22.0)*smoothstep(.2,.85,sunlight);
  lit+=vec3(.87,.93,1.0)*glitter*snow*close;
  // Warm grazing light outlines the silhouettes of dark wool, fur and timber.
  float rim=pow(1.0-clamp(dot(normal,viewDirection),0.0,1.0),3.0);
  lit+=rim*(1.0-snow)*vec3(.20,.16,.12)*(.3+sunlight)*close;
  float distanceFog=1.0-exp(-vDepth*uWeather.w*.001);
  float valleyMist=exp(-max(vWorld.y,0.0)*.022)*(1.0-exp(-vDepth*.003))* (.09+fbm(vWorld.xz*.003)*.17);
  float hangingMist=exp(-pow(abs(vWorld.y-55.0)/55.0,2.0))*(1.0-exp(-vDepth*.002))*.16;
  float fog=clamp(distanceFog+valleyMist+hangingMist,0.0,.96);
  vec3 fogColour=mix(vec3(.59,.68,.81),vec3(.65,.71,.82),smoothstep(60.0,300.0,vWorld.y));
  fogColour=mix(vec3(.09,.14,.25),fogColour,uEnvironment.x);
  float shaft=pow(max(dot(-viewDirection,lightDirection),0.0),10.0)*uEnvironment.x;
  fogColour+=vec3(.35,.18,.055)*shaft;
  float cloudBank=exp(-pow(abs(vWorld.y-148.0)*.036,2.0))*uEnvironment.w;
  float wisps=smoothstep(.26,.77,fbm(vec2(vWorld.x,globalZ)*.006));
  fog+=cloudBank*wisps*(1.0-fog)*(1.0-exp(-vDepth*.009))*.86;
  vec2 drift=vec2(vWorld.x,globalZ)-vec2(uClimate.x*uWeather.y*.65,uClimate.x*uWeather.z);
  float powder=smoothstep(.49,.80,noise(drift*vec2(.065,.27)))*uWeather.x*ground;
  lit=mix(lit,skyReflection,powder*.38);
  vec3 result=mix(lit,fogColour,fog);
  if(vDepth>38.0 && uQuality>1.5 && uEnvironment.w>.16){
    vec2 layer=cloudLayer(vec3(uCamera.xy,uCamera.z-uRenderOrigin),-viewDirection,vDepth,uEnvironment.w,uClimate.x,uQuality);
    result=result*(1.0-layer.x)+fogColour*layer.y;
  }
  gl_FragColor=vec4(pow(max(result,vec3(0.0)),vec3(.94)),1.0);
 }
`;
export const DEPTH_VERTEX = `attribute vec3 aPosition;uniform mat4 uModel;uniform mat4 uLight;${INSTANCE}void main(){vec3 p=uInstanced?instancePosition(aPosition):aPosition;gl_Position=uLight*uModel*vec4(p,1.0);}`;
export const DEPTH_FRAGMENT = `precision highp float;void main(){vec4 encoded=fract(gl_FragCoord.z*vec4(16777216.0,65536.0,256.0,1.0));encoded-=encoded.xxyz*vec4(0.0,1.0/256.0,1.0/256.0,1.0/256.0);gl_FragColor=encoded*(256.0/255.0);}`;
export const SKY_VERTEX = `attribute vec2 aPosition;varying vec2 vUv;void main(){vUv=aPosition*.5+.5;gl_Position=vec4(aPosition,1.0,1.0);}`;
export const SKY_FRAGMENT = `
 precision highp float;varying vec2 vUv;uniform float uHorizon;uniform float uAspect;uniform vec3 uEye;uniform float uFovScale;uniform float uQuality;uniform float uAzimuth;uniform float uTime;uniform vec2 uSolar;uniform vec4 uEnvironment;uniform vec4 uWeather;
 ${NOISE}
 ${CLOUDS}
 void main(){
  float height=clamp((vUv.y-uHorizon)/max(1.0-uHorizon,.1),0.0,1.0);
  float day=uEnvironment.x,night=uEnvironment.y,cloudCover=uEnvironment.w;
  vec3 daySky=mix(vec3(.70,.81,.94),vec3(.27,.49,.79),smoothstep(0.0,1.0,height));
  vec3 nightSky=mix(vec3(.035,.065,.14),vec3(.006,.014,.045),height);
  vec3 sky=mix(nightSky,daySky,day);
  float twilight=exp(-abs(uSolar.x)*6.0);
  float sunset=exp(-pow(abs(vUv.y-uHorizon-.025)*9.5,2.0))*exp(-pow(abs(vUv.x-.35)*1.35,2.0))*twilight;
  sky+=vec3(.39,.16,.09)*sunset;
  vec2 sunUv=vec2(.29-.42*sin(uAzimuth),uHorizon+.08+.27*max(uSolar.x,0.0));
  vec2 towardSun=(vUv-sunUv)*vec2(uAspect,1.0);
  float solarDistance=length(towardSun);
  float sunVisible=day*(1.0-cloudCover*.8)*smoothstep(-.3,.2,cos(uAzimuth));
  vec3 sunTint=mix(vec3(1.0,.49,.26),vec3(1.0,.86,.66),day);
  sky+=sunTint*sunVisible*(.32*exp(-solarDistance*6.0)+.90*(1.0-smoothstep(.014,.017,solarDistance)));
  float beamAngle=atan(towardSun.y,towardSun.x);
  float beam=noise(vec2(cos(beamAngle)*22.0,sin(beamAngle)*22.0+uTime*.03));
  sky+=sunTint*beam*beam*exp(-solarDistance*3.5)*sunVisible*.15;
  vec2 celestial=vec2(.73,uHorizon+.10+max(-uSolar.x,0.0)*.17);
  vec2 moonDelta=(vUv-celestial)*vec2(uAspect,1.0);
  float moonDistance=length(moonDelta);
  float moon=(1.0-smoothstep(.013,.017,moonDistance))*night;
  sky+=vec3(.62,.72,.92)*moon;
  sky+=vec3(.08,.12,.22)*exp(-moonDistance*18.0)*night;
  if(vUv.y>uHorizon-.08){
    vec2 p=vec2(vUv.x*7.0+uTime*.003,vUv.y*21.0+uTime*.0006);
    p.x+=sin(uAzimuth)*2.4;
    float cloud=fbm(p+vec2(fbm(p*.35)*2.0,0.0));
    float wisp=fbm(p*vec2(.51,2.3)+uTime*.003);
    cloud=cloud*.74+wisp*.26;
    cloudCover=max(cloudCover,.28);
    float opacity=smoothstep(.25,.72,cloud)*smoothstep(uHorizon-.08,uHorizon+.15,vUv.y)*cloudCover*.95;
    vec3 cloudColour=mix(vec3(.05,.08,.14),mix(vec3(.50,.59,.71),vec3(.89,.85,.84),smoothstep(.35,.75,cloud)),day);
    cloudColour+=sunTint*sunVisible*exp(-solarDistance*4.0)*smoothstep(.40,.65,cloud)*.35;
    sky=mix(sky,cloudColour,opacity);
    vec2 starGrid=vUv*vec2(430.0*uAspect,430.0),cell=floor(starGrid),local=fract(starGrid)-.5;
    float starSeed=hash(cell);
    float stars=step(.9974,starSeed)*exp(-length(local)*18.0)*(.8+.2*sin(uTime*.5+starSeed*110.0));
    sky+=vec3(.68,.80,1.0)*stars*night*(1.0-opacity)*smoothstep(uHorizon+.02,uHorizon+.20,vUv.y);
    if(uEnvironment.z>.01){
      vec3 aurora=vec3(0.0);
      for(int layer=0;layer<3;layer++){
        float l=float(layer),x=vUv.x+sin(uAzimuth)*.32;
        float base=uHorizon+.075+l*.045+sin(x*5.8+uTime*.075+l*1.7)*.046+sin(x*13.0-uTime*.045+l)*.016;
        float rise=vUv.y-base;
        float folds=.28+.72*pow(noise(vec2(x*86.0+sin(x*13.0+uTime*.08)*2.0,uTime*.035+l*9.0)),2.0);
        float curtain=smoothstep(-.006,.018,rise)*(1.0-smoothstep(.065,.24,rise))*exp(-max(rise,0.0)*5.0)*folds*.65;
        float edge=exp(-abs(rise)*155.0)*.19;
        vec3 lower=mix(vec3(.09,.91,.40),vec3(.03,.64,.88),l*.30);
        vec3 colour=mix(lower,vec3(.43,.16,.78),smoothstep(.08,.22,rise));
        float span=smoothstep(.0,.09,vUv.x)*(1.0-smoothstep(.93,1.0,vUv.x));
        aurora+=colour*(curtain+edge)*span;
      }
      sky+=aurora*uEnvironment.z*(1.0-opacity*.75);
    }
  }
  float meteor=fract(uTime*.053);
  vec2 streak=(vUv-vec2(.77-meteor*.62,.95-meteor*.22))*vec2(uAspect,1.0);
  float tail=exp(-abs(streak.y-streak.x*.355/uAspect)*750.0)*exp(-abs(streak.x)*28.0);
  sky+=vec3(.63,.82,1.0)*tail*night*smoothstep(.0,.03,meteor)*(1.0-smoothstep(.32,.45,meteor));
  sky=mix(sky,sky*.74+vec3(.045,.055,.07),cloudCover*.24);
  vec2 screen=(vUv-vec2(.5,uHorizon))*vec2(uAspect,1.0)*uFovScale;
  vec3 ray=normalize(vec3(sin(uAzimuth)+screen.x*cos(uAzimuth),screen.y,-cos(uAzimuth)+screen.x*sin(uAzimuth)));
  vec2 layer=cloudLayer(uEye,ray,1800.0,uEnvironment.w,uTime,uQuality);
  sky=sky*(1.0-layer.x)+mix(vec3(.095,.14,.23),vec3(.84,.88,.95),day)*layer.y;
  gl_FragColor=vec4(sky,1.0);
 }
`;
export const SNOW_VERTEX = `
 attribute vec3 aSeed;uniform mat4 uViewProjection;uniform vec3 uOrigin;uniform float uTravel;uniform float uTime;uniform float uPixelRatio;uniform vec4 uWeather;varying float vAlpha;
 void main(){
  vec3 p=vec3(mod(aSeed.x*100.0+uTime*uWeather.y*.8,100.0)-50.0,mod(aSeed.y*65.0-uTime*(3.0+uWeather.x*4.0),65.0)-22.0,mod(aSeed.z*130.0+uTravel+uTime*uWeather.z,130.0)-95.0);
  p.x+=sin(uTime*.4+aSeed.z*20.0)*2.0;
  vec4 clip=uViewProjection*vec4(p+uOrigin,1.0);gl_Position=clip;
  gl_PointSize=clamp((130.0+uWeather.x*65.0)/max(clip.w,1.0),1.6,4.0+uWeather.x*2.0)*uPixelRatio;
  vAlpha=(.28+aSeed.y*.58)*(.45+uWeather.x*.55);
 }
`;
export const SNOW_FRAGMENT = `precision highp float;varying float vAlpha;uniform float uNight;uniform vec4 uWeather;void main(){vec2 p=gl_PointCoord-.5;p.x+=p.y*uWeather.y*.035;float a=1.0-smoothstep(.12,.5,length(p*vec2(1.25,.78)));gl_FragColor=vec4(mix(vec3(.94,.96,1.0),vec3(.72,.81,.96),uNight),a*vAlpha);}`;
export const GLOW_VERTEX = `attribute vec4 aGlow;uniform mat4 uViewProjection;uniform float uPixelRatio;uniform float uOffsetZ;uniform float uNight;varying float vAlpha;void main(){vec4 clip=uViewProjection*vec4(aGlow.xyz+vec3(0.0,0.0,uOffsetZ),1.0);gl_Position=clip;gl_PointSize=clamp(1100.0*aGlow.w/max(clip.w,1.0),2.0,95.0)*uPixelRatio;vAlpha=.19+uNight*.31;}`;
export const GLOW_FRAGMENT = `precision mediump float;varying float vAlpha;void main(){float radius=length(gl_PointCoord-.5)*2.0;float glow=exp(-radius*radius*5.0)*(1.0-smoothstep(.2,1.0,radius));gl_FragColor=vec4(1.0,.46,.09,glow*vAlpha);}`;


// High quality renders to a half-float target where supported. The fallback uses the canvas copy.
export const FINISH_FRAGMENT = `
 precision highp float;
 varying vec2 vUv;
 uniform sampler2D uImage;
 uniform sampler2D uDepth;
 uniform float uHasDepth;
 uniform float uHdr;
 float rangeAt(vec2 p) {
   // Recover view-space distance using the scene camera near and far planes.
   return .4/(1.0-texture2D(uDepth,p).r*(1.0-.4/6000.0));
 }
 // Hable-style soft shoulder above 65% diffuse white preserves snow and brass detail.
 vec3 toneMap(vec3 c){
   vec3 over=max(c-.65,0.0);
   return min(c,vec3(.65))+.35*over/(over+.35);
 }
 uniform vec2 uPixel;
 uniform float uNight;
 uniform float uFocus;
 vec3 bright(vec3 c){return c*max(0.0,max(c.r,c.b)-.79);}
 void main() {
  vec3 base=texture2D(uImage,vUv).rgb;
  float depth=uHasDepth>.5?rangeAt(vUv):6000.0;
  float ao=0.0;
  vec3 neighbours=vec3(0.0),bloom=vec3(0.0);
  vec3 lo=base,hi=base;
  for(int i=0;i<8;i++){
   float a=float(i)*.78539816;
   vec2 d=vec2(cos(a),sin(a))*uPixel;
   vec3 nearColour=texture2D(uImage,vUv+d*2.1).rgb;
   neighbours+=nearColour;
   lo=min(lo,nearColour);
   hi=max(hi,nearColour);
   if(depth<340.0){
     float radius=clamp(480.0/depth,2.0,9.0);
     float delta=depth-rangeAt(vUv+d*radius);
     ao+=smoothstep(.05,.34,delta)*(1.0-smoothstep(.9,4.5,delta));
   }
   bloom+=bright(nearColour)+bright(texture2D(uImage,vUv+d*6.0).rgb);
  }
  vec2 center=vUv-.5;
  float vignette=dot(center,center);
  vec3 graded=mix(base,neighbours*.125,smoothstep(.03,.3,vignette)*uFocus);
  float edge=clamp(dot(hi-lo,vec3(.299,.587,.114))-.12,0.0,.5);
  graded=mix(graded,neighbours*.125,edge*.28*uHdr);
  graded*=1.0-ao*.035;
  graded+=min(bloom,vec3(15.0))*(.023+.058*uNight);
  if(uHdr>.5)graded=toneMap(max(graded,0.0));
  graded*=1.0-.25*vignette;
  graded=mix(graded,graded*graded*(3.0-2.0*graded),.09);
  // Keep the original scene intact on platforms without a readable drawing buffer.
  float copied=max(uHdr,step(.00001,dot(base,vec3(1.0))));
  gl_FragColor=vec4(graded,copied);
 }
`;

// Negative radii are cool, diffusing vapour. Positive radii are magic embers.
export const MOTES_VERTEX = `
 attribute vec4 aMote;
 uniform mat4 uViewProjection;
 uniform float uPixelRatio;
 varying float vKind;
 void main(){
   vec4 p=uViewProjection*vec4(aMote.xyz,1.0);
   gl_Position=p;
   gl_PointSize=clamp(abs(aMote.w)*650.0/max(p.w,1.0),1.0,90.0)*uPixelRatio;
   vKind=sign(aMote.w);
 }
`;
export const MOTES_FRAGMENT = `
 precision mediump float;
 varying float vKind;
 uniform float uNight;
 void main(){
  vec2 p=gl_PointCoord-.5;
  float r=length(p)*2.0;
  float fade=1.0-smoothstep(.12,1.0,r);
  if(vKind<0.0)gl_FragColor=vec4(mix(vec3(.97,.99,1.0),vec3(.65,.76,.91),uNight),fade*.105);
  else gl_FragColor=vec4(1.0,.71,.25,fade*.92);
 }
`;
