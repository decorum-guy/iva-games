"""The travelling loom: polished shuttles, a pierced needle, reel and bone comb."""
import math
from workshop import cube, ellipse, lathe, plate, rod, sphere


def plinth(rank):
    # Long oval loom furniture rather than a chess pedestal.
    size = .245 if rank=='pawn' else .288
    lathe('beech oval foot',[(0,size*.86),(.033,size),(.077,size),(.106,size*.85)],
          'metal',ellipse=(1.15,.84),n=40)
    lathe('lacquer bushing',[(.084,size*.86),(.113,size*.83)],'body',ellipse=(1.15,.84),n=36)


def bobbin(z, radius, length, nturns=3):
    lathe('thread wound on spindle',[(z,radius*.79),(z+.026,radius),(z+length-.025,radius),(z+length,radius*.77)],'body')
    pts=[]
    for i in range(65):
        a=math.tau*nturns*i/64
        pts.append((radius*math.cos(a),radius*math.sin(a),z+.033+(length-.066)*i/64))
    rod('a single continuous winding',pts,.016,'accent')


def pawn():
    lathe('lower flange',[(.106,.151),(.127,.218),(.161,.236),(.185,.195)],'metal')
    bobbin(.169,.171,.224,3)
    lathe('turned upper flange',[(.375,.177),(.396,.236),(.434,.236),(.452,.202),(.46,.101)],'metal')
    lathe('side-coloured cap',[(.451,.193),(.465,.183),(.476,.144)],'body')
    lathe('spindle end',[(.47,.091),(.493,.085),(.507,.07)],'accent')
    lathe('bore',[(.504,.042),(.51,.042)],'inset',n=24)


def knight():
    # A bent, rocking boat shuttle viewed in profile, with a pirn visible through its hull.
    hull=[(-.331,.49),(-.346,.581),(-.282,.675),(-.188,.703),(-.116,.814),
          (-.035,.887),(.072,.935),(.167,.951),(.123,.859),(.154,.759),(.254,.63),
          (.289,.485),(.24,.336),(.105,.191),(-.106,.163),(-.185,.239),(-.102,.362),
          (.01,.446),(.054,.548),(.036,.612),(-.076,.624),(-.185,.591),(-.245,.503)]
    inner=[(.081,.444),(.146,.472),(.177,.552),(.136,.647),(.092,.689),(.102,.597),(.066,.526)]
    plate('hooked wooden shuttle',hull,.217,[inner],bevel=.020)
    for y in [-.127,.127]:
        rod('grain along runner',[(-.139,y,.23),(.054,y,.256),(.204,y,.407),(.234,y,.526)],.022,'metal',curved=True)
        plate('thread guide',ellipse(-.23,.631,.035,.038,16),.017,role='accent',pos=(0,y,0),bevel=.006)


def bishop():
    # The eye passes straight through, large enough to survive the playing camera.
    blade=[(-.065,.104),(.068,.104),(.094,.477),(.157,.668),(.146,.803),(.098,.921),
           (.021,1.027),(-.051,.938),(-.124,.835),(-.157,.705),(-.142,.594),(-.091,.478)]
    eye=[(-.075,.684),(-.056,.763),(.012,.868),(.067,.775),(.079,.695),(.05,.621),(-.009,.579),(-.059,.617)]
    plate('polished eyed needle',blade,.151,[eye],bevel=.018)
    rod('thread through the eye',[(-.177,.066,.516),(-.118,.103,.621),(.015,.055,.684),
        (.032,-.106,.691),(.141,-.109,.568),(.19,-.03,.389),(.128,.05,.297)],.025,'accent',curved=True)
    lathe('ferrule',[(.126,.114),(.159,.126),(.197,.111)],'metal',ellipse=(1,.77))


def rook():
    plate('reed comb',[(-.196,.104),(.187,.104),(.203,.257),(.148,.357),(.175,.435),
        (.302,.528),(.302,.792),(.23,.813),(.207,.605),(.151,.578),(.13,.825),(.053,.846),
        (.035,.599),(-.023,.599),(-.052,.846),(-.125,.825),(-.147,.578),(-.21,.605),
        (-.229,.813),(-.305,.792),(-.305,.527),(-.176,.435),(-.148,.357),(-.202,.257)],.171,bevel=.014)
    for y in [-.101,.101]:
        rod('weft around the comb',[(-.248,y,.535),(-.126,y,.48),(0,y,.503),(.12,y,.471),(.254,y,.531)],.026,'accent',curved=True)
        rod('second weft',[(-.245,y,.581),(-.13,y,.54),(0,y,.552),(.13,y,.534),(.249,y,.578)],.016,'metal',curved=True)


def queen():
    lathe('fan handle',[(.107,.194),(.164,.159),(.261,.082),(.366,.081),(.414,.126)],'body',ellipse=(1,.87))
    # Five independently curved laminated ribs enclose four open windows.
    for i in [-2,-1,0,1,2]:
        bend=i*.124
        top=1.002-.052*abs(i)
        rod('lace fan rib',[(i*.022,0,.354),(i*.065,.012,.554),(bend*.88,-.012,.744),
            (bend*1.22,-.03,top)],.034,'body',curved=True)
        sphere('lace pin',(bend*1.22,-.03,top),(.043,.047,.045),'metal')
    for z,spread,curve in [(.575,.155,.037),(.735,.223,.048),(.851,.272,.044)]:
        pts=[(x*spread/2,-.019,z-(abs(x)/2)**2*curve+(.017 if x%2 else 0)) for x in range(-2,3)]
        rod('fan lacing',pts,.024,'accent',curved=True)
    sphere('pivot',(0,-.071,.39),(.065,.032,.063),'metal')


def king():
    # Tall suspended warping frame with a crossing weft and two pegged horns.
    outline=[(-.155,.124),(.155,.124),(.167,.235),(.111,.303),(.138,.461),(.256,.706),
             (.204,.902),(.13,.963),(.123,1.05),(.047,1.016),(0,1.102),(-.047,1.016),
             (-.123,1.05),(-.13,.963),(-.204,.902),(-.256,.706),(-.138,.461),(-.111,.303),(-.167,.235)]
    hole=[(-.101,.56),(.102,.56),(.178,.711),(.12,.845),(0,.922),(-.12,.845),(-.178,.711)]
    plate('drawloom harness',outline,.178,[hole],bevel=.019)
    rod('rising weft',[(-.204,-.012,.666),(-.105,-.095,.69),(0,-.112,.729),(.108,-.038,.763),(.192,.024,.783)],.032,'accent',curved=True)
    rod('falling weft',[(-.181,.026,.79),(-.093,.048,.761),(.018,.021,.713),(.112,.044,.673),(.19,.012,.648)],.026,'metal',curved=True)
    cube('harness foot clasp',(0,0,.311),(.259,.224,.056),'metal',.019)
