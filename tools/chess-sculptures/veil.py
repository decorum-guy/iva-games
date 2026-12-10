"""Maritime optical instruments for Veil. The openings in hoods and towers are geometry."""
import math
from workshop import TAU, circular_sections, horse, orbit, sunburst

PAINT = {
    "w": [("#eee2c3",.39,.06),("#c29755",.34,.53),("#365762",.48,.13),("#d8f6e5",.24,.15)],
    "b": [("#214754",.34,.24),("#be985b",.36,.52),("#122c36",.48,.14),("#70bec0",.24,.18)],
}
BACKDROP="#728989"


def foot(b,kind):
    r=.235 if kind==1 else .294 if kind in (2,3) else .323
    for role,profile in [
        ("metal",[(.006,r*.89),(.012,r*.97),(.025,r),(.055,r)]),
        ("body",[(.054,r),(.077,r),(.096,r*.96),(.129,r*.88),(.139,r*.83)]),
        ("metal",[(.138,r*.83),(.146,r*.86),(.170,r*.86),(.179,r*.79)])]:
        b.turn(profile,role,12,angle=math.pi/12,smooth=False)
    return r


def framed_window(b,x,y,z,width,height,role="metal"):
    arch=[(x-width,y,z),(x-width,y,z+height*.63)]
    for i in range(13):
        a=math.pi-math.pi*i/12
        arch.append((x+width*math.cos(a),y,z+height*.63+height*.37*math.sin(a)))
    arch.append((x+width,y,z))
    b.tube(arch,.014,role)


def pawn(b):
    b.turn([(.159,.153),(.194,.178),(.221,.174),(.235,.154)],"body",24)
    b.turn([(.231,.159),(.245,.175),(.264,.174)],"metal",24)
    b.orb((0,0,.365),(.127,.127,.153),"light")
    for x,y,z in orbit(.147,.247,4,math.pi/4):
        b.rod((x,y,z),(x*.89,y*.89,.473),.024,.020,"metal")
    for h in (.298,.352,.406):
        b.turn([(h,.116),(h+.010,.141),(h+.032,.123)],"body",8,angle=math.pi/8,smooth=False)
    b.turn([(.465,.141),(.477,.163),(.502,.162)],"metal",24)
    b.turn([(.500,.157),(.528,.139),(.555,.091),(.568,.052)],"body",16)
    b.orb((0,0,.567),(.042,.042,.018),"metal")
    arch=[(-.166,0,.393),(-.166,0,.52)]
    for i in range(25):
        a=math.pi-i*math.pi/24;arch.append((.166*math.cos(a),0,.52+.142*math.sin(a)))
    arch.extend([(.166,0,.505),(.166,0,.393)])
    b.tube(arch,.018,"metal")
    for x in (-.166,.166):b.orb((x,0,.392),(.031,.035,.035),"metal")


def knight(b):
    sections=[(.165,-.025,0,.181,.144),(.233,-.034,0,.203,.157),(.34,-.065,0,.186,.143),
              (.50,-.096,0,.150,.124),(.62,-.095,0,.140,.124),(.664,-.017,0,.226,.122),
              (.693,.077,0,.237,.119),(.753,.070,0,.252,.129),(.80,.048,0,.222,.135),
              (.865,-.005,0,.193,.143),(.919,-.044,0,.155,.132),(.945,-.050,0,.108,.096)]
    horse(b,sections,(.924,-.078,0))
    for side in (-1,1):
        folds=[(-.236,.23),(.165,.275),(.006,.396),(-.123,.54),(-.128,.679),(-.028,.813),
               (.112,.876),(.044,.923),(-.139,.905),(-.24,.801),(-.294,.628),(-.264,.483),(-.30,.363)]
        y=.115*side
        b.profile(folds,.057,"body",y,bevel=.020)
        b.tube([(.154,y+side*.029,.278),(-.004,y+side*.033,.402),(-.123,y+side*.030,.54),
                (-.134,y+side*.023,.685),(-.03,y+side*.026,.817),(.10,y+side*.024,.875)],.015,"metal")
        b.orb((.263,side*.098,.74),(.029,.013,.017),"inset",16)
    b.rod((.052,-.143,.858),(.215,-.206,.883),.047,.062,"metal",24)
    b.rod((.211,-.204,.882),(.231,-.214,.885),.066,.064,"inset",24)
    b.rod((.229,-.213,.885),(.235,-.215,.886),.048,.048,"light",24)


def bishop(b):
    # A folded shell surrounds the lens. Opposing cuts pierce the hood.
    b.turn([(.163,.19),(.226,.196),(.352,.155),(.438,.157)],"body",16)
    for side in (-1,1):
        outline=[(-.198,.195),(-.21,.474),(-.256,.59),(-.198,.743),(.030,1.128),(.110,.997),
                 (.124,.91),(-.018,.881),(-.160,.71),(-.178,.616),(-.10,.49),(.128,.548),(.212,.624),
                 (.169,.478),(.107,.383),(.132,.206)]
        points=[(x*side,z) for x,z in outline]
        b.profile(points,.155,"body",side*.045,bevel=.020)
    b.orb((0,-.015,.715),(.117,.139,.160),"light",32)
    b.ring((0,-.049,.718),.143,.018,"metal",normal=(.22,-1,.19),aspect=(1,1.26))
    b.ring((0,.062,.719),.135,.015,"metal",normal=(.22,-1,.19),aspect=(1,1.24))


def rook(b):
    # Four corner piers, two real cross board openings and a recessed gate rail.
    for x in (-.168,.168):
        for y in (-.168,.168):
            b.box((x,y,.391),(.108,.11,.44),bevel=.016)
            b.box((x*1.03,y*1.03,.236),(.130,.131,.115),"metal",.011)
    width=.232;opening=.132
    coords=[(-width,.178),(-opening,.178),(-opening,.423)]
    for i in range(17):
        angle=math.pi-i*math.pi/16
        coords.append((opening*math.cos(angle),.423+.135*math.sin(angle)))
    coords.extend([(opening,.178),(width,.178),(width,.66),(-width,.66)])
    for y in (-.18,.18):
        b.profile(coords,.078,"body",y,bevel=.012)
        framed_window(b,0,y+math.copysign(.042,y),.195,.132,.362)
    b.box((0,0,.646),(.492,.466,.083),"metal",.018)
    b.box((0,0,.699),(.493,.465,.064),bevel=.013)
    for x in (-.174,.174):
        for y in (-.154,.154):
            b.box((x,y,.773),(.122,.124,.144),bevel=.012)
            b.box((x,y,.845),(.127,.13,.025),"metal",.007)
    b.rod((-.125,-.072,.343),(.125,-.072,.343),.014,role="metal")
    for x in (-.093,-.035,.035,.093):b.rod((x,-.072,.257),(x,-.072,.343),.009,role="metal",sides=10)
    b.box((0,-.06,.251),(.262,.202,.029),"inset",.008)


def queen(b):
    b.turn([(.161,.205),(.209,.208),(.318,.158),(.462,.106),(.577,.130),(.656,.161)],"body",32)
    # The iris faces the player at a rising angle, placing its pearl and aperture
    # in silhouette in both the overhead game camera and the studio side view.
    from mathutils import Vector
    origin=Vector((0,-.014,.821))
    up=Vector((0,.63,.777)).normalized()
    front=Vector((0,-up.z,up.y))
    def petal_point(angle,radius,thickness):
        return origin+Vector((radius*math.cos(angle),0,0))+up*(radius*math.sin(angle))+front*thickness
    b.ring(origin-front*.043,.214,.040,"metal",normal=front)
    b.orb(origin+front*.016,(.143,.127,.144),"light",32)
    for i in range(6):
        base=i*TAU/6
        # The curved inner lip and broad outer edge are different arcs.
        outline=[(-.28,.136),(.04,.136),(.40,.151),(.76,.174),(.98,.200),
                 (.94,.230),(.76,.273),(.48,.298),(.24,.306),(.07,.292),(-.10,.248),(-.23,.188)]
        front_edge=[petal_point(base+a,r,.035+.032*(r/.30)) for a,r in outline]
        back=[v-front*.052 for v in front_edge]
        n=len(back)
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
        faces.extend((j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n))
        blade=b.mesh("Curved aperture blade",back+front_edge,faces)
        b.bevel(blade,.010)
        b.tube(front_edge[:5],.009,"metal")
    for x in (-.141,.141):
        b.tube([(x*1.05,0,.199),(x*.71,.025,.351),(x*.79,.04,.522),(x*1.13,.027,.649)],.028,"metal")
    b.orb((0,-.127,.440),(.032,.023,.032),"metal",16)


def king(b):
    b.turn([(.169,.234),(.247,.226),(.54,.172),(.70,.151),(.733,.197)],sides=8,angle=math.pi/8,smooth=False)
    for x,y,z in orbit(.210,.238,4,math.pi/4):b.rod((x,y,z),(x*.70,y*.70,.692),.028,.018,"metal",8)
    b.turn([(.690,.167),(.716,.217),(.75,.225),(.774,.202)],"metal",12,smooth=False)
    b.orb((0,0,.875),(.118,.118,.165),"light")
    for x,y,z in orbit(.171,.759,6,math.pi/6):b.rod((x,y,z),(x*1.09,y*1.09,.993),.025,.028,"body",8)
    for role,prof in [("metal",[(.973,.199),(.997,.251),(1.016,.246)]),
                      ("body",[(1.014,.246),(1.089,.135),(1.105,.157),(1.155,.054)]),
                      ("metal",[(1.153,.057),(1.177,.054)])]:
        b.turn(prof,role,8,angle=math.pi/8,smooth=False)
    framed_window(b,0,-.193,.298,.047,.165)
    b.ring((0,0,1.278),.088,.013,"metal",normal=(0,-1,.12))
    sunburst(b,(0,0,1.278),.126,points=4)
