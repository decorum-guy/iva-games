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
  float forward=pow(max(0.,cosTheta),7.);
  float rayleigh=1.+cosTheta*cosTheta;
  vec3 horizon=mix(vec3(.823,.927,1.08),vec3(1.69,1.26,.84),.27+.63*forward);
  vec3 zenith=vec3(.039,.133,.31)*(1.+.26*rayleigh);
  vec3 col=mix(zenith,horizon,exp(-5.65*h));
  col+=vec3(.081,.129,.19)*exp(-17.*pow(abs(h-.23),2.));
  vec2 p=dir.xz/max(.067,h+.071);
  vec3 cloud=airMass(p*vec2(1.48,2.64)+vec2(7.36,5.55));
  float density=cloud.x+.19*(cloud.y-.5)-.085*cloud.z;
  float cover=smoothstep(.392,.602,density)*smoothstep(.028,.21,h);
  vec3 light=mix(vec3(2.15,1.82,1.39),vec3(.42,.524,.696),smoothstep(.427,.694,density));
  light*=.65+.65*cloud.y;
  col=mix(col,light+vec3(1.17,.72,.26)*forward,cover);
  float aureole=.152/(.047+d)+.74*pow(max(0.,cosTheta),32.);
  col+=vec3(1.,.75,.48)*(aureole+17.*(1.-smoothstep(.009,.014,d)))*(1.-.72*cover);
  gl_FragColor=vec4(mix(vec3(.52,.67,.78),col,art),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Fold shadows, erosion channels and the timberline share a cylindrical
// coordinate. An arc occupies the same area regardless of view direction.
export const ridges = `
vec2 uv=vec2(atan(slope.z,slope.x)*40.7436654,slope.y*.32);
float fold=texture2D(field,uv*vec2(.55,.38)/256.).r;
float ridge=texture2D(field,(uv*vec2(3.,.79)+4.6*fold)/256.).b;
float erosion=texture2D(field,(uv*vec2(7.,1.83)+vec2(3.*fold+ridge,0.))/256.).g;
float chip=texture2D(field,(uv*vec2(23.,12.)+3.*ridge)/256.).a;
float valley=smoothstep(.22,.74,.46*fold+.32*ridge+.22*erosion);
float crown=texture2D(field,uv*vec2(15.,4.)/256.).b;
float treeline=1.-smoothstep(27.,92.,slope.y+30.*fold-37.*valley+18.*crown);
float stone=.46+.64*valley+.32*erosion+.24*chip;
vec3 forest=vec3(.044,.075,.059)*(.48+1.26*valley+.74*crown+.37*chip);
vec3 rock=outgoingLight*stone*(.59+.47*ridge);
float seam=1.-smoothstep(.0,.24,abs(erosion-.42));
rock*=1.-.26*seam;
outgoingLight=mix(rock,forest,treeline*.89);
float air=mist+.092*(1.-smoothstep(1.,143.,slope.y))+.052*valley;
float sunView=pow(max(0.,dot(normalize(slope),normalize(vec3(-.83,.49,-.28)))),5.);
outgoingLight=mix(outgoingLight,vec3(.483,.611,.767)+vec3(.98,.56,.14)*sunView,air);
#include <opaque_fragment>`;
