import * as T from 'three';

// A cut along bedding planes, with a fractured shoulder and an eroded foot.
// The same rock is turned and embedded at different angles along the cut.
export function outcrop() {
  const pos: number[] = [],
    indices: number[] = [];
  const section = [
    [-1, -0.33],
    [-0.79, -0.82],
    [-0.25, -1],
    [0.49, -0.86],
    [0.94, -0.54],
    [1, 0.38],
    [0.55, 0.89],
    [-0.21, 1],
    [-0.92, 0.66],
  ];
  const levels = [
    [-1, 0.78],
    [-0.6, 1],
    [-0.17, 0.94],
    [0.17, 0.88],
    [0.54, 0.83],
    [0.78, 0.71],
    [0.94, 0.39],
    [1, 0],
  ];
  for (const [j, [y, w]] of levels.entries()) {
    for (const [i, [x, z]] of section.entries()) {
      const noise = Math.sin(i * 157 + j * 87.4);
      pos.push(
        x * w * (1 + 0.13 * noise) + 0.11 * y,
        y + (0.112 * x - 0.082 * z + noise * 0.069) * w,
        z * w * (1 + 0.1 * Math.cos(8 * i + 2 * j)),
      );
      const b = section.length,
        n = j * b + i,
        m = j * b + ((i + 1) % b);
      if (j) indices.push(n - b, n, m, m, m - b, n - b);
    }
  }
  const rock = new T.BufferGeometry();
  rock.setIndex(indices);
  rock.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const flat = rock.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

// Project in metres on all three axes. Rock size never stretches the grain.
export function shale(layers: T.Texture) {
  const stone = new T.MeshStandardMaterial({ roughness: 0.89, side: T.DoubleSide });
  stone.onBeforeCompile = (shader) => {
    shader.uniforms.strata = { value: layers };
    shader.vertexShader =
      'varying vec3 cliff;varying vec2 base;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    cliff=(instanceMatrix*vec4(position,1.)).xyz;
    base=vec2(position.y,fract(instanceMatrix[3].x*.718));
   `,
      );
    shader.fragmentShader =
      `
   uniform sampler2D strata;
   varying vec3 cliff;varying vec2 base;
   vec3 sampleStone(vec3 p,vec3 w){
     return texture2D(strata,p.zy).rgb*w.x+texture2D(strata,p.xz).rgb*w.y+texture2D(strata,p.xy).rgb*w.z;
   }
   ` +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
     vec3 axis=inverseTransformDirection(normal,viewMatrix);
     vec3 weights=pow(abs(axis),vec3(5.));
     weights/=max(.001,dot(weights,vec3(1.)));
     vec3 p=cliff;
     p.y+=.18*p.x-.076*p.z;
     float block=sampleStone(p/13.,weights).g;
     float chip=sampleStone(p/3.45+block*.043,weights).g;
     float sand=sampleStone(p/.84,weights).g;
     float fissure=1.-smoothstep(.14,.34,chip*.84+block*.16);
     float joint=abs(fract(p.y*.81+.36*block+.12*chip)-.5);
     float seam=1.-smoothstep(.012,.074+fwidth(joint),joint);
     float fracture=abs(fract(.63*(p.x+p.z)+block*.97+.24*chip+.16*p.y)-.5);
     float broken=1.-smoothstep(.0,.072+fwidth(fracture),fracture);
     float cleft=broken*smoothstep(.06,.38,seam+chip*.35);
     fissure=max(fissure,cleft*.87);
     float lo=smoothstep(.21,.79,block*.47+chip*.37+sand*.16);
     float moss=smoothstep(.66,.91,axis.y*.17+block*.58+chip*.3+.074*base.y);
     float dry=smoothstep(-.34,.36,base.x+.5*(block-.57));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.064,.022),moss*.73);
     diffuseColor.rgb*= (.14+.72*lo+.31*sand)*(1.-fissure*.69)*(.28+.72*dry)*(1.-.38*seam);
     roughnessFactor=mix(.44,.86,dry);
     vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
     float height=.021*block+.013*chip+.004*sand-.022*fissure-.032*seam;
     vec3 r1=cross(dy,normal),r2=cross(normal,dx);
     float det=dot(dx,r1);
     vec3 slope=(dFdx(height)*r1+dFdy(height)*r2)*sign(det);
     normal=normalize(normal-slope/max(.000001,abs(det)));
   `,
      );
  };
  stone.addEventListener('dispose', () => layers.dispose());
  return stone;
}
