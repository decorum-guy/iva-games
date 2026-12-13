# Four caricature convertible bodies on a shared elastic tyre bogie.
from mathutils import Matrix
C=.655;D=sqrt(1-C*C)
candy=[mat('Cherry drop','ff2436',.18,.19,.64),mat('Blue dolphin','0088ff',.17,.23,.7),
       mat('Lemon cab','ffbc08',.2,.19,.62),mat('Violet parfait','af30ff',.21,.2,.6)]
trim=[red,lagoon,apricot,berry]
def wheels():
    for s in [-1,1]:
        for x in [-20,20]:
            y=26*s
            rod((x,y,11.5),12,10,night,(pi/2,0,0))
            ring((x,y+s*4.8,11.5),8.6,2.1,cream,(pi/2,0,0))
            oval((x,y+s*5.4,11.5),(6,2.6,6),gold)
            ball((x,y+s*7,11.5),2,coral)
    box((0,0,8),(60,44,9),indigo,4)
skin=mat('Holiday tan','ffae70',.45)
nose=mat('Sunburn','ff7253',.31)
uniform=mat('Concierge teal','08636d')
# Each chauffeur gets a turned-up moustache, hotel cap and silk scarf.
def chauffeur(i):
    colour=[uniform,red,berry,lagoon][i]
    hat=[honey,ice,cream,pink][i]
    oval((-7,0,36),(12,14,13),colour)
    ring((7,0,36),9,1.3,night,(0,1.16,0))
    for sign in (-1,1):
        beam((-6,12*sign,37),(6,9*sign,36),4,colour)
        ball((6,9*sign,37),4,white)
        ball((-6,13*sign,51),4.5,skin)
        ball((-5,15*sign,51),2.6,nose)
    oval((-5,0,52),(13.7,14,14.2),skin)
    oval((-11,0,55),(11,14.4,11.4),night)
    oval((7.3,0,47),(2.4,5.9,5.1),indigo)
    oval((9.5,0,45),(1.2,3.8,1.9),coral)
    for sign in (-1,1):
        y=5*sign
        oval((7,y,55),(3.8,4.35,5.7),white,(0,.15,0))
        oval((10.2,y,55),(2,2.2,3.4),night)
        ball((12,y-.6,56.5),.94,white)
        oval((6.2,y,60),(2.5,5.2,1.55),night,(sign*.24,0,0))
        oval((10,7*sign,49),(3,7.4,3.6),night,(sign*-.09,0,0))
        path([(10,10*sign,48),(10,14*sign,48),(9,17*sign,50),(8,18*sign,53)],1.9,night)
        ball((4,sign*10,50),3.7,nose)
    oval((13,0,52),(6.1,5,4.9),nose)
    # Piped fez above the bushy eyebrows.
    rod((-7,0,66),12.2,10,colour)
    oval((2,0,62),(12,15,2.2),night)
    for h in (62,70.5):ring((-7,0,h),12,.94,gold)
    oval((5.5,0,66),(2,3.1,3.1),hat)
    ball((-7,0,72),2.2,gold)
    ring((-6,0,41),11.5,2.3,hat)
    for sign in [-1,1]:
        oval((-16,sign*14,40),(12.8,3.8,2.3),hat,(0,-.2,sign*-.29))
def shell(i):
    chauffeur(i)
    p=candy[i];q=trim[i]
    # Tub, belt line, exaggerated fenders, bench and tinted screen.
    oval((0,0,15),(37,27,11),q)
    box((0,0,17),(68,47,19),p,9)
    oval((17,0,24),((20,17,19,21)[i],21,(7,9,6,9)[i]),p)
    box((-7,0,25),(29,36,7),night,3)
    box((-10,0,26),(19,30,6),leather,3)
    for s in [-1,1]:
        y=s*22
        oval((-19,y,19),(17,9,12),p)
        oval((19,y,20),(16,8,11),p)
        box((0,24*s,17),(48,7,9),p,3)
        path([(-31,s*27,17),(-18,s*30,17),(7,s*28,17),(26,s*28,17)],1.35,gold)
        box((-14,8*s,29),(6,13,9),cream,2.9,(0,-.17,0))
        oval((7,s*27,27),(3,4,3),gold)
        oval((6,s*28,27),(2.9,3,2),ice)
    oval((7,0,31),(6,21,9),glass,(0,-.28,0))
    path([(4.9,y,31+8.8*sqrt(max(0,1-(y/21)**2))) for y in range(-21,22,3)],1.35,cream)
    # Bug-eyed headlamps with brass rims, a grinning grille.
    box((35,0,14),(6,32,8),indigo,2.95)
    for j in range(-3,4):box((38,j*3.8,14),(1.6,2,5),cream,.7)
    for s in [-1,1]:
        y=(15,17,16,15)[i]*s
        oval((29,y,25),(8,8,8),q)
        oval((32,y,27),(7,7,7),gold)
        oval((35,y,29),(5.4,5.5,5.5),cream)
        oval((37,y,31.8),(2.9,3.8,3.6),night)
        ball((38,y-1.6,34),1.55,white)
        oval((-34,y,20),(4,6,5),coral)
    path([(34,-20,11),(39,-9,10),(40,0,9),(39,9,10),(34,20,11)],2.3,gold)
    if i==0:
        # Red thunderbird with winged white fins.
        for s in [-1,1]:
            oval((-22,s*25,25),(17,5,8),p,(0,.38,-s*.17))
            path([(-34,s*27,33),(-28,s*26,33),(-12,s*23,26)],1.9,cream)
            box((23,s*5,30.5),(20,4,2),cream,1)
        oval((32,0,29),(7,3,3),gold)
    if i==1:
        # Bubble roadster, jet nacelles and double dorsal fins.
        for s in [-1,1]:
            oval((-5,27*s,25),(27,5,7),ice,(0,.16,0))
            for j in range(3):
                oval((-18+j*6,s*29,28),(14-j*2,4,3),cream,(0,.32,s*(-.47)))
            rod((-30,23*s,23),7,8,gold,(0,pi/2,0))
            ball((-34,23*s,23),5,ice)
        oval((21,0,32),(13,8,4),ice)
        oval((24,0,35),(6,3,2),white)
    if i==2:
        # Squared yellow taxi with checkerboard rear deck.
        box((-17,0,25),(33,46,12),p,5)
        for s in [-1,1]:
            for j in range(9):
                box((-18+j*4,24*s,28),(4,5,3),night if j%2 else cream)
            oval((-17,s*25,23),(15,8,6),honey)
        box((19,0,31),(9,20,5),indigo,2)
        box((19,0,34),(8,16,4),sugar,1.8)
        for j in range(-1,2):box((19,j*4,36),(5,2,1),night)
    if i==3:
        # Long purple phaeton with swept wing arches and a crown.
        for s in [-1,1]:
            oval((-17,s*26,26),(20,7,6),p,(0,.22,-s*.23))
            for j in range(3):
                ball((-27+j*7,s*(28-j*2),32-j),3.7,gold)
            path([(31,s*22,22),(19,s*25,30),(10,s*26,29),(4,s*24,23)],2.5,gold)
        for j in [-1,0,1]:
            ball((23+4*(1-abs(j)),7*j,33),4,gold)
        box((20,0,32),(6,21,5),gold,2)
def trunk(x,y,z,l,w,h,m):
    box((x,y,z),(l,w,h),m,min(l,w,h)*.22)
    for s in [-1,1]:
        box((x,y+s*w*.31,z),(l+1.4,3,h+1.4),copper,1.2)
        box((x+.4,y+s*w*.31,z+h*.5),(4,4,2.7),gold,.9)
        for a in [-1,1]:
            oval((x+s*l*.41,y+a*w*.43,z+.36*h),(2.8,3,2.6),gold)
    path([(x-l*.48,y-5,z),(x-l*.67,y-5,z),(x-l*.67,y+5,z),(x-l*.48,y+5,z)],1.6,night)
def baggage(i):
    if i==0:
        trunk(0,0,-1,22,39,12,ice)
        trunk(0,0,11,17,29,11,honey)
        oval((0,0,17),(4,5,1.1),coral)
        # A pink flamingo swimming ring riding the stack of travel cases.
        ring((0,0,22),10,3.8,pink)
        path([(0,9,23),(1,12,30),(1,11,34),(3,8,36)],2.8,pink)
        oval((3,7,36),(4.5,5,4.2),pink)
        oval((6,4,35),(3.2,4,2.1),apricot)
        ball((8,2,34),2,night)
        ball((6.4,8,37),1.25,night)
    if i==1:
        trunk(0,0,-1,22,38,12,coral)
        # Orange swim ring.
        ring((0,0,10),10.5,4.6,apricot)
        for j in range(4):
            a=pi*j/2
            oval((10.5*cos(a),10.5*sin(a),10),(5,3,5),white,(0,0,a))
    if i==2:
        trunk(0,0,0,21,38,14,berry)
        # An entire surfboard is strapped across the boot.
        oval((0,0,9),(8,31,3),ice,(0,0,.12))
        for s in [-1,1]:box((0,s*12,11),(15,3,2),coral,1)
    if i==3:
        trunk(0,0,-2,23,36,11,pink)
        rod((0,0,10),13,14,apricot)
        rod((0,0,16),15,5,cream)
        ring((0,0,19),10,1.6,pink)
leather=mat('Orange leather','cb653a')
def group(name,fn):
    old=set(S.objects);fn()
    parts=set(S.objects)-old
    coll=b.data.collections.new(name)
    for o in parts:
        coll.objects.link(o);S.collection.objects.unlink(o)
    return coll
def instance(coll,k,row,angle,z):
    a=b.data.objects.new(coll.name,None);S.collection.objects.link(a)
    a.instance_type='COLLECTION';a.instance_collection=coll
    a.rotation_euler.z=angle
    a.location=((k-7.5)*144,(9-row)*144/C-D*z/C,0)
def sheet(coll,row,z):
    for k in range(32):instance(coll,k%16,row+k//16,-tau*k/32,z)
for i in range(4):
    sheet(group('Coach '+str(i),lambda:shell(i)),i*2,36)
    sheet(group('Cargo '+str(i),lambda:baggage(i)),8+i*2,12)
sheet(group('Springs',wheels),16,36)
def airborne(i):
    trunk(0,0,0,41,57,32,[coral,ice,honey,berry][i])
    # Traveler decals.
    oval((1,-7,16),(7,5,1.5),cream)
    box((-4,7,16),(12,7,2),pink if i%2 else ice,1,(0,0,.32))
    for j in [-1,1]:
        box((14,9*j,17),(5,6,4),gold,1.5)
for i in range(4):instance(group('Flying case',lambda:airborne(i)),i,18,pi/2,0)
def wing():
    for j in range(4):
        oval((j*5,12-j*6,j*3),(20-j*2,5,4),white,(0,.38,.72-j*.21))
    oval((3,0,0),(11,12,6),cream)
instance(group('Angel wing',wing),4,18,0,0)
camera(19*144,3584,4256)
