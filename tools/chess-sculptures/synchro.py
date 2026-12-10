"""Stepped regulator clocks, ratchets and a Geneva wheel for simultaneous orders."""
import math
from workshop import TAU

PAINT = {
    "w": [("#eee0b9",.40,.08),("#c78e52",.35,.48),("#765844",.45,.17),("#8bc4bf",.37,.20),("#f3e7c7",.47,.05)],
    "b": [("#632b29",.34,.20),("#cc9769",.36,.52),("#322e36",.45,.20),("#7db9b6",.39,.14),("#ddc9a2",.47,.06)],
}
BACKDROP="#8b7164"


def foot(b,kind):
    r=.231 if kind==1 else .275 if kind in (2,3) else .308
    for role,profile in [
        ("metal",[(.006,r*.95),(.018,r),(.042,r)]),
        ("body",[(.043,r),(.094,r*.98),(.131,r*.88)]),
        ("metal",[(.131,r*.89),(.152,r*.90),(.168,r*.82)])]:
        b.turn(profile,role,8,aspect=(1,.92),angle=math.pi/8,smooth=False)
    if kind!=1:
        b.profile([(-.037,.139),(.037,.139),(.027,.051),(-.018,.051)],.020,"light",-r*.86,bevel=.004)


def axle(b,x,y,z,r,depth,role="metal",sides=32):
    return b.rod((x,y-depth/2,z),(x,y+depth/2,z),r,role=role,sides=sides)


def clock(b,z,r,body):
    axle(b,0,0,z,r,.185,body,32)
    for sign in (-1,1):
        y=sign*.099
        axle(b,0,y,z,r*.884,.014,"dial")
        b.ring((0,y+sign*.012,z),r*.918,r*.061,"metal",normal=(0,1,0))
        for i in range(8):
            a=i*TAU/8
            start=(r*.72*math.sin(a),y+sign*.014,z+r*.72*math.cos(a))
            end=(r*.83*math.sin(a),start[1],z+r*.83*math.cos(a))
            b.rod(start,end,r*.026,role="inset",sides=8)
        f=y+sign*.022
        b.rod((0,f,z),(-r*.47,f,z+r*.31),r*.052,r*.023,"inset",10)
        b.rod((0,f,z),(r*.59,f,z+r*.39),r*.043,r*.018,"inset",10)
        axle(b,0,f,z,r*.085,.018,"metal")


def flywheel(b,x,y,z,r,role="metal",n=5):
    b.ring((x,y,z),r*.87,.030,role,normal=(0,1,0))
    for j in range(n):
        a=j*TAU/n+math.pi/2
        b.rod((x,y,z),(x+r*.86*math.cos(a),y,z+r*.86*math.sin(a)),.028,.022,role,12)
    axle(b,x,y,z,r*.22,.066,"metal")


def pawn(b):
    shape=[(-.182,.176),(-.188,.204),(-.133,.334),(-.105,.397),(-.067,.369),(-.087,.269),
           (-.038,.226),(.041,.226),(.096,.272),(.071,.369),(.107,.397),(.139,.336),(.187,.202),(.18,.176)]
    b.profile(shape,.173,"body",bevel=.015)
    clock(b,.426,.184,"metal")
    b.rod((0,0,.60),(0,0,.64),.034,role="inset")
    b.turn([(.628,.060),(.637,.066),(.682,.066),(.692,.052)],"metal",12,smooth=False)
    for x in (-.127,.127):b.rod((x,0,.552),(x*1.10,0,.584),.026,role="metal",sides=12)


def knight(b):
    # A linked rocker has a pierced throat. The main plate and its reverse bear a wheel.
    profile=[(-.214,.18),(.183,.18),(.173,.259),(.088,.343),(-.005,.391),(-.059,.467),
             (-.068,.546),(-.033,.617),(.031,.647),(.108,.652),(.132,.621),(.210,.596),
             (.251,.618),(.286,.684),(.219,.742),(.105,.815),(.049,.889),(.036,.987),
             (-.026,.939),(-.062,.888),(-.131,.857),(-.210,.779),(-.257,.673),(-.263,.548),
             (-.218,.427),(-.158,.346),(-.174,.275)]
    b.profile(profile,.226,"body",bevel=.027)
    for side in (-1,1):
        y=side*.120
        b.tube([(.264,y,.674),(.161,y,.733),(.065,y,.795),(-.034,y,.853)],.013,"metal")
        axle(b,.055,y,.811,.037,.023,"metal")
        axle(b,.056,y+side*.012,.814,.016,.018,"inset")
        flywheel(b,-.067,side*.138,.394,.174)
    for x,z,angle in [(-.041,.891,-.22),(-.105,.868,-.44),(-.163,.826,-.61),(-.208,.777,-.84),
                      (-.246,.722,-1.03),(-.269,.666,-1.24),(-.272,.602,-1.42),(-.264,.539,-1.53)]:
        b.box((x,0,z),(.080,.246,.097),"inset",.012,tilt=(0,angle,0))


def bishop(b):
    for x in (-1,1):
        b.profile([(x*.222,.177),(x*.137,.177),(x*.025,.860),(x*.060,.918)],.189,"body",bevel=.014)
        b.tube([(x*.214,-.089,.181),(x*.054,-.089,.910)],.012,"metal")
    b.box((0,0,.207),(.390,.202,.084),"body",.015)
    b.box((0,0,.901),(.134,.194,.069),"metal",.012)
    b.turn([(.923,.071),(.971,.082),(1.095,.010)],"metal",4,angle=math.pi/4,smooth=False)
    for sign in (-1,1):
        y=sign*.044
        axle(b,-.035,y,.269,.052,.044,"metal")
        b.rod((-.035,y,.269),(.067,y,.843),.014,.012,"metal",12)
        b.rod((.004,y,.523),(.018,y,.609),.039,.036,"inset",12)


def rook(b):
    for x in (-.207,.207):
        b.profile([(x-.043,.161),(x+.043,.161),(x+.036,.782),(x-.036,.782)],.222,"body",bevel=.010)
    for z in (.353,.602):
        b.rod((-.182,0,z),(.182,0,z),.087,role="inset",sides=24)
        for x in (-.147,.147):
            b.rod((x-.026,0,z),(x+.026,0,z),.121,role="metal",sides=24)
            for i in range(10):
                a=i*TAU/10
                b.box((x,.114*math.cos(a),z+.114*math.sin(a)),(.052,.031,.034),"metal",.005,tilt=(a,0,0))
        for x in (-.065,.006,.077):b.rod((x-.024,0,z),(x+.024,0,z),.099,role="metal",sides=24)
        for side in (-1,1):b.rod((side*.238,0,z),(side*.260,0,z),.052,role="metal",sides=16)
    b.box((0,0,.759),(.49,.285,.065),"metal",.014)
    for x in (-.174,0,.174):b.box((x,0,.817),(.119,.278,.102),bevel=.015)


def queen(b):
    b.profile([(-.174,.168),(-.071,.168),(-.055,.292),(.056,.292),(.072,.168),(.174,.168),
               (.127,.369),(.091,.407),(-.091,.407),(-.133,.368)],.17,"body",bevel=.017)
    # Large rising cheeks carry a slotted wheel on a separate axle.
    cup=[(-.292,.627),(-.277,.481),(-.207,.365),(-.124,.303),(0,.281),(.124,.303),(.207,.365),(.277,.481),(.292,.627)]
    for y in (-.065,.065):b.tube([(x,y,z) for x,z in cup],.034,"body")
    for side in (-1,1):
        # Offset bearing plates support the moving wheel at its actual centre.
        b.profile([(-.095,.312),(.093,.312),(.043,.725),(.026,.755),(-.024,.755),(-.043,.725)],
                  .030,"metal",side*.089,bevel=.010)
    cx,cz=0,.735
    for i in range(6):
        a=i*TAU/6
        shape=[(.037,-.033),(.151,-.039),(.207,-.064),(.242,-.095),(.263,-.078),
               (.276,-.027),(.277,.040),(.259,.083),(.238,.096),(.205,.064),(.148,.040),(.037,.033)]
        outline=[(cx+r*math.cos(a)-w*math.sin(a),cz+r*math.sin(a)+w*math.cos(a)) for r,w in shape]
        b.profile(outline,.096,"body",bevel=.012)
    axle(b,0,0,cz,.090,.217)
    for sign in (-1,1):axle(b,0,sign*.111,cz,.044,.024,"inset")


def king(b):
    for x in (-.162,.162):b.box((x,0,.456),(.076,.224,.563),"body",.011)
    b.box((0,0,.191),(.392,.268,.086),"body",.018)
    b.box((0,0,.730),(.374,.255,.079),"metal",.012)
    b.rod((0,0,.288),(0,0,.756),.017,role="metal",sides=16)
    axle(b,0,0,.328,.085,.064)
    # The octagonal casing surrounds a two-sided clock; its identifying key is an open figure eight.
    axle(b,0,0,.907,.233,.190,"body",8)
    clock(b,.911,.192,"metal")
    b.box((0,0,1.121),(.223,.166,.064),"body",.012)
    b.rod((0,0,1.140),(0,0,1.228),.030,role="metal")
    for x in (-.069,.069):b.ring((x,0,1.241),.061,.020,normal=(0,1,0))
