import * as T from 'three';

// Recessed windows share one material. Project the eye ray into the room
// behind each pane, so reveals, curtains and blinds slide at different rates.
export function glazing() {
  const glass = new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.16 });
  const outside = { value: null as T.Texture | null };
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.street = outside;
    shader.vertexShader =
      'varying vec3 inRoom;varying vec3 pane; varying float variant;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 centre=instanceMatrix[3].xyz;
      vec3 view=cameraPosition-centre;
      vec3 horizontal=normalize(instanceMatrix[0].xyz);
      vec3 along=normalize(instanceMatrix[2].xyz);
      inRoom=vec3(dot(view,along),view.y,dot(view,horizontal));
      pane=position.zyx;
      if(length(instanceMatrix[0].xyz)>length(instanceMatrix[2].xyz)){
        pane=position.xyz;
        inRoom=inRoom.zyx;
      }
      variant=fract(sin(dot(centre,vec3(.715,7.3,1.74)))*143.76);
    `,
      );
    shader.fragmentShader =
      'uniform samplerCube street;varying vec3 inRoom; varying vec3 pane; varying float variant;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye=normalize(vViewPosition);
      vec2 slope=inRoom.xy/max(.8,abs(inRoom.z));
      vec2 rear=pane.xy-slope*.63;
      float wall=smoothstep(.43,.47,max(abs(rear.x),abs(rear.y)));
      float blind=step(.71,variant)*smoothstep(.0,.016,pane.y-variant*2.+1.67);
      float curtain=smoothstep(.29,.32,abs(pane.x-.065*slope.x))*step(variant,.55);
      float fold=.84+.16*cos(103.*pane.x-6.*slope.x);
      vec3 room=diffuseColor.rgb*(.2+.29*wall+.43*variant);
      room=mix(room,vec3(.32,.26,.185)*fold,curtain*.73);
      room=mix(room,vec3(.28,.24,.195)*(.8+.2*sin(pane.y*149.)),blind);
      vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
      vec3 local=textureLod(street,ray,1.17).rgb;
      float fresnel=.14+.55*pow(1.-abs(dot(normal,eye)),3.);
      float bevel=smoothstep(.46,.48,max(abs(pane.x),abs(pane.y)));
      outgoingLight=mix(.22*outgoingLight+room,local/(1.+local),fresnel)*(1.-.71*bevel);
      #include <opaque_fragment>
    `,
      );
  };
  return { glass, outside };
}
