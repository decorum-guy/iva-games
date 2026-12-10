import * as T from 'three'
import type { SculptureFactory } from '@iva-games/chess-table/theme'
import { Workshop, bezel, cabochon, carve, turn, turned, wire, type Finish, type Point, type Section } from './workshop'

/** A split pomander. The two stone valves hang from the pin through the central pearl. */
function pawn(w: Workshop) {
  w.set(turned([[0,.008],[.18,.008],[.238,.03],[.24,.062],[.214,.081],[.152,.094],[.123,.14],[.137,.183],[0,.184]]))
  w.set(bezel(.219,.012),'gold',0,.073)
  for (const hand of [-1,1]) {
    const valve: Section[] = [
      [.147, .06,0,.056,.068], [.202,.104,0,.075,.11], [.264,.134,0,.069,.152],
      [.327,.155,0,.074,.174], [.414,.149,0,.091,.181], [.486,.118,0,.094,.152],
      [.542,.079,0,.058,.104], [.563,.065,0,.028,.052],
    ]
    // The opposite hinge is set back a little so the split travels around the fruit.
    const leaf = carve(valve).rotateY(hand < 0 ? Math.PI : 0).rotateZ(-.12).rotateY(.29)
    w.set(leaf,'stone',-.046,0,hand*.015)
  }
  w.set(cabochon(.061,.075,.063),'gem',-.006,.365,.014)
  w.set(wire([[-.105,.35,-.021],[0,.36,0],[.12,.375,.027]],.022),'gold')
  w.set(bezel(.063,.021).rotateX(Math.PI/2).rotateY(-.26),'gold',.018,.553,0)
}

/** Janus horses. Each neck, cheek, muzzle and ear is carved all around. */
function knight(w: Workshop) {
  w.set(turned([[0,.008],[.215,.008],[.284,.032],[.285,.067],[.26,.091],[.195,.109],[.175,.146],[0,.154]],32).scale(1,1,.84))
  w.set(bezel(.263,.014).scale(1,1,.84),'gold',0,.083)
  for (const hand of [-1,1]) {
    const yaw = hand > 0 ? .30 : Math.PI + .30
    const sculpt = (g: T.BufferGeometry, finish: Finish = 'stone') =>
      w.set(g.translate(0,0,.044).rotateY(yaw),finish)
    // The shoulder sweeps away from the other neck before turning in towards the poll.
    sculpt(carve([
      [.105,.026,0,.126,.132],[.16,.038,0,.143,.137],[.221,.056,0,.139,.13],
      [.32,.059,0,.118,.117],[.428,.068,0,.099,.103],[.519,.09,0,.095,.096],
      [.61,.11,0,.094,.095],[.682,.111,0,.081,.085],[.712,.11,0,.060,.063],
    ]))
    // Vertical sections along the face define a deep cheek, concave jaw and long nasal bridge.
    const head: Section[] = [
      [.035,-.625,0,.072,.054],[.063,-.648,0,.092,.081],[.102,-.652,0,.107,.103],
      [.153,-.649,0,.103,.106],[.186,-.650,0,.085,.091],[.218,-.635,0,.066,.079],
      [.254,-.602,0,.056,.064],[.302,-.556,0,.047,.059],[.338,-.531,0,.052,.070],
      [.366,-.519,0,.050,.072],[.382,-.517,0,.042,.063],
      [.392,-.515,0,.028,.052],[.397,-.516,0,.012,.031],
    ]
    sculpt(carve(head).rotateZ(-Math.PI/2))
    for (const side of [-1,1]) {
      sculpt(carve([
        [.699,.111,side*.055,.041,.035],[.752,.097,side*.067,.036,.027],
        [.801,.075,side*.085,.018,.016],[.835,.068,side*.094,.004,.004],
      ],16))
      sculpt(cabochon(.012,.034,.009).rotateZ(-.37).translate(.09,.762,side*.087),'recess')
      sculpt(cabochon(.056,.066,.021).rotateZ(-.24).translate(.129,.63,side*.087))
      sculpt(cabochon(.028,.023,.013).rotateZ(-.18).translate(.176,.685,side*.086),'gold')
      sculpt(cabochon(.014,.013,.009).translate(.178,.687,side*.097),'recess')
      sculpt(cabochon(.018,.011,.009).rotateZ(-.47).translate(.365,.536,side*.068),'recess')
      // The bridle descends from the poll to a cheek buckle, then follows the jaw.
      sculpt(wire([[.104,.726,side*.076],[.126,.659,side*.11],[.157,.597,side*.089],
        [.228,.571,side*.068],[.311,.526,side*.06]],.009),'gold')
      sculpt(cabochon(.016,.016,.009).translate(.154,.605,side*.095),'gold')
    }
    sculpt(wire([[.310,.517,-.063],[.312,.551,-.056],[.327,.578,0],
      [.312,.551,.056],[.31,.517,.063]],.011),'gold')
    // Pointed, layered mane locks follow the nape from the poll to the shared shoulder.
    for (let i = 0; i < 4; i++) {
      const y = .337 + i*.078
      sculpt(carve([[y,-.031,0,.008,.013],[y+.035,-.026,0,.031,.054],
        [y+.078,-.004,0,.044,.068],[y+.116,.023,0,.049,.077],
        [y+.144,.051,0,.049,.059]],16))
    }
  }
}

/** The mitre is two curved, deep-cut leaves held by a pierced jeweller's collar. */
function bishop(w: Workshop) {
  w.set(turned([[0,.007],[.212,.007],[.267,.032],[.263,.073],[.218,.099],[.172,.12],
    [.149,.177],[.12,.269],[.126,.323],[.183,.357],[.178,.392],[0,.401]],36))
  w.set(bezel(.246,.014),'gold',0,.078)
  w.set(bezel(.174,.019),'gold',0,.372)
  for (const hand of [-1,1]) {
    const hood = carve([
      [.378,.078,0,.079,.105],[.419,.119,0,.096,.158],[.488,.149,0,.108,.194],
      [.575,.144,0,.113,.196],[.662,.122,0,.103,.178],[.751,.088,0,.088,.146],
      [.83,.051,0,.062,.096],[.901,.012,0,.034,.05],[.941,-.002,0,.008,.012],
    ]).rotateY(hand > 0 ? -.14 : Math.PI-.14)
    // Moving one shell back staggers the opposing tips and exposes the oblique slit.
    w.set(hood.rotateZ(-.12),'stone',-.065,hand>0 ? 0 : -.059,hand*.045)
    for (const face of [-1,1]) {
      const rim: Point[] = [[.105,.424,.122],[.147,.512,.194],[.139,.619,.190],
        [.100,.731,.154],[.050,.832,.096],[.013,.897,.046]]
      const lip = wire(rim.map(([x,y,z]) => [x,y,z*face]),.013)
        .rotateY(hand>0 ? -.14 : Math.PI-.14).rotateZ(-.12)
      w.set(lip,'gold',-.065,hand>0 ? 0 : -.059,hand*.045)
    }
  }
  for (const face of [-1,1])
    w.set(cabochon(.04,.061,.027),'gem',.002,.408,face*.144)
}

/** A bridge carried by twin watchtowers, with an open passage below the keystone. */
function rook(w: Workshop) {
  w.set(turned([[0,.008],[.29,.008],[.367,.035],[.364,.081],[.328,.105],[0,.11]],8)
    .rotateY(Math.PI/8).scale(1,.98,.79))
  for (const hand of [-1,1]) {
    const x = hand*.218
    w.set(turned([[0,.081],[.13,.081],[.141,.117],[.128,.161],[.106,.195],
      [.103,.417],[.122,.447],[.151,.476],[.153,.55],[0,.55]],16),'stone',x)
    w.set(bezel(.144,.012),'gold',x,.483)
    // Radial block merlons leave a square cut-out on all four faces of each parapet.
    for (let i = 0; i < 4; i++) {
      const angle = (i+.5)*turn/4
      const block = new T.BoxGeometry(.116,.105,.077)
      w.set(block.rotateY(angle),'stone',x+.098*Math.sin(angle),.598,.098*Math.cos(angle))
    }
  }
  // A continuous bridge deck spans the towers above a true arched opening.
  const bridge = new T.Shape()
  bridge.moveTo(-.221,.47); bridge.lineTo(.221,.47); bridge.lineTo(.221,.153)
  bridge.bezierCurveTo(.143,.204,.133,.321,0,.372)
  bridge.bezierCurveTo(-.133,.321,-.143,.204,-.221,.153)
  bridge.closePath()
  w.set(new T.ExtrudeGeometry(bridge,{depth:.153,bevelEnabled:true,bevelSize:.012,
    bevelThickness:.012,bevelSegments:2,curveSegments:12,steps:1}).translate(0,0,-.0765))
  for (const face of [-1,1]) {
    w.set(wire([[-.152,.297,0],[-.071,.364,0],[0,.39,0],[.071,.364,0],[.152,.297,0]],.013),
      'gold',0,0,face*.088)
    w.set(cabochon(.046,.057,.024),'gold',0,.433,face*.089)
    w.set(cabochon(.024,.038,.018),'gem',0,.436,face*.109)
  }
}

/** Interlaced crown. Its open bays and their two crossing borders run around the bowl. */
function queen(w: Workshop) {
  w.set(turned([[0,.009],[.209,.009],[.268,.031],[.27,.067],[.238,.091],[.179,.11],
    [.15,.151],[.117,.22],[.116,.287],[.147,.324],[.183,.339],[.184,.367],[.134,.397],[0,.402]],40))
  w.set(bezel(.248,.013),'gold',0,.083)
  w.set(bezel(.173,.017),'gold',0,.363)
  const polar = (r:number, y:number, a:number):Point => [r*Math.sin(a),y,r*Math.cos(a)]
  const count = 5
  for (let i = 0; i < count; i++) {
    const angle = turn*i/count, step = turn/count
    const peak = (at:number) => .744 + .038*Math.cos(2*at)
    // Paired sweeps cross at different radii, opening a raised lozenge below each pearl.
    for (const hand of [-1,1]) {
      const path = [
        polar(.133,.37,angle-hand*step*.57),polar(.162,.448,angle-hand*step*.48),
        polar(hand===1 ? .22 : .186,.548,angle-hand*step*.26),
        polar(.24,.654,angle-hand*step*.12),polar(.258,peak(angle),angle),
      ]
      w.set(wire(path,.037))
    }
    const scallop = [polar(.258,peak(angle),angle),polar(.252,.694,angle+step*.22),
      polar(.246,.649,angle+step*.5),polar(.252,.694,angle+step*.78),polar(.258,peak(angle+step),angle+step)]
    w.set(wire(scallop,.023),'gold')
    const [x,,z] = polar(.258,0,angle)
    w.set(turned([[0,-.017],[.032,-.017],[.049,-.006],[.055,.01],[.052,.021],[0,.021]],18),'gold',x,peak(angle),z)
    const pearl = carve([[.012,0,0,.039,.038],[.028,0,0,.055,.053],
      [.055,0,0,.05,.049],[.078,0,0,.035,.035],[.102,0,0,.016,.016],[.111,0,0,.006,.006]],18)
    w.set(pearl.rotateZ(-.16).rotateY(Math.PI/2-angle),'stone',x,peak(angle),z)
    w.set(cabochon(.022,.026,.022),'gem',x*1.171,peak(angle)+.045,z*1.171)
  }
  w.set(bezel(.166,.014),'gold',0,.421)
}

/** Two actual signet rings, skewed through each other's openings, support the royal seal. */
function king(w: Workshop) {
  w.set(turned([[0,.008],[.244,.008],[.312,.04],[.309,.087],[.262,.11],[.205,.131],
    [.174,.169],[.156,.219],[.173,.251],[.168,.279],[0,.28]],8).rotateY(Math.PI/8))
  w.set(bezel(.284,.014),'gold',0,.087)
  for (const hand of [-1,1]) {
    // Each shank is a thick, rounded octagon. The rings lean across the three-dimensional centre.
    const shank: Point[] = [[-.063,.282,0],[-.158,.344,0],[-.189,.488,0],[-.159,.635,0],
      [-.082,.725,0],[.043,.749,0],[.133,.684,0],[.164,.544,0],
      [.151,.393,0],[.077,.302,0]]
    const yaw = hand > 0 ? .93 : -.36
    const x = hand*.071, dy = hand>0 ? .032 : -.03
    const place = (part:T.BufferGeometry) => part.translate(0,-.51,0)
      .rotateZ(hand*.23).rotateY(yaw).translate(x,.51+dy,hand*.021)
    w.set(place(wire(shank,.051,true,64)))
    const binding = wire(shank.map(([sx,sy,sz]) => [sx,sy,sz+.043]),.012,true,64)
    w.set(place(binding),'gold')
  }
  // The double-faced die has a broad cross pattée carved in the round out of two tapered bars.
  w.set(turned([[0,.697],[.071,.697],[.11,.725],[.114,.763],[.093,.789],[0,.792]],12),'gold')
  const arm: Section[] = [[0,0,0,.043,.045],[.044,0,0,.044,.046],[.101,0,0,.064,.058],
    [.126,0,0,.07,.061],[.143,0,0,.063,.055]]
  for (const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2])
    w.set(carve(arm,8).rotateZ(angle),'stone',0,.889,0)
  for (const face of [-1,1]) {
    w.set(cabochon(.067,.067,.035),'gold',0,.889,face*.039)
    w.set(cabochon(.042,.042,.023),'gem',0,.889,face*.073)
  }
}

const makers = [pawn, knight, bishop, rook, queen, king]
export const sculpture: SculptureFactory = (kind, white, palette) => {
  const work = new Workshop()
  makers[kind - 1](work)
  return work.finish(white,palette)
}
