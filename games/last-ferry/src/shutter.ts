import * as T from 'three';

// Short radial exposure for the periphery, with a stationary optical
// response for the centre. Work in display space before the separate HUD.
export function shutter(scene: T.Scene) {
  const speed = { value: 0 };
  const source = { value: new T.FramebufferTexture(1, 1) };
  const size = new T.Vector2();
  const material = new T.ShaderMaterial({
    uniforms: { speed, source, resolution: { value: size } },
    depthWrite: false,
    depthTest: false,
    transparent: true,
    vertexShader: `varying vec2 v;
   void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v;uniform sampler2D source;uniform float speed;uniform vec2 resolution;
    vec3 shine(vec3 p){
      vec3 hot=max(vec3(.0),p-.565);
      return hot*hot;
    }
    void main(){
      vec2 ray=v-vec2(.5,.67);
      float edge=smoothstep(.23,.59,length(ray*vec2(1.,.63)));
      vec2 stepUV=ray*edge*speed*.00335;
      vec2 pixel=1./resolution;
      vec3 c=texture2D(source,v).rgb;
      vec3 sum=c*2.;
      for(int j=1;j<=3;j++){
        sum+=texture2D(source,v+stepUV*float(j)).rgb;
        sum+=texture2D(source,v-stepUV*float(j)).rgb;
      }
      vec3 film=sum*.125;
      vec3 halo=vec3(0.);
      vec3 neighbours=vec3(0.);
      vec2 d=vec2(.98,.19);
      float radius=clamp(resolution.y/720.,.76,1.81);
      for(int i=0;i<6;i++){
        vec3 nearTap=texture2D(source,v+d*pixel*radius*.93).rgb;
        neighbours+=nearTap;
        halo+=shine(nearTap)+shine(texture2D(source,v+pixel*d*(radius*3.71)).rgb)*.73;
        d=mat2(.5,.866025,-.866025,.5)*d;
      }
      float soft=smoothstep(.14,.43,length(c-neighbours/6.));
      film=mix(film,neighbours/6.,(.064+.139*soft)*(1.-edge*speed));
      vec2 axis=v-.5;
      float falloff=1.-.485*dot(axis,axis);
      vec3 linear=film*film;
      float luma=dot(linear,vec3(.213,.715,.072));
      // Scatter highlights into the darker adjacent pixels. Preserve black
      // detail at the tyre contacts, and saturation in the brake lamps.
      linear+=halo*.069*(1.-smoothstep(.04,.77,luma));
      linear=mix(vec3(luma),linear,.947);
      vec3 base=sqrt(max(linear,vec3(.0)))*falloff;
      base+=.043*base*(1.-base)+vec3(.012,.014,.017)*(1.-base);
      gl_FragColor=vec4(base,1.);
    }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  quad.renderOrder = 30;
  quad.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size);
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
    speed.value = T.MathUtils.smoothstep(v, 9, 61);
    quad.visible = v >= 0;
  };
}
