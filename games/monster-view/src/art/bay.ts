import { Group, PlaneGeometry, ShaderMaterial } from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'

export const tide = -0.415
// Screen reflections run at a lower resolution than the board. Distortion
// lives in world space so the swell stays attached to the piers on zoom.
const shader = {
  name: 'Turquoise harbour',
  uniforms: {
    tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null },
    mvTime: { value: 0 }, sunset: { value: 0 }, reflection: { value: 1 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vReflect;
    varying vec3 vIsland;
    void main() {
      vIsland = (modelMatrix * vec4(position,1.)).xyz;
      vReflect = textureMatrix * vec4(position,1.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: `
    uniform float mvTime;
    uniform float sunset;
    uniform float reflection;
    uniform sampler2D tDiffuse;
    varying vec4 vReflect;
    varying vec3 vIsland;
    float grain(vec2 p) {
      vec3 a = fract(p.xyx * vec3(0.103, 0.097, 0.113));
      a += dot(a, a.yzx + 33.3);
      return fract((a.x + a.y)*a.z);
    }
    float wash(vec2 p) {
      vec2 f = fract(p);
      vec2 c = floor(p);
      vec2 h = f*f*(3.-2.*f);
      return mix(mix(grain(c),grain(c+vec2(1,0)),h.x),
                 mix(grain(c+vec2(0,1)),grain(c+vec2(1,1)),h.x),h.y);
    }
    void main() {
      float t = mvTime;
      vec2 p = vIsland.xz;
      vec2 q = abs(p) - vec2(2.612);
      float land = length(max(q,0.)) + min(max(q.x,q.y),0.) - .17;
      vec2 sea = mat2(.829,.559,-.559,.829)*p;
      float w1 = wash(sea*vec2(1.12,3.9) + vec2(.155,-.33)*t);
      float w2 = wash(sea*vec2(2.84,12.2)+vec2(-.21,.52)*t + w1*.65);
      float slow = wash(p*.58+vec2(.075,.134)*t);
      float crest = w1*.43 + w2*.57;
      float ring = land + .15*w1 + .132*w2 + .038*sin(1.9*t+2.*p.x-.88*p.y);
      vec3 deep = vec3(.009,.243,.39);
      vec3 mint = vec3(.065,.727,.574);
      vec3 base = mix(mint,deep, smoothstep(.042,6.6,land + 1.67*slow));
      base *= .93 + .23*(w1-.5) + .075*(w2-.47) + .083*(slow-.44);
      vec2 uv = vReflect.xy / vReflect.w + vec2(.026*(w2-.5),.035*(w1-.5)+.01*(w2-.5));
      vec3 mirror = texture2D(tDiffuse, clamp(uv,.001,.999)).rgb;
      float edge = 1.-smoothstep(.0,.79,land);
      base = mix(base,vec3(.015,.22,.266),.51*edge);
      base = mix(base,mirror, reflection * (.10 + .14*edge + .042*(w2-.6)));
      float fleck = smoothstep(.741,.889,crest) * (.65 + .35*w1);
      float shore = (1.-smoothstep(.006,.04,abs(ring-.224))) * (.25 + w2*.42);
      shore += (1.-smoothstep(.006,.025,abs(ring-.427))) * smoothstep(.38,.72,w1)*.52;
      float light = .088*smoothstep(.54,.87,crest) + fleck*.4 + shore;
      vec3 dusk = mix(vec3(.134,.258,.36),vec3(.326,.549,.555),1.-smoothstep(.05,3.,land));
      base = mix(base,dusk,sunset*.74);
      gl_FragColor = vec4(mix(base, mix(vec3(.94,1.,.884), vec3(1.,.717,.391), sunset), clamp(light,0.,1.)),1.);
      #include <colorspace_fragment>
    }`,
}

export function harbour(parent: Group, fallback: boolean) {
  const water = new Reflector(new PlaneGeometry(160, 160), {
    textureWidth: fallback ? 2 : 672, textureHeight: fallback ? 2 : 400,
    clipBias: 0.0025, multisample: 0, shader,
  })
  water.name = 'Sea'
  water.rotation.x = -Math.PI / 2
  water.position.y = tide
  const uniforms = (water.material as ShaderMaterial).uniforms
  const render = water.onBeforeRender
  let next = 0, stamp = 0, change = true
  water.onBeforeRender = function (...args) {
    if (fallback || !(change || stamp >= next)) return
    change = false
    next = stamp + 112
    render.apply(water, args)
  }
  if (fallback) uniforms.reflection.value = 0
  parent.add(water)
  return {
    draw(ms: number, evening: number, cameraMoved: boolean) {
      stamp = ms
      change = cameraMoved
      uniforms.mvTime.value = ms / 1000
      uniforms.sunset.value = evening
    },
    dispose() { water.dispose() },
  }
}
