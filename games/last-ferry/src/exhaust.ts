import * as T from 'three';
import { clamp, tunnel } from './roads';
import { specs, type Car } from './race';

// One copy of the opaque scene for all the exhausts visible in a frame.
// The copy is in display space. The distortion pass writes it back unchanged
// outside the hot core and never samples the HUD.
export function exhaustFrame() {
  const screen = { value: new T.FramebufferTexture(1, 1) };
  const size = { value: new T.Vector2() };
  let copied = false;
  function capture(renderer: T.WebGLRenderer) {
    if (copied) return;
    renderer.getDrawingBufferSize(size.value);
    const { x, y } = size.value;
    if (screen.value.image.width !== x || screen.value.image.height !== y) {
      screen.value.dispose();
      screen.value = new T.FramebufferTexture(x, y);
      screen.value.magFilter = screen.value.minFilter = T.LinearFilter;
    }
    renderer.copyFramebufferToTexture(screen.value);
    copied = true;
  }
  function attach(body: T.Group, ports: number[][]) {
    const flux = { value: new T.Vector4() };
    const material = new T.ShaderMaterial({
      uniforms: { screen, size, flux },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 local;
   void main(){
    local=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
      fragmentShader: `uniform sampler2D screen; uniform mat4 projectionMatrix,modelViewMatrix;
    uniform vec2 size;
    uniform vec4 flux;
    varying vec3 local;
    void main(){
     vec2 uv=gl_FragCoord.xy/size;
     // Perspective along the pipe axis gives a foreshortened plume from behind.
     vec4 a=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
     vec4 b=projectionMatrix*modelViewMatrix*vec4(0.,0.,1.,1.);
     vec2 axis=(b.xy/b.w-a.xy/a.w)*.5*size;
     vec2 point=(uv-.5-a.xy/a.w*.5)*size;
     float scale=size.y*projectionMatrix[1][1]*.5/a.w;
     float t=clamp(dot(point,axis)/max(1.,dot(axis,axis)),0.,1.);
     float phase=flux.x-17.*t;
     vec2 wobble=vec2(sin(phase*1.34+local.x*5.),cos(phase+local.y*2.));
     float r=length((point-t*axis)/scale+wobble*.019*t)/(.064+.096*t);
     float heat=(1.-smoothstep(.34,1.13,r))*(1.-smoothstep(.21,1.,t));
     vec2 shift=wobble*(.0017*heat*flux.y*flux.w);
     vec3 scene=texture2D(screen,uv+shift).rgb;
     float fire=exp(-r*r*2.1-t*(8.-flux.z*5.))*flux.y;
     vec3 color=mix(vec3(.31,.42,.65),vec3(1.,.46,.15),smoothstep(.03,.37,t));
     gl_FragColor=vec4(scene+color*fire*(.58+flux.z),max(heat,fire));
    }`,
    });
    const jets = ports.map(([x, y, z]) => {
      const g = new T.BoxGeometry(0.38, 0.38, 1).translate(0, 0, 0.5);
      const m = new T.Mesh(g, material);
      m.position.set(x, y, z);
      m.renderOrder = 10;
      m.onBeforeRender = capture;
      body.add(m);
      return m;
    });
    return (q: Car, time: number, reduced: boolean, distance: number) => {
      const flash = clamp(1 - (2.45 - q.boost) / 0.16) ** 2;
      const pulse = reduced ? 0 : Math.sin(time * 51 + q.id) * 0.113 + Math.sin(time * 37) * 0.091;
      const power =
        q.boost && !q.brake && distance < 64
          ? clamp(q.boost * 7) *
            (0.13 + 0.63 * q.load + flash * 0.75 + pulse) *
            (q.shift || q.rpm > specs[q.model].limit * 0.99 ? 0.26 : 1)
          : 0;
      const hot = power * (0.85 + 0.67 * tunnel(q.road)) * (reduced ? 0.51 : 1);
      flux.value.set(reduced ? 0 : time * 25, hot, flash, reduced ? 0 : 1);
      for (const m of jets) {
        m.visible = hot > 0.015;
        m.scale.z = 0.21 + 0.49 * hot;
      }
      return hot;
    };
  }
  return {
    attach,
    begin() {
      copied = false;
    },
    dispose() {
      screen.value.dispose();
    },
  };
}
