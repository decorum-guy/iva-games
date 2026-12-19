import * as T from 'three';
import { city, HALF, offset, water } from './roads';

export function surface(scene: T.Scene) {
  const clock = { value: 0 },
    quality = { value: 1 },
    light = { value: 1 };
  const glint = { value: new T.Vector3(0.78, 0.18, -0.57).normalize() };
  const car = { value: new T.Vector4() };
  const mirror = new T.WebGLRenderTarget(640, 360, { type: T.HalfFloatType });
  const size = { value: new T.Vector2(1, 1) };
  const uniforms = { clock, quality, glint, car, size, reflection: { value: mirror.texture }, art: light };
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
 vec3 col=mix(vec3(1.,.59,.34),vec3(.125,.29,.46),smoothstep(.02,.46,h));
 col=mix(col,vec3(.027,.117,.23),smoothstep(.38,.95,h));
 float clouds=.5+.23*sin(18.*dir.x+4.*sin(8.*dir.z)+h*74.)+.22*sin(h*125.+dir.x*4.)+.12*sin(h*210.+dir.x*31.);
 col+=smoothstep(.56,.86,clouds)*.14*vec3(1.,.66,.46)*smoothstep(.04,.15,h);
 col+=vec3(1.,.54,.2)*(.091/(d+.032)+2.*(1.-smoothstep(.026,.03,d)));
 gl_FragColor=vec4(mix(vec3(.52,.67,.78),col,art),1.);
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
      fragmentShader: `uniform sampler2D reflection;uniform vec2 size;uniform float clock,quality;uniform vec3 glint;
 varying vec3 world;
 void main(){
 vec2 p=world.xz;
 vec3 eye=normalize(cameraPosition-world);
 float ripple=sin(p.x*1.8+clock+sin(p.y*3.))*.4+sin(p.y*5.8+clock*2.+sin(p.x*4.))*.24+sin(p.x*8.+p.y*9.-clock*3.)*.12;
 ripple*=1.-.89*smoothstep(38.,240.,length(cameraPosition-world));
 vec2 uv=gl_FragCoord.xy/size;
 vec3 r=texture2D(reflection,vec2(uv.x,1.-uv.y)+vec2(ripple*.006,ripple*.031)).rgb;
 float shine=pow(max(0.,dot(reflect(-eye,normalize(vec3(.135*ripple,1.,.15*ripple))),glint)),120.);
 vec3 ocean=mix(vec3(.018,.094,.125),vec3(.27,.4,.46),pow(1.-eye.y,4.));
 vec3 col=mix(ocean,r,.74*quality)+vec3(1.,.62,.25)*shine;
 col+=.09*max(0.,ripple)+.15*max(0.,ripple+sin(p.x+clock*4.))*exp(-length((p-vec2(25.,-324.))*vec2(.09,.045)));
 gl_FragColor=vec4(col,1.);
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
          info.push(p.s, d, HALF - Math.abs(d), water(p, d));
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
 uniform sampler2D reflection;uniform vec2 size;uniform vec4 car;uniform float quality;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float grain(vec2 uv){vec2 f=fract(uv);f=f*f*(3.-2.*f);vec2 a=floor(uv);return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);}
 ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 float s=lane.x,x=lane.y,edge=lane.z;
 float distanceEye=length(cameraPosition-wp);
 float noiseFine=(grain(lane.yx*49.)-.5)*(1.-smoothstep(6.,24.,distanceEye));
 float stain=grain(lane.yx*vec2(.78,.16));
 float wet=clamp(lane.w*(.56+.74*stain)+.145*stain,0.,1.);
 vec3 stone=mix(vec3(.096,.111,.137),vec3(.258,.235,.198),smoothstep(779.,805.,s));
 stone*=.79+noiseFine*.41+stain*.36+grain(lane.yx*4.)*.07;
 if(s>798.||lane.w>.2)stone*=.76+.24*smoothstep(.0,.043,min(abs(mod(x,3.6)-.9),abs(mod(s,5.)-2.5)));
 float aa=min(.09,fwidth(edge)*.78+.007);
 float line=1.-smoothstep(.076-aa,.076+aa,abs(edge-.62));
 float dash=(1.-smoothstep(.065-aa,.065+aa,abs(x)))*(1.-smoothstep(2.9,3.1,mod(s,8.)));
 
 vec3 ink=mix(vec3(.98,.67,.28),vec3(.85,.86,.76),step(1.,edge));
 stone=mix(stone,ink,max(line,dash)*(.82+.12*noiseFine));
 if(edge<.24)stone=mix(vec3(.75,.65,.47),vec3(.26,.135,.07),step(1.,mod(s,2.)));
 if(abs(s-210.)<.055||abs(s-490.)<.055||abs(s-797.)<.055||abs(s-982.)<.055)stone=vec3(.045);
 diffuseColor.rgb=stone*(1.-wet*.51);
 `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=.85-.51*wet;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
 vec2 uv=gl_FragCoord.xy/size;
 vec3 ref=texture2D(reflection,vec2(uv.x,1.-uv.y)+vec2(.003,.014)*(stain+noiseFine-.55)).rgb;
 outgoingLight/=1.+.39*max(vec3(0.),outgoingLight-.35);
 outgoingLight=mix(outgoingLight,ref,quality*wet*.48);
 vec2 delta=wp.xz-car.xy;
 vec2 local=vec2(dot(delta,car.zw),dot(delta,vec2(-car.w,car.z)));
 float ao=1.-smoothstep(.52,1.49,length(local/vec2(1.38,2.82)));
 float tyres=1.-smoothstep(.11,.41,length(abs(local)-vec2(.8,1.31)));
 outgoingLight*=1.-.92*max(ao,tyres);

 float beam=exp(-pow(abs(abs(local.x)-.83)*.78,2.)-pow(abs(local.y+5.2)*.29,2.));
 outgoingLight+=vec3(.23,.174,.102)*beam;

 outgoingLight+=vec3(.26,.012,.001)*wet*exp(-length((vec2(abs(local.x),local.y)-vec2(.65,2.47))*vec2(4.,1.2)));
 #include <opaque_fragment>`,
        );
  };
  const cam = new T.PerspectiveCamera(),
    aim = new T.Vector3();
  function reflect(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, h: number) {
    renderer.getDrawingBufferSize(size.value);
    sky.position.copy(camera.position);
    bay.position.set(camera.position.x, 0, camera.position.z);
    if (!quality.value) return;
    cam.copy(camera);
    camera.getWorldDirection(aim).add(camera.position);
    cam.position.y = 2 * h - camera.position.y;
    aim.y = 2 * h - aim.y;
    cam.lookAt(aim);
    bay.visible = road.visible = false;
    renderer.setRenderTarget(mirror);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    bay.visible = road.visible = true;
  }
  return { road, bay, reflect, mirror, clock, car, light, quality, sky };
}
