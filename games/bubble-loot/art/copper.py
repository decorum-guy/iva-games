"""Copper, a pressure-suit puppet. Helmet centre is the swimmer contact centre.
A game instance colours the enamel strap and animates the joints below.
"""
from enamel import (GOLD, BRASS, LIGHT, PEARL, MIDNIGHT, INK, RUBBER, BLACK,
                    PATINA, LIVERY, PIPING, HOT, GLASS, WHITE, PUPIL, LIGHTBLUE,
                    tau, pi, cos, sin)

def diver(c):
    root=c.make('Copper')
    # Hinged head. The dark brow and valve read as a face even away from the glass.
    h=c.make('Helmet',root)
    h.ball(BRASS,(0,0,-.013),(.323,.302,.287),24,16)
    h.ball(GOLD,(0,.022,-.011),(.319,.301,.289),24,16)
    for i in [-1,1]:
        h.hoop(BRASS,(.12*i,.023,-.01),.255,.286,.012,21,(0,pi/2,0))
        h.ball(BRASS,(i*.298,.002,-.026),(.066,.124,.114),13)
        h.hoop(LIGHT,(i*.343,.002,-.026),.089,.091,.012,15,(0,pi/2,0))
        h.ball(MIDNIGHT,(i*.344,.002,-.026),(.024,.084,.085),12)
        h.ball(LIVERY,(i*.364,.002,-.026),(.018,.056,.055),12)
        for k in [-1,0,1]:
            h.tube(BRASS,[(i*.383,k*.021,z) for z in [-.05,-.005]],.005,5)
    # A ridged crown and the warm headlamp, held between two inset screws.
    h.tube(LIVERY,[(0,.04,-.29),(0,.208,-.236),(0,.315,-.10),(0,.317,.065),(0,.271,.161)],.049,10,3)
    h.ball(BRASS,(0,.291,.132),(.092,.087,.085),14)
    h.hoop(LIGHT,(0,.298,.188),.063,.059,.013,16)
    h.ball(HOT,(0,.303,.202),(.054,.051,.035),12)
    h.ball(WHITE,(-.017,.322,.232),(.024,.011,.006),7)
    for s in [-1,1]:
        h.bead(LIGHT,(s*.133,.28,.089),.015)
    # Three nested bevels of the porthole. Narrow highlights are solid reflected panes.
    mask=c.make('Mask',h,(0,.004,.161))
    mask.ball(BRASS,(0,0,.005),(.301,.242,.099),26,14)
    mask.hoop(LIGHT,(0,0,.058),.27,.214,.018,32,k=9)
    mask.hoop(BLACK,(0,0,.071),.248,.193,.018,32)
    mask.ball(GLASS,(0,.001,.079),(.243,.189,.107),28,16)
    for k in range(10):
        a=(k+.5)*tau/10
        mask.bead(BRASS,(.272*cos(a),.214*sin(a),.075),.0105)
    mask.tube(LIGHTBLUE,[(-.207,.065,.114),(-.176,.108,.125),(-.129,.134,.129),(-.083,.145,.131)],
              [.004,.011,.01,.002],6,2)
    mask.tube(PATINA,[(.21,.055,.119),(.217,.012,.123),(.213,-.04,.121)],[.001,.008,.001],6,2)
    peek=c.make('Peek',mask,(0,.01,.17))
    for i in [-1,1]:
        peek.ball(PEARL,(i*.081,.007,-.001),(.055,.078,.024),14)
        peek.ball(PUPIL,(i*.076,.0,.017),(.03,.052,.016),12)
        peek.bead(WHITE,(i*.076-.009,.023,.032),.012)
        mask.ball(('ff815e',.5,-.1),(i*.158,-.06,.153),(.033,.014,.006),9,5)
        mask.tube(LIVERY,[(i*.048,.121,.156),(i*.09,.124,.149),(i*.123,.109,.138)],[.005,.014,.005],7,3)
    mask.ball(INK,(0,-.139,.137),(.081,.061,.061),12)
    mask.hoop(BRASS,(0,-.139,.18),.053,.046,.014,14)
    mask.ball(LIVERY,(0,-.139,.185),(.042,.039,.018),10)
    mask.hoop(LIGHT,(0,-.139,.202),.02,.02,.005,12)

    body=c.make('Suit',root,(0,-.22,-.027))
    body.lathe(INK,(0,0,0),[(-.227,.092),(-.202,.146),(-.13,.158),(-.07,.188),(-.013,.185),(.01,.12)],
               17,(1,1,.84))
    for j in range(3):
        body.lathe(RUBBER,(0,-.12+j*.027,0),[(-.01,.162),(0,.176),(.01,.162)],15,(1,1,.87),caps=False)
    body.lathe(BRASS,(0,0,0),[(-.045,.17),(-.031,.207),(-.006,.214),(.004,.18)],20,(1,1,.95))
    body.lathe(LIGHT,(0,0,0),[(-.021,.209),(-.016,.218),(-.008,.206)],20,caps=False)
    body.lathe(LIVERY,(0,-.159,0),[(-.034,.137),(-.027,.166),(.023,.169),(.032,.152)],18,(1,1,.95))
    body.box(BRASS,(0,-.15,.151),(.133,.078,.031),.013)
    body.box(LIGHT,(0,-.15,.168),(.092,.061,.02),.007)
    for i in [-1,1]:
        body.ball(PATINA,(i*.084,-.068,-.173),(.08,.209,.081),12)
        body.ball(GOLD,(i*.084,.054,-.171),(.086,.098,.085),10)
        body.tube(BRASS,[(i*.084,.083,-.18),(i*.084,.185,-.211)],.03)
        body.tube(LIVERY,[(i*.11,-.14,.122),(i*.126,-.07,.131),(i*.16,-.03,.094),(i*.13,.018,-.077)],.02,7,3)
        arm=c.make('Sleeve'+str(i+1),body,(i*.154,-.062,0))
        arm.tube(INK,[(0,0,0),(.064*i,-.058,.061),(.085*i,-.104,.097)],[.073,.063,.049],10,2)
        for j in range(3):
            arm.ball(RUBBER,(i*(.045+j*.013),-.045-.018*j,.047+.014*j),(.063,.053,.065),9,5)
        arm.ball(PIPING,(i*.086,-.111,.108),(.076,.056,.077),12,7,(0,0,i*.38))
        hand=c.make('Mitten'+str(i+1),arm,(.089*i,-.114,.112))
        hand.ball(LIVERY,(i*.024,-.042,.037),(.068,.084,.084),13,8,(.1,0,.3*i))
        hand.ball(LIGHT,(-i*.027,-.02,.091),(.034,.047,.044),9)
        for j in range(2):
            hand.tube(BRASS,[(i*(.012+j*.02),-.076,.107),(i*(.018+j*.017),-.104,.088)],.004,5)
        leg=c.make('Hip'+str(i+1),body,(i*.079,-.204,-.018))
        leg.ball(MIDNIGHT,(.018*i,-.069,-.01),(.068,.115,.071),10)
        leg.lathe(LIVERY,(i*.03,-.12,-.019),[(-.019,.051),(-.016,.067),(.017,.068),(.021,.055)],12)
        fin=c.make('Fin'+str(i+1),leg,(i*.037,-.135,-.026))
        fin.ball(INK,(0,-.026,-.005),(.069,.055,.088),10)
        fin.lathe(LIVERY,(0,0,0),[(-.25,.096),(-.24,.104),(-.183,.089),(-.06,.062),(-.021,.051)],
                  12,(1,1,.33),(.62,0,-i*.06))
        for j in [-1,1]:
            fin.tube(PIPING,[(j*.03,-.04,.008),(j*.05,-.144,-.055),(j*.073,-.177,-.108)],.006,5,2)
        fin.tube(MIDNIGHT,[(-.096,-.192,-.133),(0,-.204,-.125),(.096,-.198,-.14)],.011,6,2)
    return root
