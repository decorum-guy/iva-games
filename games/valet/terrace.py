# The top floor of a hotel balancing on a tower of suitcases.
camera(1200,2400,1584,49)
sea=mat('Infinite swimming pool','00bfdd',.29,.17)
water=sea.node_tree.nodes.get('Principled BSDF').inputs
water['Emission Color'].default_value=(.0,.37,.53,1)
water['Emission Strength'].default_value=.68
floor=mat('Pistachio vanilla terrazzo','ffe2b7',.38,0,.12)
rim=mat('Biscuit','efad75')
tile=mat('Apricot sherbet','ffcea1')
lightTile=mat('Cream terrazzo','ffebc5')
box((0,0,-410),(2800,2800,18),sea)
for i in range(390):
    x=rand.uniform(-705,705);y=rand.uniform(-220,900)
    oval((x,y,-399),(rand.uniform(2,35),rand.uniform(.65,3.8),.9),rand.choice([ice,white,ice,ice,ice]))
# Fluffy wave caps, each rising from a different height.
def puff(x,y,z,r):
    for j in range(10):
        a=j*2.4
        f=rand.uniform(.32,.68)*r
        oval((x+.85*r*cos(a),y+.34*r*sin(a),z+rand.uniform(-.2,.3)*r),(f,f*.9,f),white)
    oval((x,y,z),(.88*r,.74*r,.74*r),white)
for x,y,z,r in [(-580,611,-182,86),(-358,690,-232,87),(-200,618,-60,48),(424,661,-156,112),
                (589,344,-90,54),(-619,206,-146,51),(-531,-170,-144,82),(538,-100,-155,58),
                (603,-330,-134,99),(-391,-276,-135,74),(311,-300,-153,65),(0,719,-201,153)]:
    puff(x,y,z,r)
def awning(x,y,z,n,w,m):
    for i in range(n):
        xx=x+(i-(n-1)/2)*w
        col=m if i%2==0 else cream
        box((xx,y,z),(w+1,36,12),col,5,(.41,0,0))
        oval((xx,y-17,z-9),(.55*w,6,9),col)
def dome(x,y,z,r,m):
    # Concave neck and a balloon bulge, with chased vertical ribs.
    profile=[(.57,0),(.66,.09),(.87,.25),(.99,.48),(1,.67),(.91,.91),(.76,1.08),(.44,1.3),(.22,1.49),(.06,1.75),(.01,1.8)]
    obj(lathe(profile,64),(x,y,z),m,(r,r,r))
    for j in range(12):
        a=tau*j/12
        path([(x+r*q*cos(a),y+r*q*sin(a),z+r*h) for q,h in profile],.028*r,gold)
    ring((x,y,z),r*.65,r*.065,gold)
    ball((x,y,z+1.79*r),.12*r,gold)
    rod((x,y,z+1.98*r),.032*r,r*.47,gold)
    ball((x,y,z+2.21*r),.07*r,sugar)
def tilt_group(old,p,angle):
    from mathutils import Matrix
    t=Matrix.Translation(p)
    transform=t@Matrix.Rotation(angle,4,'X')@t.inverted()
    b.context.view_layer.update()
    for o in set(S.objects)-old:o.matrix_world=transform@o.matrix_world
def tower(x,y,r,z,m):
    old=set(S.objects)
    rod((x,y,z-86),r*.79,168,cream)
    for h,col in [(0,gold),(-8,coral),(-49,gold),(-55,peach),(-86,gold)]:
        rod((x,y,z+h),r*.9,8,col)
    for j in range(10):
        a=tau*j/10
        for d in [-30]:
            oval((x+r*.77*cos(a),y+r*.77*sin(a),z+d),(4,r*.15,14),indigo,(0,0,a))
            oval((x+r*.8*cos(a),y+r*.8*sin(a),z+d-2),(4,r*.105,10),ice,(0,0,a))
    dome(x,y,z,r,m)
    tilt_group(old,(x,y,0),-.68)
def palm(x,y,z,r):
    # Bent trunk and individually notched fronds.
    for j in range(7):
        rod((x+4*sin(j*.64),y,z+j*r*.11),r*(.122-j*.006),r*.15,copper if j%2 else apricot)
    z+=r*.78
    for j in range(10):
        a=j*2.4
        l=rand.uniform(.77,1.14)*r
        def pos(t,w,h=0):
            return (x+l*(t*cos(a)-w*sin(a)),y+l*(t*sin(a)+w*cos(a)),z+l*(.35*sin(t*pi)-t*.17+.1*(j%3)+h))
        verts=[];faces=[]
        for k in range(17):
            t=k/16;w=.16*sin(t*pi)**.65
            if k in [6,10,13]:w*=.33
            verts.extend([pos(t,-w,-w*.45),pos(t,0,.03),pos(t,w,-w*.45)])
            if k:
                for q in range(2):
                    i=k*3+q;faces.append((i-3,i,i+1,i-2))
        ob=obj(make('Frond',verts,faces),(0,0,0),leaf[j%4])
        ob.modifiers.new('Plump','SOLIDIFY').thickness=1.6
        path([pos(k/16,0,.035) for k in range(16)],.81,leaf[1])
    for i in range(3):ball((x-8+i*8,y-6,z+8+i%2*4),8,apricot)
def parasol(x,y,z,r,m):
    rod((x,y,z-22),3,50,gold)
    for k in range(12):
        a=k*tau/12
        ob=obj(make('Parasol',[(0,0,18),(r*cos(a),r*sin(a),0),(r*cos(a+pi/6),r*sin(a+pi/6),0)],[(0,1,2)]),(x,y,z),m if k%2 else cream)
        ob.modifiers.new('Canvas','SOLIDIFY').thickness=2
    ball((x,y,z+18),5,gold)
def flower(x,y,z,r,m):
    for j in range(5):
        a=tau*j/5
        oval((x+.54*r*cos(a),y+.54*r*sin(a),z),(.58*r,.33*r,.26*r),m,(0,-.3,a))
    ball((x,y,z+2),r*.34,honey)
# Candy-striped main facade and ornate hotel sign.
box((0,356,-74),(666,76,210),peach,36)
for z in [8,25]:
    box((0,350,z),(675,84,12),gold,6)
    box((0,349,z+8),(666,80,8),cream,3)
for i in range(-10,11):
    x=i*33
    if abs(i) in [5,6,8,10]:continue
    box((x,315,35),(22,18,38),cream,8)
    box((x,307,34),(16,8,33),glass,4)
    rod((x,302,33),1,30,gold)
    if i%2==0:box((x,363,36),(31,58,8),peach,4)
for s in (-1,1):
    tower(s*180,349,41,57,ice)
    tower(s*334,351,39,48,coral)
    tower(s*251,380,29,53,honey)
    awning(s*252,318,34,7,13,coral)
    palm(s*410,375,-47,76)
    # A rooftop sun deck on each side.
    rod((s*487,225,-43),65,57,peach)
    ring((s*487,225,-14),62,5,gold)
    parasol(s*499,247,13,50,coral)
    parasol(s*491,179,5,28,ice)
# The bell that calls the luggage.
old=set(S.objects)
rod((0,383,80),83,23,indigo)
rod((0,383,93),76,10,gold)
oval((0,383,94),(70,70,53),gold)
ring((0,383,104),68,3,cream)
rod((0,383,150),6,20,indigo)
rod((0,383,161),22,10,coral)
tilt_group(old,(0,363,78),-.48)
for o in set(S.objects)-old:
    o.location.y=352+(o.location.y-363)*.78
    o.location.z=83+(o.location.z-78)*.78
    o.scale*=.78
for j in range(13):
    a=pi*j/12;ball((107*cos(a),358+78*sin(a),83+48*sin(a)),5,sugar)
# Recessed windows beneath the smaller cupolas.
for side in [-1,1]:
    box((side*251,354,51),(40,49,29),cream,7)
    for k in (-1,0,1):box((side*251+k*11,342,64),(7,23,9),lagoon,3)
    awning(side*119,335,31,4,10,honey)
    # Portholes on the balcony walls.
    for j in range(5):
        a=pi*(1.12+.175*j)
        ball((side*487+64*cos(a),225+64*sin(a),-36),6,gold)
# Marquee in a nearly camera-facing plane.
ang=.81
box((0,313,63),(282,67,15),gold,7,(ang,0,0))
box((0,306,69),(272,58,14),red,7,(ang,0,0))
box((0,301,73),(265,49,10),coral,5,(ang,0,0))
font=b.data.curves.new('Grand Riviera','FONT')
font.body='RIVIERA';font.align_x='CENTER';font.align_y='CENTER'
font.size=44;font.space_character=1.25;font.extrude=3;font.bevel_depth=1.25
obj(font,(0,294,80),cream,rotation=(ang,0,0))
for s in [-1,1]:
    for j in range(3):ball((s*119,294+9*(j-1),80+10*(j-1)),4,sugar)
awning(0,311,24,17,13,ice)
# The deck is a giant rounded trunk with a layered edge.
box((0,0,-115),(944,646,220),coral,38)
box((0,0,-32),(957,655,42),red,19)
box((0,0,-13),(949,644,16),gold,7)
box((0,0,-6.05),(907,607,12),floor,4)
for i in range(12):
    for j in range(8):
        if (i+j)%2==0:box((-412.5+75*i,-262.5+75*j,-.06),(74.3,74.3,.14),lightTile)
for j in range(24):
    a=tau*j/24
    # Sun inlay in the terrazzo, without changing collision geometry.
    l=204 if j%2 else 247
    pts=[(d*cos(a+q),d*sin(a+q),.08) for d,q in [(70,-.121),(l,0),(70,.121)]]
    obj(make('Sunbeam',pts,[(0,1,2)]),(0,0,0),tile)
for r in [89,95]:ring((0,0,.01),r,1.5,rim,n=128)
for w,h,c in [(410,260,rim),(401,251,tile)]:
    path([(w-50,h,0),(w,h-50,0),(w,50-h,0),(w-50,-h,0),(50-w,-h,0),(-w,50-h,0),(-w,h-50,0),(50-w,h,0),(w-50,h,0)],1.5,c)
for s in [-1,1]:
    for i in range(-12,13):
        box((36*i,311*s,2),(36,22,17),[cream,coral,coral][i%3],6)
    for i in range(-8,9):
        box((461*s,i*36,2),(22,36,17),[cream,ice,ice][i%3],6)
    for j in [-1,1]:
        rod((s*462,j*313,1),20,20,gold)
        ball((s*462,j*313,14),12,honey)
    # Bellhop's grand entrance.
    box((241*s,-344,-29),(297,55,59),cream,16)
    box((241*s,-343,0),(288,44,12),leaf[2],6)
    for j in range(44):
        x=s*(103+rand.random()*275)
        y=-344+rand.uniform(-15,15)
        ball((x,y,4),rand.uniform(8,15),rand.choice(leaf))
        if j%2==0:flower(x,y,17,rand.uniform(7,14),rand.choice([pink,coral,cream]))
    palm(440*s,-395,-42,90)
    parasol(324*s,-403,-18,42,coral if s>0 else ice)
    rod((s*431,-380,-88),86,112,cream)
    ring((s*431,-380,-31),82,5,gold)
    for j in range(4):flower(s*(375+j*34),-395,-20,15,coral)
    # Clasp and the giant carrying handle on both side panels.
    box((480*s,0,-46),(36,118,74),gold,13)
    for y in [-50,50]:rod((498*s,y,-18),9,25,copper)
    path([(497*s,-50,-9),(515*s,-45,10),(521*s,0,12),(515*s,45,10),(497*s,50,-9)],9,indigo)
# Two enormous brass keys dangling off the eaves.
for s in [-1,1]:
    old=set(S.objects)
    ring((s*429,445,-12),34,8,gold)
    ring((s*429,445,-12),22,3,honey)
    for x,y in [(0,33),(-28,-19),(28,-19)]:ball((s*429+x,445+y,-12),10,gold)
    box((s*429,355,-12),(17,137,15),gold,6)
    box((s*429,390,-12),(32,13,20),coral,6)
    for i in [0,1]:box((s*444,308+i*22,-12),(29,13,15),gold,4)
    for a in set(S.objects)-old:
        from mathutils import Matrix
        centre=Vector((s*429,445,-12))
        a.location=centre+Matrix.Rotation(s*.91,3,'Z')@(a.location-centre)+Vector((s*12,-42,122))
        a.rotation_euler.z=s*.91
for i in range(9):
    box((0,-334-i*14,-8-i*6),(196+6*i,17,14),cream,3)
    box((0,-334-i*14,0-i*6),(115+5*i,17,15),coral,3)
    for s in (-1,1):
        box(((49+i*2.5)*s,-334-i*14,8-i*6),(3,16,2),gold)
        if i%2==0:
            rod((s*(84+i*3),-334-i*14,13-i*6),5,37,gold)
            ball((s*(84+i*3),-334-i*14,33-i*6),8,gold)
for s in [-1,1]:
    path([(s*(84+6*i),-334-28*i,26-12*i) for i in range(5)],3,red)
