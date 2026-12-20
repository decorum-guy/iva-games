import { vault, weatherField } from './atmosphere';
import * as T from 'three';
import { city, HALF, offset, tunnel, water } from './roads';

export function surface(scene: T.Scene, phone = false) {
  const clock = { value: 0 },
    quality = { value: 1 },
    light = { value: 1 };
  const glint = { value: new T.Vector3(-0.281, 0.217, -0.926).normalize() };
  const brakes = { value: new Float32Array(7) };
  const fleet = { value: Array.from({ length: 7 }, () => new T.Vector4()) };
  const fittings = { value: Array.from({ length: 7 }, () => new T.Vector4()) };
  const target = () =>
    new T.WebGLRenderTarget(640, 360, {
      type: T.HalfFloatType,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
  const mirror = target(),
    pool = target();
  const seaVP = { value: new T.Matrix4() },
    wetVP = { value: new T.Matrix4() };
  const field = weatherField();
  const uniforms = {
    field: { value: field },
    clock,
    quality,
    glint,
    fleet,
    brakes,
    fittings,
    seaVP,
    wetVP,
    reflection: { value: mirror.texture },
    puddle: { value: pool.texture },
    art: light,
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(1190, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 v;
 void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: vault,
    }),
  );
  sky.material.addEventListener('dispose', () => field.dispose());
  scene.add(sky);
  const bay = new T.Mesh(
    new T.PlaneGeometry(9900, 9900),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 world;
 void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `uniform sampler2D field;uniform sampler2D reflection;uniform mat4 seaVP;uniform float clock;uniform vec3 glint;
 varying vec3 world;
 // Attenuate the slope, not the colour, as a wave approaches the pixel footprint.
 float wave(vec2 p,vec2 k,float speed){
  float phase=dot(p,k)+clock*speed;
  vec2 footprint=vec2(dFdx(phase),dFdy(phase));
  return sin(phase)*exp(-.17*dot(footprint,footprint));
 }
 void main(){
 vec2 p=world.xz;
 vec3 eye=normalize(cameraPosition-world);
 float reach=length(cameraPosition-world);
 // Break the long crests with travelling groups of short ripples.
 // All three frequencies live on the water, not in screen coordinates.
 vec2 swell=texture2D(field,(p*.31+vec2(.16,.29)*clock)/256.).rg-.5;
 vec2 wind=texture2D(field,(p*1.72+vec2(.53,-.42)*clock+1.6*swell)/256.).ba-.5;
 vec2 capillary=texture2D(field,(p*7.7+vec2(-1.3,-1.7)*clock+1.7*wind)/256.).rg-.5;
 p+=1.42*swell+.34*wind;
 vec2 slope=.068*swell+.093*wind+.11*capillary
   +vec2(.016,.008)*wave(p,vec2(.38,.18),1.1)
   +vec2(-.009,.013)*wave(p,vec2(-.53,.85),-1.67)
   +vec2(.012,-.024)*wave(p,vec2(1.7,-3.4),2.95)
   +vec2(-.028,.01)*wave(p,vec2(-6.9,2.5),-4.9)
   +vec2(.007,.015)*wave(p,vec2(7.3,15.1),6.3);
 float footprint=length(fwidth(world.xz));
 // Above the wave Nyquist limit, average specular energy over the
 // unresolved slope distribution rather than sampling a point glint.
 float unresolved=smoothstep(.044,.69,footprint);
 slope*=1.-.49*unresolved;
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec4 clip=seaVP*vec4(world,1.);
 vec2 uv=clip.xy/clip.w*.5+.5;
 vec2 shift=(mat3(viewMatrix)*vec3(slope.x,0.,slope.y)).xy;
 shift.y+=dot(eye.xz,slope);
 uv+=shift*vec2(.113,.17)*smoothstep(0.,.05,min(uv.y,1.-uv.y));
 // A grazing pixel covers a long strip of water even close to the camera.
 // Filter the reflected image over that footprint as well as filtering waves.
 float blur=1.21+smoothstep(17.,163.,reach)*1.59+smoothstep(.035,.48,footprint)*.43;
 vec3 r=textureLod(reflection,clamp(uv,.004,.996),blur).rgb;
 float fresnel=.021+.979*pow(1.-clamp(dot(n,eye),.0,1.),5.);
 vec3 ocean=mix(vec3(.009,.097,.119),vec3(.017,.069,.104),smoothstep(10.,90.,reach));
 vec3 specNormal=normalize(mix(n,vec3(0.,1.,0.),.53+.32*unresolved));
 float shine=pow(max(0.,dot(reflect(-eye,specNormal),glint)),71.)*.45;
 r=r/(1.+.54*r);
 vec3 col=mix(ocean,r,.085+.62*fresnel)+vec3(1.,.63,.32)*shine*1.05;
 col*=1.+dot(swell,vec2(.16,.218))+dot(wind,vec2(.117,.148));
 col+=vec3(.29,.55,.63)*dot(slope,vec2(.37,.73));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  bay.rotation.x = -Math.PI / 2;
  scene.add(bay);
  const asphalt = new T.MeshStandardMaterial({ roughness: 0.78, side: T.DoubleSide });
  const road = new T.Group();
  scene.add(road);
  for (const [ix, r] of Object.values(city.roads).entries()) {
    for (let first = 0; first < r.p.length - 1; first += 60) {
      const pos: number[] = [],
        info: number[] = [],
        idx: number[] = [];
      const count = phone ? 14 : 22;
      for (const p of r.p.slice(first, first + 61)) {
        const n = pos.length / 3;
        for (let j = 0; j <= count; j++) {
          const d = ((2 * j) / count - 1) * HALF,
            v = offset(p, 0, d);
          pos.push(v.x, v.y + ix * 0.001, -v.z);
          info.push(p.s, d, HALF - Math.abs(d), water(p, d) - tunnel(p));
          if (n && j) {
            const i = n + j;
            idx.push(i - count - 2, i - count - 1, i, i - count - 2, i, i - 1);
          }
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('road', new T.Float32BufferAttribute(info, 4));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const piece = new T.Mesh(geo, asphalt);
      piece.receiveShadow = true;
      road.add(piece);
    }
  }
  asphalt.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'attribute vec4 road; varying vec4 lane; varying vec3 wp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlane=road;wp=position;',
      );
    shader.fragmentShader =
      `varying vec4 lane;varying vec3 wp;
 uniform sampler2D puddle;uniform mat4 wetVP;uniform vec4 fleet[7],fittings[7];uniform float brakes[7];
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float grain(vec2 uv){vec2 f=fract(uv);f=f*f*(3.-2.*f);vec2 a=floor(uv);return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
 ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 float s=lane.x,x=lane.y,edge=lane.z;

 float footprint=max(length(dFdx(lane.yx)),length(dFdy(lane.yx)));
 vec2 across=normalize(vec2(dFdy(x)*dFdx(wp.z)-dFdx(x)*dFdy(wp.z),dFdx(x)*dFdy(wp.x)-dFdy(x)*dFdx(wp.x)));
 float fine=1.-smoothstep(.008,.054,footprint);
 float noiseFine=(grain(lane.yx*62.)-.5)*fine;
 float stain=grain(lane.yx*vec2(.78,.16));
 float wet=clamp(lane.w*(.51+.94*stain+.12*noiseFine),0.,1.);
 float grit=(grain(lane.yx*8.1)-.5)*(1.-smoothstep(.045,.28,footprint));
 float tar=grain(lane.yx*vec2(3.4,.074));
 float aged=grain(lane.yx*vec2(.36,.079));
 float drain=smoothstep(.4,.76,aged*.69+stain*.31+.076*grit+.07*tar);
 float trail=smoothstep(.01,.43,abs(abs(mod(x,3.8)-1.9)-.78));
 float damp=(.043+drain*.84)*(.57+.43*trail);
 wet=max(wet,damp)*smoothstep(-1.,0.,lane.w);
 vec3 stone=mix(vec3(.071,.076,.077),vec3(.066,.061,.054),smoothstep(779.,805.,s));
 float aggregate=grain(lane.yx*24.8)-.5;
 float grains=aggregate*(1.-smoothstep(.024,.084,footprint));
 stone*=.49+noiseFine*.62+stain*.43+grit*.28+tar*.21+aged*.25+grains*.38;
 float repair=max(abs(x-2.6*sin(floor(s/24.)*7.))-.98,abs(mod(s,24.)-14.)-2.8)+grit*.071;
 stone*=.72+.28*smoothstep(-.021,.027+footprint,repair);
 float crack=abs(mod(x+stain*.11+grit*.023,3.79)-1.94);
 stone*=.78+.22*smoothstep(.003,.029+footprint,crack);
 float tracks=abs(mod(x,3.8)-1.9);
 float polished=1.-smoothstep(.06,.48,abs(tracks-.78)+grit*.12);
 stone*=1.-.27*polished*(.35+.63*tar+.29*stain);
 // Thin tar repairs with worn lips. The footprint softens distant seams.
 float lip=abs(repair+.03*grains);
 stone+=vec3(.014,.012,.009)*(1.-smoothstep(.012,.065+footprint,lip))*fine;
 float tarline=abs(x-1.6-2.32*sin(s*.068)-.3*tar-.14*stain-.08*grit);
 stone*=1.-.31*(1.-smoothstep(.013,.029+footprint,tarline))*smoothstep(.42,.54,aged)*fine;
 float aa=max(.005,fwidth(edge)*.77);
 float line=1.-smoothstep(.068-aa,.068+aa,abs(edge-.62));
 float dash=(1.-smoothstep(.063-aa,.063+aa,abs(x)))*(1.-smoothstep(2.9,3.1,mod(s,8.)));
 vec3 ink=mix(vec3(.87,.55,.18),vec3(.84,.81,.69),step(1.,edge));
 float chips=smoothstep(.08,.52,stain+.49*grit+.36*noiseFine);
 stone=mix(stone,ink,max(line,dash)*(.26+.51*chips+.21*noiseFine)*min(1.,.15/aa));
 stone*=.47+.53*smoothstep(.18,1.31,edge);
 float gutter=abs(edge-.378);
 if(edge<.55)stone=mix(stone,vec3(.24,.21,.18)*(.62+.19*stain+.5*noiseFine),(1.-smoothstep(.25,.55,edge)));
 if(gutter<.154&&abs(mod(s,16.)-7.)<.39){
   float slot=(.5+.5*cos(s*94.))*fine;
   stone=vec3(.084,.079,.071)*(.39+.61*slot);
 }
 if(abs(s-210.)<.055||abs(s-490.)<.055||abs(s-797.)<.055||abs(s-982.)<.055)stone=vec3(.045);
 // Polished patches retain pools in shallow dips, but the
 // lip of a repair and coarse stones interrupt the reflection.
 wet*=clamp(.95+.22*grit+.29*grains-.26*(1.-smoothstep(.0,.11,lip)),.42,1.);
 diffuseColor.rgb=stone*(1.-wet*.58);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=.81-.071*tar-.386*wet+.108*grit-.048*polished;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
 // Aggregate breaks up direct light, but the water film fills its pores.
 vec2 chipslope=vec2(grains+.58*grit,noiseFine-.71*grit);
 vec3 ripple=mat3(viewMatrix)*vec3(chipslope.x,0.,chipslope.y);
 normal=normalize(normal+ripple*(.32-.207*wet));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
 float tunnelLight=smoothstep(.15,.83,-lane.w);
 float fres=pow(1.-clamp(normalize(cameraPosition-wp).y,0.,1.),5.);
 outgoingLight+=vec3(.009,.015,.024)*fres*(.4+.7*stain);
 if(wet>.01){
 vec4 clip=wetVP*vec4(wp,1.);
 vec2 uv=clip.xy/max(clip.w,.01)*.5+.5;
 vec2 shift=vec2(.006,.021)*vec2(tar+grit*.27-.5,stain+noiseFine*.41+grit*.53-.5);
 vec3 ref=textureLod(puddle,clamp(uv+shift,.001,.999),2.71-2.18*wet).rgb;
 ref=ref/(1.+ref*1.17);
 float grazing=1.-clamp(normalize(cameraPosition-wp).y,0.,1.);
 outgoingLight=mix(outgoingLight,ref,wet*(.074+.374*grazing*grazing)*(.50+.39*stain+.24*grit+.22*trail));
 }
 if(tunnelLight>.0){
    // Reflected strip lights follow the spacing of the actual fixtures.
    float crossRoad=abs(x)-4.;
    float advance=mod(s+2.,8.)-4.;
    float pool=1./(1.+.218*crossRoad*crossRoad+.082*advance*advance);
    float sideGlow=exp(-.98*edge);
    float polish=.27+.47*tar+.29*stain+.18*grit+.17*trail;
    // The apparent streak of a ceiling strip follows the eye's angle
    // of incidence. Intersect the reflected view with the fixture plane.
    vec3 incoming=normalize(wp-cameraPosition);
    vec3 refl=reflect(incoming,inverseTransformDirection(normal,viewMatrix));

    float dxLamp=abs(refl.y*crossRoad+dot(refl.xz,across)*6.58*sign(x));
    float spec=exp(-dxLamp*1.78)*smoothstep(.025,.31,refl.y)*polish;
    vec3 ceiling=diffuseColor.rgb*vec3(.158,.21,.286);
    outgoingLight=mix(outgoingLight,ceiling+.34*outgoingLight/(1.+7.*outgoingLight),tunnelLight);
    outgoingLight+=tunnelLight*(polish*(vec3(.041,.045,.054)*pool*pool+vec3(.09,.029,.006)*sideGlow)+vec3(.074,.052,.034)*spec);
 }
 for(int i=0;i<7;i++){
  vec4 car=fleet[i], dims=fittings[i];
  vec2 delta=wp.xz-car.xy;
  if(dims.y<=0.||dot(delta,delta)>((i==0)?522.:145.))continue;
  vec2 local=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
  float ao=1.-smoothstep(.72,1.56,length(local/(dims.xy*vec2(1.29,1.51))));
  float tyres=1.-smoothstep(.08,.42,length(abs(local)-dims.xy));
  outgoingLight*=1.-.94*max(ao,tyres);
  vec2 plume=vec2(abs(local.x)-dims.z,local.y-dims.y-.92);
  outgoingLight+=vec3(.083,.029,.012)*dims.w*exp(-dot(plume*vec2(3.82,2.66),plume*vec2(3.82,2.66)));
  if(i==0){
    float forward=-local.y;
    float spread=max(1.,1.16+.16*forward);
    float focus=(abs(local.x)-.78)/spread;
    float beam=exp(-focus*focus)*smoothstep(2.4,6.1,forward)*(1.-smoothstep(9.,19.5,forward));
    outgoingLight+=vec3(.78,.89,1.)*beam*(.009+.069*tunnelLight)*(.56+.42*tar+.31*grit+.34*stain);
  }
  // Two streaks under each braking car, anchored to the rear axle.
  // Widen along the wet driving line, retain only a small diffuse pool on dry tarmac.
  vec2 lamp=vec2(abs(local.x)-.82*dims.x, local.y-dims.y-1.07);
  float tail=exp(-length(lamp*vec2(4.1-.92*wet,1.94-1.16*wet)));
  float sheen=(.031+.042*tunnelLight+wet*(.35+.24*tar+.25*grit))*(.078+brakes[i]*.69);
  outgoingLight+=vec3(.86,.031,.004)*tail*sheen*(1.-.91*ao);
 }
 #include <opaque_fragment>`,
        );
  };
  const cam = new T.PerspectiveCamera(),
    aim = new T.Vector3(),
    up = new T.Vector3();
  const plane = new T.Plane(),
    normal = new T.Vector3(0, 1, 0);
  function reflect(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, h: number, nearWater: boolean) {
    sky.position.copy(camera.position);
    bay.position.set(camera.position.x, 0, camera.position.z);
    // All eight reflection views, shadows and the main camera observe
    // the same pose. Only visibility and uniforms change between passes.
    if (!scene.matrixWorldAutoUpdate) scene.updateMatrixWorld();
    bay.visible = road.visible = false;
    function capture(target: T.WebGLRenderTarget, vp: T.Matrix4, y: number) {
      cam.copy(camera);
      camera.getWorldDirection(aim).reflect(normal);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal).negate();
      cam.up.copy(up);
      cam.position.y = 2 * y - camera.position.y;
      cam.lookAt(aim.add(cam.position));
      cam.updateMatrixWorld();
      // Project through the actual reflected camera, including roll and garage lens shift.
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      plane.set(normal, -y + 0.025);
      renderer.clippingPlanes = [plane];
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
    }
    const width = phone ? 320 : quality.value ? 704 : 352;
    if (mirror.width !== width) {
      mirror.setSize(width, (width * 9) / 16);
      pool.setSize(width, (width * 9) / 16);
    }
    capture(mirror, seaVP.value, 0);
    if (nearWater) capture(pool, wetVP.value, h);
    renderer.clippingPlanes = [];
    renderer.setRenderTarget(null);
    bay.visible = road.visible = true;
  }
  return {
    field,
    sun: glint.value,
    road,
    bay,
    reflect,
    mirror,
    pool,
    clock,
    fleet,
    brakes,
    fittings,
    light,
    quality,
    sky,
  };
}
