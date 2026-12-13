import * as T from 'three';
import { shared } from './optics';

export function ocean(uniforms: Record<string, T.IUniform>) {
  // Overscan preserves texel density when waves sample beyond the viewport.
  const guard = 1.16;
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType });
  const geo = new T.PlaneGeometry(2200, 2400, 1, 1);
  geo.rotateX(-Math.PI * 0.5);
  const surface = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { ...uniforms, mirror: { value: target.texture } },
      vertexShader: `
      varying vec3 pos;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
      fragmentShader:
        shared +
        `
      uniform vec2 screen;
      uniform sampler2D mirror;
      uniform mat4 reflectedPV;
      uniform vec4 craft[6];
      uniform vec4 touch[6];
      uniform vec3 slip[6];
      uniform float boost,velocity;
      varying vec3 pos;
      float sea(vec2 p){
        vec2 shift=vec2(.43*t,.37*t);
        float a=noise(p*.81+shift);
        float b=noise(mat2(.82,-.59,.59,.82)*p*vec2(1.71,3.8)-shift*1.72+a*.47);
        float c=noise(p*vec2(4.3,9.44)+shift*3.1+b*.72);
        return (a*.55+b*.302+c*.151+.045*noise(p*26.-shift*2.7));
      }
      void main(){
        vec3 eye=cameraPosition-pos;
        float range=length(eye);
        vec3 view=normalize(eye);
        vec2 p=pos.xz;
        float wave=sea(p);
        float detail=1.-smoothstep(20.,134.,range);
        float eps=.033+.055*(1.-detail);
        vec2 gradient=(vec2(sea(p+vec2(eps,0)),sea(p+vec2(0,eps)))-wave);
        float white=0., shadow=0., churn=0., turbo=0.;
        float wake=0.;
        for(int i=0;i<6;i++) {
          vec4 c=craft[i];
          vec2 b=p-c.xy;
          vec2 axis=vec2(sin(c.z),cos(c.z));
          float x=abs(dot(b,vec2(axis.y,-axis.x)));
          float z=dot(b,axis);
          float d=length(vec2(x*.85,z*.45));
          shadow+=exp(-.42*d*d)*min(1.,c.w*5.1);
          float width=1.69+max(z-.31,0.)*.263;
          float trail=(.09+.91*slip[i].x)*smoothstep(-2.,1.4,z)*(1.-smoothstep(1.,36.,z))*c.w;
          // A ring stays at the landing point while the hull accelerates away.
          vec4 splash=touch[i];
          if(splash.w>0. && splash.z<1.1 && c.w>0.){
            float front=length(p-splash.xy)-2.08-splash.z*10.+(wave-.5)*1.6;
            float mass=splash.w*(1.-smoothstep(.0,1.1,splash.z));
            white+=mass*(1.9*exp(-abs(front)*2.5)+.78*exp(-abs(front+1.4)*2.));
            wake+=mass*sin(front*2.7)*exp(-abs(front)*.42);
          }
          float dx=x-width+(wave-.5)*(.92+abs(z)*.13);
          float stripe=exp(-abs(dx)*1.95)+.36*exp(-abs(dx+1.23)*1.42);
          white+=trail*stripe;
          churn+=trail*exp(-abs(x-1.42)*.94);
          wake+=trail*sin(dx*4.44)*exp(-abs(dx)*.47);
          if(i==0)turbo=trail*exp(-abs(x-1.65)*2.1)*exp(-.42*max(0.,z-3.))*boost;
        }
        vec3 normal=normalize(vec3(gradient.x+.042*wake,1.,gradient.y-.067*wake));
        vec3 refl=reflect(-view,normal);
        float f=pow(1.-clamp(dot(view,normal),0.,1.),4.);
        vec4 look=reflectedPV*vec4(pos,1.);
        vec2 uv=look.xy/look.w*.5+.5;
        vec2 distortion=(normal.xz*.42+vec2(.036,-.02)*(wave-.5))*(.44+.56*detail);
        // Bound the displacement smoothly inside the overscan on all four edges.
        vec2 delta=distortion*vec2(.64,1.24)/${guard};
        vec2 room=max(vec2(.001),mix(uv,1.-uv,step(vec2(0.),delta))-.003);
        uv+=delta*inversesqrt(1.+(delta/room)*(delta/room));
        vec3 mirrorColor=texture2D(mirror,clamp(uv,.002,.998)).rgb;
        float shininess=clamp(dot(sun,refl),0.,1.);
        vec3 gold=vec3(1.,.53-.29*after,.22+.17*after)*(1.-storm);
        vec3 base=mix(vec3(.006,.048,.066),vec3(.004,.024,.044),storm)*(.61+wave);
        if(course>.5){
          if(course<1.5){
            float bed=.5*noise(p*.066)+.24*noise(p*.146)+.144*wave;
            float caustic=pow(1.-abs(noise(.86*p+3.*wave)*2.-1.),5.);
            base=mix(vec3(.003,.166,.196),vec3(.025,.811,.642),smoothstep(.242,.721,bed))*(.67+wave*.57+.38*caustic);
            gold=vec3(1.,.92,.74);
          }else{
            base=vec3(.004,.046,.109)*(.34+wave)+vec3(.007,.062,.141)*noise(p*.126+t*.046);
            gold=vec3(.224,.81,1.09);
          }
        }
        if(course>4.5){base=vec3(.043,.012,.186)*(.53+wave);gold=vec3(.33,.86,1.42);}
        else if(course>3.5){base=vec3(.027,.255,.261)*(.53+wave);gold=vec3(1.,.72,.51);}
        else if(course>2.5){base=vec3(.077,.021,.036)*(.51+wave);gold=vec3(1.3,.24,.04);}
        vec3 col=mix(base,mirrorColor*vec3(.82,.925,.985),.265+.709*f);
        col+=gold*(pow(shininess,114.)*.39+pow(shininess,924.)*7.);
        col*=1.-min(.96,shadow);
        float bubble=noise(vec2(p.x*7.2,p.y*8.6+t*3.)+wave*3.)+.38*noise(p*22.+t);
        float crest=smoothstep(.55,1.23,bubble+.28*wave);
        col+=vec3(.53,.73,.77)*(.15+crest)*(white*1.6+churn*.52);
        col+=mix(vec3(.013,.58,1.7),vec3(3.2,.69,.01),surge)*turbo*1.73;
        col+=vec3(.45,.65,.77)*.28*smoothstep(.79,.94,wave)*detail;
        gl_FragColor=vec4(mix(col,mistColor(-view),smoothstep(350.,1140.,range)),1.);
      }`,
    }),
  );
  const mirrorCamera = new T.PerspectiveCamera();
  const dir = new T.Vector3(),
    up = new T.Vector3();
  function reflect(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
    camera.updateMatrixWorld();
    surface.position.set(camera.position.x, 0, camera.position.z);
    mirrorCamera.copy(camera);
    // Mirroring up and forward reverses camera right. The main camera's
    // off-axis garage crop must follow it or the left 32% samples one column.
    const projection = mirrorCamera.projectionMatrix;
    projection.elements[0] /= guard;
    projection.elements[5] /= guard;
    projection.elements[8] /= -guard;
    projection.elements[9] /= guard;
    mirrorCamera.projectionMatrixInverse.copy(projection).invert();
    mirrorCamera.position.y *= -1;
    camera.getWorldDirection(dir);
    dir.y *= -1;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    up.y *= -1;
    mirrorCamera.up.copy(up);
    mirrorCamera.lookAt(dir.add(mirrorCamera.position));
    mirrorCamera.updateMatrixWorld();
    uniforms.reflectedPV.value.multiplyMatrices(mirrorCamera.projectionMatrix, mirrorCamera.matrixWorldInverse);
    surface.visible = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, mirrorCamera);
    surface.visible = true;
  }
  return { surface, target, reflect, guard };
}
