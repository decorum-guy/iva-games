# Coachbuilder and the Riviera's commissionaire, executed in art.py.
paints=[mat(c,.24,.2,.9) for c in ('f31e24','009dff','ffae00','952fe6')]
def cabrio(p):
    old=set(S.objects)
    # Long hood, wraparound running boards and a stepped belt line.
    box((0,0,6),(72,32,8),black,3)
    box((0,0,9),(77,34,11),p,5)
    box((0,0,14),(76,34.8,2),chrome,.95)
    box((0,0,16),(76,34,5),p,2)
    box((20,0,18),(34,31,7),p,3.4)
    box((-28,0,18),(20,30,6),p,2.95)
    box((-7,0,19),(28,29,3),leather,1.4)
    box((-18,0,21),(5,30,4),ivory,1.8)
    for s in [-1,1]:
        box((0,s*16,17),(76,5.4,8),p,2.6)
        oval((-24,s*16,20),(16,2.6,4.2),p)
        oval((21,s*16,19),(17,2.6,3),p)
        path([(-37,s*16,22),(-32,s*16,23.5),(-24,s*16,24.2),(-12,s*16,21.8),(5,s*16,21),(24,s*16,22.2),(37,s*16,20)],.65,chrome)
        box((-5,s*18.6,17),(5,1,1.3),chrome,.4)
        box((-7,s*7,20),(12,12,4),ivory,1.7)
        box((-13,s*7,23),(4,12,10),ivory,1.8,(0,-.17,0))
        for k in range(-2,3):box((-10.9,s*7+k*2,24),(.6,1.3,6),leather,.22,(0,-.17,0))
        for x in [-24,24]:
            rod((x,s*16,7.3),7.3,4,black,(pi/2,0,0))
            rod((x,s*18.2,7.3),5.6,.6,ivory,(pi/2,0,0))
            oval((x,s*18.65,7.3),(3.8,.85,3.8),chrome)
            oval((x,s*19.4,7.3),(1.4,.4,1.4),p)
        box((s*38.3,0,8),(3.1,36,3.6),chrome,1.45)
        for y in [-10,10]:box((s*39,y,8),(3,2,6),gold,.9)
        for y in [10,15]:
            rod((37.2,s*y,17.4),2.62,2,chrome,(0,pi/2,0))
            oval((38.3,s*y,17.4),(1.1,2.1,2.1),ivory)
        oval((-38,s*15,18),(2,2,4),ruby)
        oval((6,s*18.8,22),(2,1.7,1.3),chrome)
        box((22,s*8,21.5),(24,.7,.7),chrome,.28)
        box((6,s*14,25),(1.2,1.2,12),chrome,.5,(0,-.49,0))
    box((38,0,13),(2,22,6),black,.85)
    for z in range(11,17,2):box((39,0,z),(.8,21,.58),chrome,.2)
    box((39.5,0,9),(.8,9,3.6),ivory,.3)
    box((38.6,0,18),(1,4,1.7),gold,.4)
    oval((32,0,22),(4,.9,1),gold)
    box((5.9,0,25),(1,28,11),pool,.42,(0,-.49,0))
    box((3.3,0,30),(1.6,29,1.4),chrome,.57)
    ring((.5,7,24),3.7,.65,black,(0,1.15,0))
    box((-21,0,22),(4,26,4),night,1.8)
    # Make a linked, evaluated copy for each turntable position.
    parts=list(set(S.objects)-old)
    b.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    b.context.view_layer.objects.active=parts[0]
    b.ops.object.convert(target='MESH')
    b.ops.object.join()
    o=b.context.object
    b.ops.object.origin_set(type='ORIGIN_CURSOR')
    o.name='Lido Spider'
    return o
def porter(x,y):
    skin=mat('cb804e');hair=mat('3c231f')
    def at(a,b,z):return (x+a,y+b,z)
    for i in [-1,1]:
        oval(at(3*i,-1.7,1.9),(2.7,5,1.95),black)
        rod(at(3*i,0,10),2.55,17,night)
        box(at(i*5.45,0,10),(.45,1,14),gold,.1)
        oval(at(i*7.1,0,25),(2.3,2.9,6.35),ruby,(0,-i*.18,0))
        oval(at(i*6.4,0,31),(3,3.5,1),gold)
        rod(at(i*8,0,20),2.3,2.4,gold)
        oval(at(i*8,-.4,17),(2.15,2.4,3),ivory)
    box(at(0,0,24),(13,9,17),ruby,3)
    box(at(0,0,20),(13.6,9.5,1.8),black,.6)
    box(at(0,-4.8,20),(4,.6,2),gold,.27)
    for z in range(23,32,3):
        for i in [-1,1]:oval(at(2*i,-4.6,z),(.67,.6,.67),gold)
    rod(at(0,0,32),4.3,2.3,gold)
    oval(at(0,0,39),(7.7,6.6,8),skin)
    oval(at(0,1.9,41),(8.2,6.5,7.6),hair)
    for i in [-1,1]:
        oval(at(i*7.5,0,38),(1.6,1.8,2.3),skin)
        oval(at(i*2.85,-6,39.8),(.65,.66,1.1),black)
        oval(at(i*2.8,-5.7,42),(1.8,.69,.52),hair,(0,.16*i,0))
        oval(at(i*2.4,-6.5,36.3),(3,.88,1.1),hair,(0,-.23*i,0))
    oval(at(0,-6.6,38),(2,1.8,1.64),skin)
    rod(at(0,0,47),7,6,ruby);ring(at(0,0,45),7,.54,gold)
    ring(at(0,0,49),7,.48,gold)
    oval(at(0,-7,44),(6,3,.6),black);oval(at(0,-7,47),(1.55,.62,1.55),gold)
    box(at(8,0,9),(7,5,9),leather,1)
    ring(at(8,0,14),2,.5,gold,(pi/2,0,0))
if kind=='fleet':
    for j,p in enumerate(paints):
        car=cabrio(p)
        for k in range(32):
            a=car if k==0 else car.copy()
            if k:S.collection.objects.link(a)
            a.rotation_euler.z=-2*pi*k/32
            a.location=((k%16-7.5)*110,(3.5-j*2-k//16)*110/.925-6,0)
    camera(1760,3072,1536)
    S.cycles.samples=6
else:
    car=cabrio(paints[0]);car.rotation_euler.z=-.66;car.location=(-11,-5,0)
    porter(40,11)
    camera(128,1408,880,1.08,(0,0,20))
    S.cycles.samples=20
save()
