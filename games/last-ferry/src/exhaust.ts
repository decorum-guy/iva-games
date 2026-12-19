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
      vertexShader: `
   void main(){
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
      fragmentShader: `uniform sampler2D screen; uniform mat4 projectionMatrix,modelViewMatrix;
    uniform vec2 size;
    uniform vec4 flux;

    void main(){
     vec2 uv=gl_FragCoord.xy/size;
     // Perspective along the pipe axis gives a foreshortened plume from behind.
     vec4 a=projectionMatrix*modelViewMatrix*vec4(0.,0.,0.,1.);
     vec4 b=projectionMatrix*modelViewMatrix*vec4(0.,0.,1.,1.);
     vec2 axis=(b.xy/b.w-a.xy/a.w)*.5*size;
     vec2 point=(uv-.5-a.xy/a.w*.5)*size;
     float scale=size.y*projectionMatrix[1][1]*.5/a.w;
     float t=clamp(dot(point,axis)/max(1.,dot(axis,axis)),0.,1.);
     // Flow advances along the axis. The different port phases are
     // attached to the car so the two outlets never become mirrored beams.
     float seed=modelViewMatrix[3].x*1.81;
     float phase=flux.x-15.*t+seed;
     vec2 offset=(point-axis*t)/scale;
     float pulse=sin(phase*1.27+offset.y*47.)*.52+sin(phase*.67+offset.x*38.)*.48;
     vec2 wobble=vec2(pulse,cos(phase+offset.x*29.));
     vec2 jet=offset+wobble*t*(.011+.016*t)*flux.w;
     float radius=(.055+.064*t)*(1.+(.05+.21*t)*pulse*flux.w);
     float r=length(jet)/radius;
     float heat=(1.-smoothstep(.41,1.46,r))*(1.-smoothstep(.06,1.,t));
     vec2 shift=wobble*heat*flux.y*flux.w*vec2(.0013,.0021);
     vec3 scene=texture2D(screen,clamp(uv+shift,vec2(0.),vec2(1.))).rgb;
     float core=exp(-r*r*2.7-t*9.3);
     float shell=exp(-pow(abs(r-.47)*2.22,2.)-t*3.4);
     float taper=1.-smoothstep(.17+.18*flux.z,.71+.22*flux.z,t);
     float lick=exp(-r*r*1.24)*(1.+pulse*.42)*taper;
     vec3 hot=vec3(.39,.55,1.)*core+vec3(.21,.17,.45)*shell;
     vec3 tip=mix(vec3(.37,.45,.87),vec3(1.,.51,.19),smoothstep(.03,.41,t));
     vec3 flame=flux.y*(hot*.83+tip*lick*(.29+.29*flux.z));
     gl_FragColor=vec4(scene+flame,clamp(heat+flux.y*core*.34,0.,1.));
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
      const onset = clamp(1 - (2.45 - q.boost) / 0.133) ** 2;
      const shift = q.shift ? clamp(1 - Math.abs(q.shift - 0.134) * 27) : 0;
      const flash = Math.max(onset, 0.55 * shift);
      const pulse = reduced ? 0 : Math.sin(time * 51 + q.id) * 0.113 + Math.sin(time * 37) * 0.091;
      const power =
        q.boost && !q.brake && distance < 64
          ? clamp(q.boost * 7) *
            (0.14 + 0.54 * q.load + flash * 0.53 + pulse) *
            (q.shift ? 0.24 + shift * 0.77 : q.rpm > specs[q.model].limit * 0.99 ? 0.26 : 1)
          : 0;
      const hot = power * (0.85 + 0.67 * tunnel(q.road)) * (reduced ? 0.51 : 1);
      flux.value.set(reduced ? 0 : time * 25, hot, flash, reduced ? 0 : 1);
      for (const m of jets) {
        m.visible = hot > 0.015;
        m.scale.z = 0.19 + 0.34 * hot;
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
