"""The pear-shaped concert grand and its disgruntled resident, Signor Pinza."""
from enamel import (GOLD, BRASS, LIGHT, PEARL, INK, BLACK, BONE, WHITE, PUPIL,
                    PORCELAIN, PATINA, LOBSTER, ROUGE, MELON, MAHOGANY, PUNCH, softpath)

def pinza(c,case):
    crab=c.make('Pinza',case,(-.695,.39,.256))
    crab.ball(ROUGE,(0,.095,-.018),(.274,.166,.167),18)
    crab.ball(LOBSTER,(0,.127,.019),(.273,.158,.147),20)
    crab.ball(MELON,(0,.045,.089),(.193,.071,.071),14)
    for i in [-1,1]:
        for j in range(3):
            p=(i*(.255+j*.033),.009+j*.018,.082-j*.08)
            crab.tube(LOBSTER,[(i*.138,.078,.0),p,(i*(.251+.053*j),-.079,.138-j*.081)],[.035,.029,.006],7,2)
            crab.ball(ROUGE,p,.032,8)
        crab.tube(ROUGE,[(.085*i,.159,.079),(.115*i,.278,.1)],.038,10)
        eye=c.make('CrabEye'+str(i+1),crab,(.108*i,.279,.11))
        eye.ball(LOBSTER,(0,0,0),(.106,.109,.081),14)
        eye.ball(PEARL,(0,.004,.046),(.088,.09,.071),14)
        eye.ball(PUPIL,(-i*.012,-.011,.108),(.054,.058,.031),13)
        eye.bead(WHITE,(-i*.012-.019,.012,.135),.016)
        eye.tube(INK,[(-i*.065,.075,.106),(i*.004,.091,.092),(i*.067,.063,.078)],
                 [.008,.023,.004],7,3)
        crab.ball(PUNCH,(i*.175,.133,.139),(.041,.02,.012),9)
        # Shirt and bow tie.
        crab.ball(INK,(i*.055,.004,.17),(.069,.048,.024),11,7,(0,0,i*.16))
        arm=c.make('Pincer'+str(i+1),crab,(.209*i,.095,.085))
        arm.tube(ROUGE,[(0,0,0),(.131*i,.013,.067),(.16*i,.009,.22)],[.039,.044,.036],9,2)
        arm.ball(MELON,(.131*i,.013,.067),.049,9)
        arm.ball(LOBSTER,(i*.161,.009,.228),(.095,.108,.122),14)
        arm.tube(LOBSTER,[(.141*i,.032,.279),(.104*i,.022,.354),(.072*i,-.039,.379)],
                 [.073,.046,.006],9,3)
        finger=c.make('Snip'+str(i+1),arm,(.2*i,.016,.261))
        finger.tube(LOBSTER,[(0,.0,0),(.04*i,.006,.052),(.033*i,-.049,.101),(-.012*i,-.078,.11)],
                    [.036,.043,.028,.002],9,2)
        arm.tube(('ffb078',.26,.0),[(.15*i,.092,.218),(.162*i,.1,.245),(.17*i,.088,.277)],[.001,.011,.002],5,2)
    crab.ball(LIGHT,(0,.004,.185),(.029,.032,.022),10)
    crab.tube(MAHOGANY,[(-.07,.132,.167),(-.022,.113,.171),(.026,.109,.171),(.065,.127,.166)],.01,7,2)
    # Miniature conductor's tails, a lopsided top hat.
    crab.lathe(INK,(-.045,.336,.016),[(.0,.12),(.026,.13),(.032,.082),(.132,.101),(.149,.091)],15,rot=(0,0,.29))
    crab.lathe(GOLD,(-.045,.336,.016),[(.04,.089),(.078,.096)],15,rot=(0,0,.29),caps=False)
    return crab

def piano(c):
    root=c.make('Grand')
    # Long curved tail. The leading left and right shoulders and both front legs
    # reach the corners of the 2.80 by 1.00 m contact envelope.
    outline=[(1.37,.17),(1.32,.292),(1.15,.366),(.92,.378),(.61,.316),(.39,.297),
             (.21,.336),(.018,.443),(-.071,.461),(-.159,.449),(-.218,.362),(-.304,.284),
             (-1.272,.284),(-1.35,.245),(-1.376,.138),(-1.376,-.366),(-1.276,-.485),
             (-.974,-.506),(.87,-.511),(1.178,-.452),(1.34,-.3),(1.374,-.082)]
    form=[tuple(v) for v in softpath(outline[-2:]+outline+outline[:2],3)[6:-4]]
    root.slab(BRASS,(0,.033,0),form,.069,.021)
    root.slab(PORCELAIN,(0,.191,0),form,.314,.031)
    root.slab(BONE,(0,.34,0),form,.039,.013)
    root.slab(GOLD,(0,.376,0),form,.046,.012)
    root.slab(MAHOGANY,(0,.396,0),form,.024,.01)
    lid=c.make('Lid',root,(0,.421,-.454))
    lid.slab(PEARL,(0,.029,.454),form,.096,.024)
    lid.slab(LIGHT,(0,-.013,.454),form,.021,.005)
    for x in [-1.22,-.28,.7]:
        root.box(BRASS,(x,.405,-.5),(.185,.094,.049),.016)
        root.tube(GOLD,[(x-.096,.41,-.526),(x+.096,.41,-.526)],.023,8)
    # Separate keys hinge at the action, not at their fronts.
    root.box(BONE,(-.754,.099,.462),(1.293,.116,.451),.025)
    root.box(BRASS,(-.755,.077,.68),(1.291,.035,.021),.008)
    root.box(INK,(-.751,.164,.499),(1.204,.056,.354),.004)
    root.box(MAHOGANY,(-.751,.282,.289),(1.186,.097,.06),.008)
    for x in [-1.345,-.158]:
        root.box(PORCELAIN,(x,.238,.462),(.097,.34,.461),.026)
        root.box(GOLD,(x,.403,.467),(.092,.014,.429),.006)
    for i in range(13):
        x=-.751+(i-6)*.0834
        key=c.make('Ivory'+str(i),root,(x,.265,.279))
        key.box(PEARL,(0,-.048,.204),(.0782,.104,.409),.007,(.21,0,0),1)
        if i%7 not in (2,6) and i<12:
            key.box(BLACK,(.042,.003,.122),(.049,.073,.247),.008,(.21,0,0),1)
    for i in range(9):
        x=.715+.045*i
        root.bead(GOLD,(x,.24,.352+(x-.72)*.08),.018)
    # Oval cartouche and a tiny lyre in relief in the polished cheek.
    root.ball(BRASS,(.295,.212,.356),(.124,.112,.049),16)
    root.ball(PATINA,(.295,.212,.382),(.109,.094,.038),16)
    root.hoop(LIGHT,(.295,.212,.411),.094,.085,.011,19)
    for i in [-1,1]:
        root.tube(LIGHT,[(.295+i*.062,.26,.417),(.295+i*.049,.203,.423),(.295,.17,.422)],
                  [.009,.014,.009],7,3)
    for j in range(3):
        x=.295+(j-1)*.025
        root.tube(GOLD,[(x,.18,.424),(x,.249,.424)],.004,5)
    root.tube(LIGHT,[(.24,.249,.422),(.36,.249,.422)],.007,7)
    for x,z in [(-1.275,.596),(-1.207,-.353),(1.24,.154),(.953,-.375)]:
        root.lathe(BONE,(x,0,z),[(-.124,.077),(-.09,.079),(-.036,.123),(.046,.115)],16)
        root.lathe(GOLD,(x,0,z),[(-.397,.051),(-.34,.067),(-.313,.057)],12)
        root.lathe(BRASS,(x,0,z),[(-.139,.083),(-.121,.089),(-.091,.081)],12)
        root.lathe(PEARL,(x,0,z),[(-.323,.056),(-.231,.057),(-.132,.075)],16)
        root.ball(MAHOGANY,(x,-.428,z),(.076,.072,.064),12)
        root.hoop(LIGHT,(x,-.428,z+.041),.045,.045,.012,13)
        root.bead(BRASS,(x,-.428,z+.056),.018)
    for x in [-.47,-.27]:
        root.tube(BRASS,[(x,.066,.342),(x,-.28,.4)],.025,10)
        root.ball(GOLD,(x,-.29,.438),(.062,.025,.113),10)
    root.box(PORCELAIN,(-.37,-.21,.38),(.33,.077,.111),.023)
    pinza(c,root)
    return root
