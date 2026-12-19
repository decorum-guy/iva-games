import * as T from 'three';

// A strip of glazing may span several apartments. Keep each curtain and
// interior fixed to its bay, including in the reflection and shadow views.
export function glazing() {
  const glass = new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.16 });
  const outside = { value: null as T.Texture | null };
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.street = outside;
    const varying = 'varying vec3 inRoom; varying vec2 pane; varying vec3 building;\n';
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 centre=instanceMatrix[3].xyz;
      vec3 sight=cameraPosition-centre;
      vec3 right=instanceMatrix[0].xyz;
      vec3 along=instanceMatrix[2].xyz;
      bool endWall=length(right)>length(along);
      float width=max(length(right),length(along));
      float bays=max(1.,floor(width/2.76+.5));
      inRoom=vec3(dot(sight,normalize(along)),sight.y,dot(sight,normalize(right)));
      if(endWall)inRoom=inRoom.zyx;
      pane=vec2(((endWall?position.x:position.z)+.5)*bays,position.y);
      building=vec3(fract(sin(dot(centre,vec3(.715,7.3,1.74)))*143.76),width/bays,length(instanceMatrix[1].xyz));
    `,
      );
    shader.fragmentShader =
      'uniform samplerCube street;\n' +
      varying +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=normalize(vViewPosition);
      vec2 uv=vec2(fract(pane.x)-.5,pane.y);
      float variant=fract(building.x+.618*floor(pane.x));
      vec2 slope=inRoom.xy/max(.82,abs(inRoom.z))/building.yz;
      vec2 rear=uv-slope*1.76;
      float wall=smoothstep(.43,.48,max(abs(rear.x),abs(rear.y)));
      float roll=smoothstep(.0,.018,uv.y-.44+fract(variant*5.31)*.72);
      float blind=step(.73,variant)*roll;
      float curtain=smoothstep(.29,.32,abs(uv.x-.081*slope.x))*step(variant,.61);
      vec2 footprint=fwidth(pane);
      float fold=.79+.16*cos(89.*uv.x-6.*slope.x)*(1.-smoothstep(.013,.06,footprint.x));
      float slat=.81+.18*sin(137.*uv.y)*(1.-smoothstep(.009,.045,footprint.y));
      float trim=1.-smoothstep(.46,.51,max(abs(uv.x),abs(uv.y)));
      float lamp=step(.86,fract(variant*7.77))*smoothstep(-.24,.19,uv.y);
      vec3 room=diffuseColor.rgb*(.25+.34*wall+.44*variant);
      room+=vec3(.31,.142,.043)*lamp*(1.-wall*.68);
      room=mix(room,vec3(.196,.156,.118)*fold,curtain*.78);
      room=mix(room,vec3(.19,.168,.135)*slat,blind);
      vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      ray.xz+=.012*(variant-.5)+.004*uv;
      vec3 local=textureLod(street,ray,1.22).rgb;
      float fresnel=.196+.47*pow(1.-abs(dot(normal,eye)),3.);
      float sill=.66+.34*smoothstep(-.5,-.29,uv.y);
      outgoingLight=mix(.13*outgoingLight+room,local/(1.+local),fresnel)*(.32+.68*trim)*sill;
      #include <opaque_fragment>
    `,
      );
  };
  return { glass, outside };
}
