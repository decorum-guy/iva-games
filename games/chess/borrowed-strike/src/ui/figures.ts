import * as T from 'three'
import type { SculptureFactory } from '@iva-games/chess-table/theme'
import { Instrument, bearing, brace, lens, plate, shell, type Contour, type Section } from './instrument-geometry'

function plumb(i: Instrument) {
  i.plinth(.284,.251,8,Math.PI/8)
  // The plummet is suspended from the bridge. The bright space between its point and the shoe is open.
  const cheek: Contour = [[-.195,.135],[-.236,.216],[-.205,.432],[-.116,.625],[-.057,.676],
    [.057,.676],[.116,.625],[.205,.432],[.236,.216],[.195,.135],[.158,.15],[.174,.274],
    [.139,.429],[.066,.581],[.032,.61],[-.032,.61],[-.066,.581],[-.139,.429],[-.174,.274],[-.158,.15]]
  i.add(plate(cheek,.070).translate(0,0,-.048))
  i.add(bearing(.049,.020,.109,20).translate(0,.609,.006),'copper')
  i.add(brace([0,.609,-.058],[0,.609,.063],.014,.014),'enamel')
  i.add(brace([0,.606,.033],[0,.519,.033],.019),'steel')
  i.add(shell([[.186,0,.031,.009,.009],[.270,0,.031,.067,.061],[.407,0,.031,.131,.111],
    [.455,0,.031,.135,.115],[.488,0,.031,.1,.089],[.505,0,.031,.074,.064]],10),'steel')
  i.add(shell([[.442,0,.031,.134,.114],[.451,0,.031,.14,.118],[.469,0,.031,.124,.105]],10),'copper')
  i.add(shell([[.497,0,.031,.077,.066],[.519,0,.031,.052,.045],[.537,0,.031,.036,.031]],10),'enamel')
  i.add(plate([[-.11,.13],[-.064,.13],[.083,.175],[.04,.175]],.018,.004).translate(0,0,.135),'copper')
}

function horse(i: Instrument) {
  i.plinth(.325,.248,10)
  // Three overlapping neck castings surround a dark flexible vertebra. The flattened cranium is lofted across X.
  i.add(shell([[.131,.015,0,.222,.166],[.203,.010,0,.221,.155],[.323,.037,0,.177,.124],
    [.457,.083,0,.128,.107],[.59,.114,0,.111,.093],[.745,.069,0,.105,.102],[.82,.005,0,.087,.091]],22),'recess')
  i.add(shell([[.141,.008,0,.218,.157],[.177,-.004,0,.23,.159],[.274,.015,0,.219,.143],
    [.345,.04,0,.172,.125],[.374,.062,0,.139,.106]],22))
  i.add(shell([[.336,.065,0,.147,.115],[.369,.053,0,.165,.129],[.452,.065,0,.161,.132],
    [.520,.109,0,.126,.108],[.531,.128,0,.109,.10]],22))
  i.add(shell([[.493,.12,0,.103,.095],[.525,.096,0,.13,.11],[.622,.098,0,.139,.118],
    [.704,.073,0,.129,.12],[.759,.034,0,.12,.111]],22))
  const face: Section[] = [[-.294,-.678,0,.037,.060],[-.27,-.691,0,.07,.082],[-.204,-.711,0,.071,.088],
    [-.127,-.749,0,.078,.087],[-.056,-.791,0,.104,.107],[.022,-.792,0,.12,.122],
    [.080,-.758,0,.109,.115],[.105,-.724,0,.060,.09]]
  i.add(shell(face,24).rotateZ(-Math.PI/2))
  i.add(shell([[-.291,-.646,0,.018,.054],[-.253,-.650,0,.027,.071],[-.145,-.676,0,.032,.072],
    [-.102,-.700,0,.028,.060]],18).rotateZ(-Math.PI/2),'enamel')
  for (const s of [-1,1]) {
    i.add(shell([[.848,.013,s*.058,.046,.038],[.89,.006,s*.071,.038,.032],
      [.983,.033,s*.093,.008,.005]],10))
    i.add(lens(-.056,.806,s*.099,.032,.029,.016),'recess')
    i.add(lens(-.062,.810,s*.111,.015,.014,.009),'copper')
    i.add(lens(-.252,.712,s*.068,.026,.016,.012),'recess')
    i.add(plate([[-.134,.711],[-.098,.72],[.08,.566],[.105,.482],[.071,.49],[.035,.567]],.018,.006)
      .translate(0,0,s*.121),'enamel')
    i.add(brace([-.006,.282,s*.139],[.087,.493,s*.126],.025,.019),'copper')
    for (const [x,y,z,r] of [[.067,.497,.126,.042],[-.013,.307,.14,.033],[.022,.704,.105,.047]]) {
      i.add(bearing(r,r*.36,.027,16).translate(x,y,s*z),'copper')
    }
  }
  for (const [x,y,length] of [[.134,.727,.096],[.19,.626,.082],[.204,.52,.065],[.205,.411,.047]]) {
    i.add(plate([[x-.095,y+.077],[x-.017,y+.065],[x+length,y-.034],[x+length-.038,y-.034],[x-.09,y+.012]],.091,.009),'enamel')
  }
}

function compass(i: Instrument) {
  i.plinth(.315,.209,8,Math.PI/8)
  // Broad feet taper into a pair of jointed dividers, with the adjusting screw passing between the legs.
  const leg: Contour = [[-.242,.138],[-.215,.158],[-.164,.451],[-.056,.702],[-.022,.731],
    [.029,.700],[-.102,.421],[-.183,.192],[-.205,.133]]
  for (const s of [-1,1]) {
    i.add(plate(leg.map(([x,y])=>[x*s,y]),.125,.012))
    for (const face of [-1,1]) {
      i.add(plate([[-.212,.185],[-.185,.204],[-.123,.433],[-.146,.408]].map(([x,y])=>[x*s,y]),.018,.004)
        .translate(0,0,face*.063),'enamel')
    }
  }
  i.add(brace([-.133,.39,0],[.133,.39,0],.018),'steel')
  i.add(brace([-.033,.39,0],[.033,.39,0],.039,.039,10),'copper')
  const left: Contour = [[-.042,.636],[-.132,.703],[-.139,.779],[-.102,.855],[-.011,.937],[.055,1.021],
    [.045,.930],[-.014,.831],[-.070,.761],[-.044,.715],[.013,.690]]
  const right: Contour = [[-.034,.656],[.039,.686],[.128,.737],[.143,.802],[.112,.875],
    [.077,.906],[.054,.833],[.001,.765],[-.024,.714]]
  i.add(plate(left,.142,.013)); i.add(plate(right,.137,.013))
  i.add(plate([[-.093,.78],[-.088,.82],[.031,.967],[-.015,.879]],.017,.004).translate(0,0,.072),'enamel')
  for (const s of [-1,1]) {
    i.add(bearing(.071,.033,.031,24).translate(0,.674,s*.084),'copper')
    i.add(brace([0,.674,s*.064],[0,.674,s*.104],.023,.020),'recess')
  }
}

function rangefinder(i: Instrument) {
  i.plinth(.34,.299,8,Math.PI/8)
  // The body is an engineer's square: a genuine arched sight window below the transverse optical tube.
  const outline: Contour = [[-.227,.135],[.203,.135],[.148,.242],[.146,.5],[.23,.55],[.225,.654],
    [-.225,.654],[-.238,.55],[-.148,.503],[-.157,.232]]
  const window: Contour = [[-.09,.238],[-.092,.415],[-.050,.481],[.053,.481],[.093,.421],[.089,.238]]
  i.add(plate(outline,.236,.017,[window]))
  for (const s of [-1,1]) {
    i.add(plate([[-.16,.23],[-.125,.24],[.135,.518],[.10,.51]],.021,.005).translate(0,0,s*.119),'copper')
    i.add(plate([[-.220,.553],[.219,.553],[.213,.586],[-.224,.586]],.029,.006).translate(0,0,s*.124),'enamel')
  }
  const barrel = (outer:number,inner:number,len:number,z:number,finish:'shell'|'copper'|'enamel'|'recess') =>
    i.add(bearing(outer,inner,len,24).translate(0,.654,z),finish)
  barrel(.125,.077,.290,0,'enamel');for (const s of [-1,1]) {
    barrel(.137,.093,.046,s*.168,'copper')
    barrel(.100,.076,.028,s*.162,'recess')
    i.add(lens(0,.654,s*.145,.078,.078,.029),'glass')
  }
  const turret: Contour = [[-.229,.59],[-.11,.60],[-.136,.727],[-.163,.802],[-.238,.802],[-.254,.76]]
  for (const side of [-1,1]) for (const front of [-1,1]) {
    i.add(plate(turret.map(([x,y])=>[side*x,y]),.077,.01).translate(0,0,front*.113))
  }
}

function iris(i: Instrument) {
  i.plinth(.291,.291,12,Math.PI/12)
  // Each retainer twists around the throat. Each iris leaf rises and curls into the next one.
  for (let n=0;n<6;n++) {
    const theta=n*Math.PI/3
    const stem: Section[] = [[.122,-.073,.127,.071,.061],[.209,-.053,.125,.07,.057],
      [.345,.004,.105,.058,.045],[.480,.066,.117,.05,.050],[.552,.091,.144,.062,.054]]
    i.add(shell(stem,12).rotateY(theta))
    const petal: Section[] = [[.528,-.083,.142,.095,.053],[.62,-.084,.172,.12,.067],
      [.705,-.063,.205,.111,.057],[.785,-.022,.219,.084,.044],[.866,.036,.234,.057,.034],
      [.929,.087,.242,.019,.021],[.950,.097,.241,.008,.009]]
    i.add(shell(petal,12).rotateY(theta))
    const tail: Section[] = [[.599,-.096,.225,.032,.014],[.669,-.083,.254,.035,.014],
      [.761,-.035,.267,.024,.013],[.842,.031,.266,.008,.009]]
    i.add(shell(tail,10).rotateY(theta),n%2?'copper':'enamel')
    i.add(bearing(.028,.012,.024,14).translate(-.061,.615,.24).rotateY(theta),'copper')
    // Short solid blades overlap neighbouring vanes around a hexagonal iris aperture.
    i.add(plate([[-.121,.125],[-.020,.093],[.103,.104],[.131,.186],[.056,.222],[-.126,.205]],.025,.006)
      .rotateX(Math.PI/2).translate(0,.69,0).rotateY(theta),'enamel')
  }
  i.add(bearing(.189,.126,.045,30).rotateX(Math.PI/2).translate(0,.552,0),'copper')
}

function gimbal(i: Instrument) {
  i.plinth(.323,.258,10,Math.PI/10)
  const yoke: Contour = [[-.16,.135],[-.211,.188],[-.240,.395],[-.25,.578],[-.22,.644],[-.172,.631],
    [-.168,.478],[-.129,.302],[-.079,.25],[.079,.25],[.129,.302],[.168,.478],[.172,.631],[.22,.644],
    [.25,.578],[.24,.395],[.211,.188],[.16,.135]]
  i.add(plate(yoke,.141,.017))
  i.add(bearing(.217,.168,.080,32).rotateY(-.46).translate(0,.648,0))
  i.add(bearing(.169,.137,.054,32).rotateY(.79).rotateX(-.23).translate(0,.648,0),'copper')
  i.add(bearing(.125,.095,.042,28).rotateX(.40).rotateY(-.18).translate(0,.648,0),'steel')
  i.add(brace([0,.509,0],[0,.473,0],.024,.025),'copper')
  i.add(brace([0,.784,0],[0,.825,0],.024,.025),'copper')
  for (const s of [-1,1]) {
    i.add(brace([s*.16,.627,0],[s*.243,.627,0],.039,.042),'copper')
    i.add(bearing(.048,.020,.026,16).rotateY(Math.PI/2).translate(s*.246,.627,0),'steel')
    i.add(plate([[-.2,.208],[-.16,.223],[-.17,.455],[-.20,.516]],.018,.005)
      .translate(0,0,s*.077),'enamel')
  }
  const cross: Contour = [[-.037,.838],[.034,.838],[.034,.927],[.117,.927],[.117,.982],[.034,.982],
    [.034,1.066],[-.034,1.066],[-.034,.982],[-.117,.982],[-.117,.927],[-.034,.927]]
  i.add(plate(cross,.090,.008))
  i.add(bearing(.027,.014,.11,16).translate(0,.954,0),'copper')
  i.add(brace([-.102,.612,-.005],[.101,.684,.005],.012,.012,8),'enamel')
  i.add(brace([-.008,.561,.01],[.004,.631,0],.008,.008,8),'copper')
}

const instruments = [plumb,horse,compass,rangefinder,iris,gimbal]
export const sculpture: SculptureFactory = (kind, white, palette) => {
  const instrument = new Instrument(white,palette)
  instruments[kind - 1](instrument)
  const model = instrument.finish()
  // Present both the aperture and its supporting cheeks from the board camera.
  const angle = [0,.12,-.19,.14,-.22,.20,-.16][kind]
  for (const mesh of model.children as T.Mesh[]) mesh.geometry.rotateY(angle)
  return model
}
