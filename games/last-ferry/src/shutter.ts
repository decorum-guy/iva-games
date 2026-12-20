import * as T from 'three';

// Short radial exposure for the periphery, with a stationary optical
// response for the centre. Work in display space before the separate HUD.
export function shutter(scene: T.Scene, camera: T.PerspectiveCamera, sun: T.Vector3, phone = false) {
  const speed = { value: 0 };
  const source = { value: new T.FramebufferTexture(1, 1) };
  const size = new T.Vector2();
  const solar = new T.Vector3();
  const material = new T.ShaderMaterial({
    defines: { BLUR_STEPS: phone ? 3 : 5, HALO_STEPS: phone ? 4 : 6 },
    uniforms: { speed, source, solar: { value: solar }, resolution: { value: size } },
    depthWrite: false,
    depthTest: false,
    transparent: true,
    vertexShader: `varying vec2 v;
   void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v;uniform sampler2D source;uniform float speed;uniform vec2 resolution;
    uniform vec3 solar;
    vec3 shine(vec3 p){
      vec3 hot=max(vec3(.0),p-.565);
      return hot*hot;
    }
    void main(){
      vec2 ray=v-vec2(.5,.67);
      // Stretch the sharp core on narrow screens so the player car
      // stays in focus. The instrument layer is drawn separately.
      float aspect=resolution.x/resolution.y;
      float radiusX=mix(.73,1.,smoothstep(.6,1.52,aspect));
      float side=smoothstep(.18,.535,abs(ray.x)*radiusX);
      float corner=smoothstep(.37,.84,length(ray*vec2(radiusX,.86)));
      float edge=max(side,.73*corner);
      vec2 stepUV=ray*edge*speed*.0055;
      vec2 pixel=1./resolution;
      vec3 c=texture2D(source,v).rgb;
      vec3 sum=c*2.;
      // Do not resample the centre of the frame for zero motion.
      if(edge*speed>.001){
        for(int j=1;j<=BLUR_STEPS;j++){
          sum+=texture2D(source,v+stepUV*(float(j)*3./float(BLUR_STEPS))).rgb;
          sum+=texture2D(source,v-stepUV*(float(j)*3./float(BLUR_STEPS))).rgb;
        }
        sum/=float(2*BLUR_STEPS+2);
      }else sum=c;
      vec3 film=sum;
      vec3 halo=vec3(0.);
      vec3 neighbours=vec3(0.);
      vec2 d=vec2(.98,.19);
      float radius=clamp(resolution.y/720.,.76,1.81);
      for(int i=0;i<HALO_STEPS;i++){
        vec3 nearTap=texture2D(source,v+d*pixel*radius*.93).rgb;
        neighbours+=nearTap;
        halo+=shine(nearTap)+shine(texture2D(source,v+pixel*d*(radius*3.71)).rgb)*.73;
        #if HALO_STEPS == 4
        d=vec2(-d.y,d.x);
        #else
        d=mat2(.5,.866025,-.866025,.5)*d;
        #endif
      }
      neighbours/=float(HALO_STEPS);
      halo*=6./float(HALO_STEPS);
      float soft=smoothstep(.14,.43,length(c-neighbours));
      film=mix(film,neighbours,(.064+.139*soft)*(1.-edge*speed));
      vec2 axis=v-.5;
      float falloff=1.-.485*dot(axis,axis);
      vec3 linear=film*film;
      float luma=dot(linear,vec3(.213,.715,.072));
      // Scatter highlights into the darker adjacent pixels. Preserve black
      // detail at the tyre contacts, and saturation in the brake lamps.
      linear+=halo*.069*(1.-smoothstep(.04,.77,luma));
      linear=mix(vec3(luma),linear,.965);
      vec3 base=sqrt(max(linear,vec3(.0)))*falloff;
      // Keep the black toe soft and give the shoulder more headroom
      // for bright reflections against a cool, shaded surface.
      base+=.31*base*(1.-base)*(base-.37);
      base+=vec3(.009,.013,.018)*(1.-base);
      base*=vec3(1.014,1.,.991);
      // Veiling glare only where the actual sun is visible in the
      // resolved image. Branches, tunnel walls and ridges are occluders.
      if(solar.z>0.){
        vec2 delta=solar.xy-v;
        float reach=length(delta*vec2(resolution.x/resolution.y,1.));
        if(reach<.66){
          vec2 stride=radius*pixel*4.;
          float gate=0.;
          for(int i=0;i<7;i++){
            vec3 centre=texture2D(source,solar.xy+d*stride).rgb;
            gate+=smoothstep(.81,.985,dot(centre,vec3(.36,.51,.13)));
            d=mat2(.62349,.78183,-.78183,.62349)*d;
          }
          float veil=.051/(.061+reach)*(1.-smoothstep(.16,.66,reach));
          base+=vec3(1.,.626,.31)*(1.-base)*veil*gate*.142857*solar.z;
        }
      }
      gl_FragColor=vec4(base,1.);
    }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  quad.renderOrder = 30;
  quad.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size);
    solar.copy(sun).transformDirection(camera.matrixWorldInverse);
    if (solar.z < -0.28) {
      solar.applyMatrix4(camera.projectionMatrix).multiplyScalar(0.5).addScalar(0.5);
      const edge = Math.min(solar.x, solar.y, 1 - solar.x, 1 - solar.y);
      solar.z = T.MathUtils.smoothstep(edge, 0.012, 0.07);
    } else solar.z = 0;
    if (source.value.image.width !== size.x || source.value.image.height !== size.y) {
      source.value.dispose();
      source.value = new T.FramebufferTexture(size.x, size.y);
      source.value.minFilter = source.value.magFilter = T.LinearFilter;
    }
    renderer.copyFramebufferToTexture(source.value);
  };
  scene.add(quad);
  material.addEventListener('dispose', () => source.value.dispose());
  return (v: number) => {
    speed.value = T.MathUtils.smoothstep(v, 7, 81);
    quad.visible = v >= 0;
  };
}
