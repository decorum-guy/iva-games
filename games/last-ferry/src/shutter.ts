import * as T from 'three';

// Short radial exposure confined to the peripheral scenery. The instruments
// are drawn separately, and the car and the approach to the turn stay sharp.
export function shutter(scene: T.Scene) {
  const speed = { value: 0 };
  const source = { value: new T.FramebufferTexture(1, 1) };
  const size = new T.Vector2();
  const material = new T.ShaderMaterial({
    uniforms: { speed, source },
    depthWrite: false,
    depthTest: false,
    transparent: true,
    vertexShader: `varying vec2 v;
   void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 v;uniform sampler2D source;uniform float speed;
   void main(){
    vec2 ray=v-vec2(.5,.68);
    float edge=smoothstep(.28,.55,length(ray*vec2(1.,.57)));
    if(edge<.012)discard;
    vec2 stepUV=ray*edge*speed*.00275;
    vec3 sum=texture2D(source,v).rgb*2.;
    for(int j=1;j<=3;j++){
      sum+=texture2D(source,v+stepUV*float(j)).rgb;
      sum+=texture2D(source,v-stepUV*float(j)).rgb;
    }
    gl_FragColor=vec4(sum*.125,1.);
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
    quad.visible = speed.value > 0;
  };
}
