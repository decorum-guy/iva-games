import * as T from 'three';
import { city, HALF, offset, tunnel, water } from './roads';

export function surface(scene: T.Scene) {
  const clock = { value: 0 },
    quality = { value: 1 },
    light = { value: 1 };
  const glint = { value: new T.Vector3(-0.83, 0.74, -0.17).normalize() };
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
  const uniforms = {
    clock,
    quality,
    glint,
    fleet,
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
      fragmentShader: `uniform vec3 glint;uniform float art; varying vec3 v;
 void main(){
 vec3 dir=normalize(v);float h=max(0.,dir.y);
 float d=length(dir-glint);
 vec3 col=mix(vec3(1.15,.877,.623),vec3(.22,.45,.73),smoothstep(-.035,.42,h));
 col=mix(col,vec3(.046,.16,.35),smoothstep(.34,.91,h));
 vec2 p=dir.xz/max(.09,h+.075);
 float cloud=0.,power=.53;
 for(int i=0;i<5;i++){
  cloud+=power*sin(p.x+sin(p.y))*cos(p.y*.77+sin(p.x*.72));
  p=mat2(1.63,1.13,-1.13,1.63)*p+13.1;
  power*=.52;
 }
 col=mix(col,vec3(1.13,.98,.85)+cloud*.24,smoothstep(.02,.59,cloud)*smoothstep(.02,.18,h)*.75);
 col+=vec3(1.,.65,.35)*(.163/(d+.047)+10.*(1.-smoothstep(.011,.016,d)));
 gl_FragColor=vec4(mix(vec3(.52,.67,.78),col,art),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  scene.add(sky);
  const bay = new T.Mesh(
    new T.PlaneGeometry(9900, 9900),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec3 world;
 void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader: `uniform sampler2D reflection;uniform mat4 seaVP;uniform float clock;uniform vec3 glint;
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
 vec2 slope=vec2(.026,.013)*wave(p,vec2(.38,.18),1.1)
   +vec2(-.013,.021)*wave(p,vec2(-.53,.85),-1.67)
   +vec2(.012,-.024)*wave(p,vec2(1.7,-3.4),2.95)
   +vec2(-.028,.01)*wave(p,vec2(-6.9,2.5),-4.9)
   +vec2(.007,.015)*wave(p,vec2(7.3,15.1),6.3);
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec4 clip=seaVP*vec4(world,1.);
 vec2 uv=clip.xy/clip.w*.5+.5;
 vec2 shift=(mat3(viewMatrix)*vec3(slope.x,0.,slope.y)).xy;
 shift.y+=dot(eye.xz,slope);
 uv+=shift*vec2(.17,.25)*smoothstep(0.,.05,min(uv.y,1.-uv.y));
 float blur=.96+smoothstep(15.,180.,reach)*1.85;
 vec3 r=textureLod(reflection,clamp(uv,.004,.996),blur).rgb;
 float fresnel=.021+.979*pow(1.-clamp(dot(n,eye),.0,1.),5.);
 vec3 ocean=mix(vec3(.019,.091,.104),vec3(.026,.072,.094),smoothstep(10.,90.,reach));
 float shine=pow(max(0.,dot(reflect(-eye,n),glint)),138.);
 vec3 col=mix(ocean,r,.08+.74*fresnel)+vec3(1.,.66,.31)*shine*1.85;
 col+=vec3(.32,.56,.6)*dot(slope,vec2(.2,.6));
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
      const count = 22;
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
 uniform sampler2D puddle;uniform mat4 wetVP;uniform vec4 fleet[7],fittings[7];
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float grain(vec2 uv){vec2 f=fract(uv);f=f*f*(3.-2.*f);vec2 a=floor(uv);return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
 ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 float s=lane.x,x=lane.y,edge=lane.z;

 float footprint=max(length(dFdx(lane.yx)),length(dFdy(lane.yx)));
 float fine=1.-smoothstep(.008,.049,footprint);
 float noiseFine=(grain(lane.yx*62.)-.5)*fine;
 float stain=grain(lane.yx*vec2(.78,.16));
 float wet=clamp(lane.w*(.51+.94*stain+.12*noiseFine),0.,1.);
 float grit=grain(lane.yx*8.1)-.5;
 float tar=grain(lane.yx*vec2(3.4,.074));
 float aged=grain(lane.yx*vec2(.36,.079));
 float drain=smoothstep(.4,.76,aged*.69+stain*.31+.076*grit+.07*tar);
 float trail=smoothstep(.01,.43,abs(abs(mod(x,3.8)-1.9)-.78));
 float damp=(.16+drain*.77)*(.63+.37*trail);
 wet=max(wet,damp)*smoothstep(-1.,0.,lane.w);
 vec3 stone=mix(vec3(.071,.076,.077),vec3(.066,.061,.054),smoothstep(779.,805.,s));
 stone*=.56+noiseFine*.68+stain*.39+grit*.23+tar*.19+aged*.24;
 float repair=max(abs(x-2.6*sin(floor(s/24.)*7.))-.98,abs(mod(s,24.)-14.)-2.8)+grit*.071;
 stone*=.72+.28*smoothstep(-.021,.027+footprint,repair);
 float crack=abs(mod(x+stain*.11+grit*.023,3.79)-1.94);
 stone*=.78+.22*smoothstep(.003,.029+footprint,crack);
 float tracks=abs(mod(x,3.8)-1.9);
 stone*=.91+.09*smoothstep(.05,.47,abs(tracks-.78));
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
 diffuseColor.rgb=stone*(1.-wet*.51);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=.78-.063*tar-.437*wet+.058*grit;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
 float fres=pow(1.-clamp(normalize(cameraPosition-wp).y,0.,1.),5.);
 outgoingLight+=vec3(.009,.015,.024)*fres*(.4+.7*stain);
 if(wet>.01){
 vec4 clip=wetVP*vec4(wp,1.);
 vec2 uv=clip.xy/max(clip.w,.01)*.5+.5;
 vec2 shift=vec2(.008,.028)*vec2(tar+grit*.27-.5,stain+noiseFine*.41+grit*.53-.5);
 vec3 ref=textureLod(puddle,clamp(uv+shift,.001,.999),2.71-2.18*wet).rgb;
 ref=ref/(1.+ref*1.71);
 float grazing=1.-clamp(normalize(cameraPosition-wp).y,0.,1.);
 outgoingLight=mix(outgoingLight,ref,wet*(.065+.25*grazing*grazing)*(.50+.39*stain+.24*grit+.22*trail));
 }
 for(int i=0;i<7;i++){
  vec4 car=fleet[i], dims=fittings[i];
  vec2 delta=wp.xz-car.xy;
  if(dot(delta,delta)>96.||dims.y<=0.)continue;
  vec2 local=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
  float ao=1.-smoothstep(.72,1.56,length(local/(dims.xy*vec2(1.29,1.51))));
  float tyres=1.-smoothstep(.08,.42,length(abs(local)-dims.xy));
  outgoingLight*=1.-.94*max(ao,tyres);
  vec2 plume=vec2(abs(local.x)-dims.z,local.y-dims.y-.92);
  outgoingLight+=vec3(.041,.014,.006)*dims.w*exp(-dot(plume*vec2(3.82,2.66),plume*vec2(3.82,2.66)));
  if(i==0){
    float beam=exp(-pow(abs(abs(local.x)-.83)*.66,2.)-pow(abs(local.y+5.8)*.26,2.));
    outgoingLight+=vec3(.009,.008,.007)*beam;
  }
  outgoingLight+=vec3(.048,.005,.001)*wet*exp(-length((vec2(abs(local.x),local.y)-vec2(.65,2.47))*vec2(4.,1.2)));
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
    const width = quality.value ? 704 : 352;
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
  return { sun: glint.value, road, bay, reflect, mirror, pool, clock, fleet, fittings, light, quality, sky };
}
