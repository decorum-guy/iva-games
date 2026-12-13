// All passes use the same artist-tuned display RGB palette. Reflection targets
// use NoColorSpace so that their values round-trip without a second transfer.
export const vertex = /* glsl */ `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position,1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }`;

const noise = /* glsl */ `
  uniform sampler2D grain;
  uniform float t, season;
  float n(vec2 p) { return texture2D(grain, p/256.).r; }
  float fbm(vec2 p) {
    float a = .5;
    float f = 0.;
    for(int i=0;i<6;i++) {
      f += n(p)*a;
      p = mat2(1.61,1.22,-1.22,1.61)*p + 13.31;
      a *= .51;
    }
    return f;
  }
  float sq(float x) {return x*x;}
  float noiseHash(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }
  vec3 palette(vec3 a,vec3 b,vec3 c) {
    return mix(mix(a,b,smoothstep(.04,.96,season)), c,smoothstep(1.04,1.96,season));
  }
`;

export const sky = noise + /* glsl */ `
  varying vec3 world;
  uniform vec2 moon;
  float stars(vec2 p, float size) {
    vec2 g = floor(p);
    float r = noiseHash(g);
    vec2 d = fract(p)-.14-.72*vec2(fract(462.6*r),fract(123.3*r));
    float l = length(d);
    float twinkle = .76+.24*sin(t*2.7 + r*503.);
    float a = size*(.16+.84*r);
    return smoothstep(.49,1.,r)*twinkle*(exp(-l*l/(a*a))+.15*exp(-l*3./a));
  }
  void main() {
    vec3 view = world-cameraPosition;
    vec2 p = view.xy / max(.01,-view.z);
    vec2 m = p-moon;
    float d = length(m);
    float h = max(0.,p.y);
    vec3 horizon = palette(vec3(1.,.58,.565),vec3(.46,.97,.935),vec3(1.,.65,.43));
    vec3 middle = palette(vec3(.215,.275,.62),vec3(.066,.405,.56),vec3(.54,.235,.545));
    vec3 sky = mix(middle,vec3(.024,.031,.153),smoothstep(.021,.4,h));
    sky += horizon*exp(-h*12.)*.58;
    // A pleated, wind-driven veil behind the clouds
    float arc = .25+.06*sin(p.x*7.+.37*sin(t*.2))+.055*cos(p.x*3.-.12*t)
      +.026*fbm(vec2(p.x*6.,t*.035));
    float strands = fbm(vec2((p.x+p.y*.41)*55.+t*.55,p.y*3.2));
    sky += palette(vec3(.21,.105,.43),vec3(.06,.68,.53),vec3(.56,.13,.25)) *
      exp(-abs(arc-h)*mix(13.,47.,step(h,arc)))*strands*strands*1.65;
    sky += vec3(.84,.9,1.)*(stars(p*87.,.061)*.8+stars(p*34.,.044))*smoothstep(.035,.18,h);
    // Pearl disc with a luminous limb and overlapping bands of lunar basalt.
    float radius = .100;
    float edge = d-radius;
    sky += vec3(1.,.65,.425)*(.47*exp(-max(edge,0.)*15.)+.38*exp(-abs(edge)*104.));
    if (edge < .002) {
      vec2 q = m/radius;
      vec2 uv = q/(1.+sqrt(max(0.,1.-dot(q,q))));
      float maria = fbm(uv*5.7+43.)+.23*fbm(uv*32.);
      vec3 pearl = mix(vec3(1.,.997,.895),vec3(1.,.719,.52),smoothstep(.50,.88,maria));
      pearl += .17*pow(min(1.,length(q)),5.);
      sky = mix(pearl,sky,smoothstep(-.0006,.0006,edge));
    }
    vec2 wind = vec2(t*.012,0.);
    vec2 q = p*vec2(4.5,14.)+wind;
    float field = fbm(q+.36*fbm(q*.8));
    float cloud = smoothstep(.45,.77,field+.1*abs(p.x)-.24*exp(-d*7.));
    vec3 facing = mix(vec3(.12,.092,.29),middle,.76);
    float rim = pow(1.-cloud,2.)*(.25+.8*exp(-d*2.8));
    sky = mix(sky,facing*.67+horizon*rim+vec3(.22,.15,.25)*field,cloud*.86);
    float streak = fbm(p*vec2(8.,113.)+wind*3.+71.);
    sky += horizon*.54*smoothstep(.61,.80,streak)*exp(-abs(h-.097)*21.);
    // Interleaved ridgelines with a mist-filled cleft between them
    for(int i=0;i<4;i++){
      float k = float(i);
      float x = p.x*5.+41.*k+cameraPosition.x*.016;
      float ridge = .026-.017*k+.08*abs(p.x)
        +(.065+.017*k)*(fbm(vec2(x,21.7))- .39)
        +.004*n(vec2(99.*x,28.));
      vec3 tint = mix(middle*.91+horizon*.29,vec3(.065,.098,.25),k*.3);
      tint += horizon*.18*exp(-max(.0,h)*50.);
      sky = mix(sky,tint,1.-smoothstep(ridge-.0007,ridge+.0007,p.y));
    }
    gl_FragColor = vec4(sky,1.);
  }`;

export const solidVertex = /* glsl */ `
  attribute vec4 ink;
  varying vec4 paint;
  varying vec3 world, norm;
  void main() {
    world = (modelMatrix * vec4(position,1.)).xyz;
    norm = normalize(mat3(modelMatrix)*normal);
    paint = ink;
    gl_Position = projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

export const solid = noise + /* glsl */ `
  varying vec3 world, norm;
  varying vec4 paint;
  uniform vec3 lamp;
  uniform vec3 next;
  uniform float flash;
  void main() {
    if(world.y<-.01) discard;
    vec3 normal = normalize(norm);
    vec3 eye = normalize(cameraPosition-world);
    vec3 light = normalize(vec3(-.25,.78,-.77));
    float side = max(0.,dot(normal,light));
    float rim = pow(1.-abs(dot(eye,normal)),3.);
    vec3 moonlight = vec3(.47,.59,.91)*(.20+.30*normal.y+.82*side);
    vec3 finalColor = paint.rgb*(vec3(.34,.30,.445)+moonlight);
    float glint = pow(max(0.,dot(reflect(-light,normal),eye)),24.);
    finalColor += vec3(.55,.69,1.)*(.24*rim*side+.38*glint);
    vec3 warmth = vec3(1.,.48,.10);
    vec3 l = lamp - world;
    float pool = (1.+flash)*(.18+.82*max(0.,dot(normal,normalize(l))))/(.19+dot(l,l));
    finalColor += warmth*(paint.rgb+.07)*pool*1.4;
    l = next-world;
    finalColor += warmth*(paint.rgb+.07)*(.21+.65*max(0.,dot(normal,normalize(l))))/(.3+dot(l,l));
    finalColor = mix(finalColor,paint.rgb,paint.a);
    float far = max(0.,-world.z);
    vec3 fog = palette(vec3(.374,.392,.71),vec3(.237,.52,.65),vec3(.67,.365,.55));
    float mist = .011*far + .048*max(0.,far-38.) + .009*far*exp(-max(world.y,.0)*.62);
    finalColor = mix(finalColor,fog,1.-exp(-mist*(1.-.49*paint.a)));
    gl_FragColor = vec4(finalColor,1.);
  }`;

export const water = noise + /* glsl */ `
  uniform sampler2D mirror;
  uniform vec2 resolution;
  uniform vec2 moon;
  uniform float travel, flash;
  uniform vec3 lamp;
  uniform vec3 next;
  uniform vec2 boat;
  uniform vec3 ring;
  uniform float path[16];
  varying vec3 world;
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    vec2 p = world.xz;
    float horizon = smoothstep(13.,102.,-p.y);
    vec2 q = vec2(p.x,p.y-travel);
    vec2 broad = q*vec2(.55,1.85);
    float wave = n(broad+vec2(.3*t,.72*t));
    float ripple = n(q*vec2(1.6,6.6)+vec2(-.37*t,1.4*t)+wave);
    float detail = n(q*vec2(4.7,23.)-vec2(t,1.9*t)+ripple);
    float chop = (wave-.5)*.8 + (ripple-.5)*.62 + (detail-.5)*.37;
    float lateral = n(broad*.4+vec2(t*.27,-.32*t));
    // Follow the actual turn history, including after a reversal.
    float segment = clamp((p.y+.25)*3.,0.,14.99);
    int idx = int(segment);
    float axis = mix(path[idx],path[idx+1],fract(segment));
    float left = abs(p.x-axis);
    float wake = left - (.25+max(0.,p.y)*.46+chop*.24);
    float trail = smoothstep(-1.35,.8,p.y)*(1.-smoothstep(.5,4.7,p.y));
    float foam = trail*(exp(-abs(wake)*14.)+.30*exp(-abs(wake+.2)*7.));
    float crestD = length(p-ring.xy)-(.48+ring.z*3.4+chop*.16);
    float pulse = (1.-smoothstep(.0,1.02,ring.z))*
      (exp(-abs(crestD)*18.)+.45*exp(-abs(crestD+.34)*14.));
    vec2 offset = vec2(.021*(lateral-.5)+.008*chop,.069*chop+.032*foam+.025*pulse);
    vec2 reflected = vec2(uv.x,1.-uv.y)+offset*(1.-.86*horizon);
    vec3 color = texture2D(mirror,clamp(reflected,.001,.999)).rgb;
    float f = pow(1.-normalize(cameraPosition-world).y,3.);
    vec3 abyss = palette(vec3(.016,.095,.175),vec3(.012,.139,.166),vec3(.098,.039,.135));
    color = mix(abyss,color*vec3(.83,.94,1.07),.43+.55*f);
    vec2 ray = (world-cameraPosition).xy/(cameraPosition.z-world.z);
    float shine = exp(-sq((ray.x-moon.x)*8.)) * smoothstep(.06,.38,chop);
    color += shine*vec3(.99,.69,.45)*(.23+.75*f);
    color += vec3(.045,.127,.21)*smoothstep(.22,.51,chop+.11*detail);
    vec2 b = vec2(p.x-boat.x,p.y);
    float hull = length(b*vec2(1.44,.63));
    color *= 1.-.77*exp(-hull*hull*2.5);
    float crest = exp(-abs(hull-.85+chop*.24)*15.);
    vec3 blue = vec3(.22,.96,1.);
    color += blue*(foam+crest*.64)*(detail+.35)*(1.+flash);
    color += vec3(1.,.61,.12)*pulse*(.87+detail);
    color += vec3(.03,.41,.58)*(trail*exp(-left*1.44)+exp(-hull*1.5))*(.5+detail+flash);
    float lampLight = length((p-lamp.xz)*vec2(1.,.59));
    float target = length(p-next.xz);
    color += vec3(1.,.42,.09)*(.34+ripple)*(.68*exp(-lampLight*2.)+.89*exp(-target*1.55)
      +.71*exp(-abs(target-.85+.05*sin(5.*t)-chop*.08)*33.));
    gl_FragColor=vec4(color,1.);
  }`;
