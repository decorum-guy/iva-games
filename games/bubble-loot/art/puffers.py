"""Four grumpy stage fish. The two air chambers are separate moving volumes."""
from enamel import (BRASS, GOLD, HOT, INK, LIGHT, PEARL, PUPIL, WHITE, PORCELAIN, BLACK,
                    PATINA, LIVERY, tau, pi, sin, cos)

# Back, cheeks, crest, lips, marking.
PALETTES = [
    ('ff9a12','ffc03b','e15220','a83625','913725'),
    ('f05385','ff87a8','a1386a','ac2256','882441'),
    ('11b89c','67e3b1','126883','078180','095474'),
    ('7552bd','b197ef','51367f','563095','2b2450')
]

def fish(c,seat):
    back,cheek,crest,lip,mark = PALETTES[seat]
    prefix='Fish'+str(seat)
    body=c.make(prefix)
    body.ball((back,.34,.06),(0,.03,-.022),(.32,.33,.32),22,14)
    body.ball(('ffe1a0',.46,.06),(0,-.074,.042),(.291,.25,.27),18,10)
    body.ball((back,.33,.05),(0,.134,.075),(.284,.214,.23),18,11)
    # A swallowtail with a soft trailing section. Root is on the backbone.
    tail=c.make(prefix+'Tail',body,(0,.02,-.252))
    tail.ball((back,.37,.09),(0,0,-.065),(.103,.118,.129),12)
    for i in [-1,1]:
        tail.ball((crest,.32,.11),(0,i*.085,-.184),(.059,.095,.16),13,7,(i*.65,0,0))
        tail.tube(cheek,[(.046,0,-.10),(.053,i*.056,-.174),(.044,i*.14,-.262)],.01,5,2)
    for i in [-1,1]:
        # Each cheek fills independently. The middle pressure band is kept free for the face.
        air=c.make(prefix+'Air'+str(i+1),body,(i*.239,-.064,.067))
        air.ball((cheek,.29,.08),(0,0,0),(.263,.267,.235),20,12)
        for j,(x,y) in enumerate([(.078,.046),(.137,-.023),(.053,-.057)]):
            z=.234*(1-(x/.263)**2-(y/.267)**2)**.5
            air.ball(PORCELAIN,(i*x,y,z),(.023,.021,.011),10,6,(0,i*.34,0))
        air.tube(('fff3cc',.23,-.27),[(i*.139,.167,.146),(i*.197,.113,.126),(i*.217,.051,.121)],
                 [.004,.017,.005],6,3)
        fin=c.make(prefix+'Wing'+str(i+1),body,(i*.245,-.04,-.082))
        for j in range(3):
            r=.34*j-.39
            fin.ball((crest,.36,.0),(i*(.18-.012*j),.045-.068*j,-.015),
                     (.177-.018*j,.064,.061),10,6,(0,0,-i*r))
            fin.tube(cheek,[(.045*i,0,.025),(i*.195,.046-.072*j,.049),(i*(.295-.017*j),.081-.112*j,.03)],
                     [.002,.009,.001],5,2)
        for j in range(4):
            a=.28+j*.395
            start=(i*.295*cos(a),.017+.30*sin(a),-.068)
            end=(i*.386*cos(a),.01+.4*sin(a),-.086)
            body.tube((crest,.37,.04),[start,end],[.045,.003],7)
        # Eye whites stand forward while the face creases and blinks.
        body.ball((mark,.47,.03),(i*.127,.097,.238),(.128,.14,.085),15)
        eye=c.make(prefix+'Eye'+str(i+1),body,(i*.127,.096,.264))
        eye.ball(PEARL,(0,0,0),(.116,.127,.091),17,10)
        pupil=c.make(prefix+'Pupil'+str(i+1),eye,(-i*.012,.0,.079))
        pupil.ball(PUPIL,(0,0,0),(.063,.075,.037),13)
        pupil.bead(WHITE,(-.018,.032,.031),.021)
        pupil.bead(WHITE,(.021,-.021,.034),.008)
        brow=c.make(prefix+'Brow'+str(i+1),body,(i*.122,.195,.303))
        if seat==1:
            for j in range(3):
                brow.tube(BLACK,[(i*.05,.004-j*.017,.005),(i*.093,.038-.022*j,0),(i*(.095+.031*j),.083-.032*j,.012)],
                          [.015,.014,.002],6,2)
        elif seat==2:
            brow.tube(PATINA,[(-i*.075,0,0),(0,.042,.016),(i*.078,.013,0)],[.016,.031,.004],7,4)
        else:
            brow.tube((mark,.4,.06),[(-i*.089,-.038,.017),(0,.005,.024),(i*.084,.02,-.021)],
                      [.022,.033,.011],8,3)

    # Working lips, a belly harness and a real eyelet for the bridle.
    lips=c.make(prefix+'Lips',body,(0,-.09,.308))
    lips.ball(('531b33',.55,.0),(0,.0,0),(.067,.041,.023),12)
    lips.hoop((lip,.36,.04),(0,0,.009),.065,.038,.013,16)
    lips.ball(('ff8559',.29,.12),(0,-.026,.018),(.049,.016,.015),9)
    body.hoop((mark,.38,.07),(0,-.196,.006),.243,.224,.029,23,(pi/2,0,0))
    body.tube(LIVERY,[(0,-.191,.218),(0,-.264,.162),(0,-.319,.043)],.037,8,2)
    body.ball(GOLD,(0,-.294,.096),(.073,.055,.051),10,6)
    body.hoop(BRASS,(0,-.352,.068),.042,.044,.013,14)
    # Distinct silhouettes: coxcomb, water lily, two sensory whiskers, top hat.
    crest_joint=c.make(prefix+'Crest',body,(0,.298,-.016))
    if seat==0:
        for i in range(3):
            crest_joint.tube((crest,.36,.11),[(0,-.018,.127-.105*i),(0,.098-.014*i,.094-.134*i),
                (0,.145-.026*i,.002-.132*i)],[.058,.064,.006],8,3)
    elif seat==1:
        for j in range(6):
            a=tau*j/6
            crest_joint.ball(('ff4777',.36,.1),(-.143+.104*cos(a),.018+.099*sin(a),.091),
                             (.105,.061,.063),11,7,(0,0,a))
        crest_joint.ball(('ffe06e',.31,.11),(-.143,.029,.135),(.085,.084,.063),12)
    elif seat==2:
        for i in [-1,1]:
            crest_joint.tube((crest,.4,.12),[(i*.068,-.024,0),(i*.113,.113,.02),(i*.19,.156,.054)],[.026,.018,.009],8,3)
            crest_joint.ball(HOT,(i*.19,.156,.054),.046,10)
    else:
        crest_joint.lathe(INK,(.021,-.018,.028),[(0,.176),(.038,.186),(.045,.127),(.162,.143),(.198,.128)],16,rot=(0,0,-.17))
        crest_joint.lathe(GOLD,(.021,-.018,.028),[(.045,.133),(.09,.134)],16,rot=(0,0,-.17),caps=False)
        body.hoop(LIGHT,(.13,.098,.373),.118,.119,.012,21)
        for i in [-1,1]:
            body.tube(BLACK,[(i*.01,-.044,.342),(i*.074,-.028,.353),(i*.158,-.05,.34),(i*.192,-.003,.317)],
                      [.009,.035,.017,.001],9,4)
    return body
