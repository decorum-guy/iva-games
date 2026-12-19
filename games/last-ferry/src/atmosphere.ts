import * as T from 'three';

// Independent, tileable fields. Use mip filtering in all three views
// (windscreen, planar reflection, and the paint probe) at the same scale.
export function weatherField() {
  let s = 10366421;
  const pixels = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < pixels.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    pixels[i] = s >>> 24;
  }
  const field = new T.DataTexture(pixels, 256, 256);
  field.generateMipmaps = true;
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.magFilter = T.LinearFilter;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.needsUpdate = true;
  return field;
}

export const vault = `
uniform sampler2D field;
uniform vec3 glint;
uniform float art;
varying vec3 v;
vec3 airMass(vec2 p){
  mat2 rot=mat2(1.69,1.31,-1.31,1.69);
  vec3 layer=vec3(0.);
  float amount=.47;
  for(int i=0;i<6;i++){
    vec3 n=texture2D(field,p/256.).rgb;
    layer+=n*amount;
    p=rot*p+n.yz*.52;
    amount*=.537;
  }
  return layer;
}
void main(){
  vec3 dir=normalize(v);
  float h=max(.0,dir.y);
  float d=length(dir-glint);
  float cosTheta=dot(dir,glint);
  float forward=pow(max(0.,cosTheta),6.);
  // Two cloud decks at different altitudes. The lower deck occludes
  // direct light, its thinner fringe picks up the low sun.
  vec3 horizon=mix(vec3(.76,.88,1.04),vec3(2.56,1.38,.66),.12+.88*forward);
  vec3 zenith=vec3(.026,.101,.26)*(1.+.26*cosTheta*cosTheta);
  vec3 col=mix(zenith,horizon,exp(-6.42*h));
  vec2 p=dir.xz/max(.067,h+.071);
  vec3 high=airMass(p*vec2(1.37,5.4)+vec2(15.7,9.3));
  vec3 cloud=airMass(p*vec2(1.87,2.38)+vec2(7.36,5.55));
  float density=cloud.x+.19*(cloud.y-.5)-.085*cloud.z;
  float cover=smoothstep(.436,.61,density)*smoothstep(.028,.22,h);
  float thick=smoothstep(.43,.64,density);
  vec3 sunset=vec3(1.,.563,.248);
  vec3 scatter=mix(vec3(.93,1.16,1.41),vec3(2.8,1.61,.91),.22+.78*forward);
  col+=smoothstep(.38,.72,high.x+.08*cloud.z)*scatter*.32;
  vec3 light=mix(scatter,vec3(.235,.303,.428),thick)*(.4+1.15*cloud.y);
  float rim=(1.-thick)*(.6+high.b);
  col=mix(col,light+sunset*forward*(.37+3.1*rim),cover);
  float aureole=.127/(.028+d)+1.24*pow(max(0.,cosTheta),23.);
  float disc=1.-smoothstep(.010,.012+fwidth(d),d);
  col+=(sunset*aureole+vec3(28.,24.,16.)*disc)*(1.-.84*cover*thick);
  gl_FragColor=vec4(mix(vec3(.52,.67,.78),col,art),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Face exposure, seams and snow lines on the same cylindrical field.
// Wrap at whole turns. Use the local angular gradient across the atan seam.
export const ridges = `
vec2 uv=vec2(atan(slope.z,slope.x)*40.7436654,slope.y*.32);
vec2 arc=vec2(-slope.z,slope.x)*40.7436654/dot(slope.xz,slope.xz);
vec2 dx=vec2(dot(arc,dFdx(slope.xz)),dFdx(uv.y));
vec2 dy=vec2(dot(arc,dFdy(slope.xz)),dFdy(uv.y));
#define terrain(f,warp) textureGrad(field,(uv*f+warp)/256.,dx*f/256.,dy*f/256.)
// Shear the bedding plane along a long fault. It should break up
// vertical mesh folds without becoming a repeated band on the skyline.
float bedding=terrain(vec2(2.,.097),.0).a;
uv.x+=uv.y*.071+.33*bedding;
uv.y+=bedding*.74;
float fold=terrain(vec2(1.,.32),.0).r;
float ridge=terrain(vec2(3.,.79),1.85*fold).b;
float erosion=terrain(vec2(8.,1.4),vec2(2.1*fold+ridge,0.)).g;
float chip=terrain(vec2(23.,12.),2.*ridge).a;
float crown=terrain(vec2(16.,4.),.0).b;
float rough=.45*ridge+.32*erosion+.23*chip;
vec3 nw=inverseTransformDirection(normal,viewMatrix);
vec3 face=normalize(vec3(-slope.x,780.,-slope.z));
float facing=dot(normalize(mix(nw,face,.56)),glint);
facing+=.4*(fold-.5)+.2*(bedding-.5);
// Broken crags shade the faces below them. Limit the extent of
// the key on a steep face instead of lighting the entire vertical fold.
float sunlit=smoothstep(-.21,.8,facing+.66*(rough-.5)+.19*(fold-.5));
float valleySun=smoothstep(.08,.84,.29*nw.y+.71*rough);
float key=sunlit*(.36+.51*valleySun);
vec3 daylight=vec3(.206,.305,.455)+vec3(1.31,.76,.44)*key;
float valley=smoothstep(.16,.78,.46*fold+.54*rough);
float altitude=slope.y+23.*fold-36.*valley+18.*crown;
float treeline=1.-smoothstep(29.,81.,altitude);
vec3 forest=vec3(.032,.068,.052)*(.36+.83*valley+1.01*crown+.43*chip);
float seam=1.-smoothstep(.012,.19,abs(erosion-.42));
vec3 stone=vColor.rgb*(.18+1.03*rough+.57*valley)*(1.-.34*seam);
float snow=smoothstep(147.,212.,altitude+46.*(rough-.5)+12.*nw.y-9.*seam)
  *smoothstep(.06,.89,nw.y*.4+.24+.41*(rough-.5));
vec3 rock=mix(stone,vec3(.81,.87,.94)*(.57+.59*rough),snow);
vec3 ground=mix(rock,forest,treeline*.94)*daylight;
float air=mist+.115*(1.-smoothstep(-2.,99.,slope.y))+.047*(1.-valley);
float sunView=pow(max(0.,dot(normalize(slope),glint)),12.);
vec3 haze=vec3(.375,.536,.766)+vec3(.67,.292,.061)*sunView;
outgoingLight=mix(ground,haze,air)+vec3(1.,.488,.146)*.036*sunView*sunView;
#include <opaque_fragment>`;
