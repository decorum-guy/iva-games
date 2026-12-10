"""The Assay Room: a die-struck set from a port's exchange, made in stone and brass."""
import math
from workshop import cube, ellipse, lathe, plate, rod, sphere


def plinth(rank):
    r = .265 if rank == 'pawn' else .308
    lathe('octagonal onyx shoe', [(0,r*.91),(.018,r),(.07,r),(.09,r*.92)], n=8, phase=math.pi/8)
    lathe('bright milled edge', [(.08,r*.94),(.105,r*.96),(.126,r*.90)], 'metal', n=8, phase=math.pi/8)


def pawn():
    # A stack of legal tender and one coin standing on edge, stamped on both faces.
    for i, (x,r) in enumerate([(-.018,.228),(.020,.22),(-.012,.205)]):
        lathe('stacked token', [(.116+.052*i,r*.93),(.127+.052*i,r),(.159+.052*i,r),(.17+.052*i,r*.92)],
              'body' if i != 1 else 'metal', n=24, xy=(x,0))
    outer = ellipse(0,.39,.190,.192,32)
    hole = [(-.042,.351),(.042,.351),(.042,.433),(-.042,.433)]
    plate('square-punched coin', outer,.115,[hole],bevel=.014)
    for y in [-.069,.069]:
        rod('mint rim',[(x,y,z) for x,z in ellipse(0,.39,.152,.154,32)],.013,'metal',closed=True)
    cube('coin rest',(0,0,.235),(.25,.22,.07),'accent',.025)


def knight():
    # A cast courier's horse from a merchant die. The swept mane is open below the throat.
    lathe('die block',[(.11,.211),(.21,.217),(.29,.181)],n=8,phase=math.pi/8)
    profile=[(-.22,.255),(.18,.255),(.257,.34),(.24,.53),(.19,.698),(.105,.803),(.035,.833),
             (.015,.96),(-.041,.884),(-.114,.923),(-.115,.835),(-.197,.769),(-.302,.677),
             (-.36,.63),(-.346,.545),(-.261,.535),(-.157,.595),(-.075,.598),(-.089,.509),(-.178,.424)]
    plate('courier horse casting',profile,.234,bevel=.025)
    for y in [-.13,.13]:
        plate('stepped mane',[(.015,.818),(.074,.813),(.165,.701),(.202,.493),(.151,.438),(.147,.601),(.096,.710)],.016,role='metal',pos=(0,y,0),bevel=.008)
        rod('bridle',[(-.307,y,.61),(-.225,y,.618),(-.117,y,.682),(-.081,y,.757)],.014,'accent',curved=True)
        sphere('incised eye',(-.125,y,.738),(.027,.013,.023),'inset')


def bishop():
    lathe('balance foot',[(.123,.207),(.167,.207),(.204,.113),(.269,.079),(.61,.052),(.69,.078)],n=12)
    plate('keystone',[(0,.878),(.072,.763),(0,.62),(-.072,.763)],.136,role='metal')
    beam=[(-.347,0,.702),(-.276,0,.747),(0,0,.707),(.276,0,.665),(.347,0,.704)]
    rod('tipped balance beam',beam,.03,'body',curved=True)
    for x,z in [(-.256,.719),(.256,.652)]:
        for dx in [-.092,.092]:
            rod('pan suspension',[(x,0,z),(x+dx,-.028,z-.196)],.013,'metal')
        lathe('scale pan',[(z-.224,.031),(z-.208,.084),(z-.182,.125),(z-.164,.131)],'metal',xy=(x,-.018))
    sphere('beam pin',(0,-.076,.745),(.033,.023,.033),'accent')


def rook():
    cube('vault footing',(0,0,.193),(.44,.394,.156),bevel=.036)
    cube('armoured safe',(0,0,.456),(.452,.35,.431),bevel=.044)
    cube('vault parapet',(0,0,.687),(.546,.43,.105),'metal',.024)
    for x in [-.185,.185]:
        for y in [-.135,.135]:
            cube('square merlon',(x,y,.776),(.145,.118,.112),bevel=.014)
    for direction in [-1,1]:
        y=direction*.184
        plate('wheel face',ellipse(0,.465,.128,.128),.022,role='accent',pos=(0,y,0),bevel=.009)
        for a in range(3):
            angle=a*math.tau/3+.3
            rod('safe wheel spoke',[(0,y*1.12,.465),(.091*math.cos(angle),y*1.12,.465+.091*math.sin(angle))],.018)
        sphere('wheel spindle',(0,y*1.15,.465),(.031,.018,.031),'metal')


def queen():
    lathe('jeweller setting',[(.12,.216),(.195,.204),(.26,.143),(.426,.104),(.533,.143)],n=8,phase=math.pi/8)
    sun=[]
    for i in range(24):
        a=math.tau*i/24
        r=.306 if i%2==0 else .229
        sun.append((r*math.cos(a),.748+r*math.sin(a)))
    plate('pierced exchange sun',sun,.11,[ellipse(0,.748,.149,.149,24)],bevel=.014)
    for y in [-.072,.072]:
        rod('gold bezel',[(x,y,z) for x,z in ellipse(0,.748,.181,.181,24)],.021,'metal',closed=True)
    plate('suspended cut stone',[(0,.87),(.096,.748),(0,.617),(-.096,.748)],.105,role='accent')
    rod('stone setting',[(0,0,.56),(0,0,.65)],.02)


def king():
    lathe('key pedestal',[(.12,.228),(.2,.216),(.255,.125)],n=8,phase=math.pi/8)
    plate('vault key shaft',[(-.078,.22),(.079,.22),(.079,.316),(.185,.316),(.185,.403),(.09,.403),
          (.09,.455),(.222,.455),(.222,.527),(.071,.527),(.071,.717),(-.078,.717)],.145,bevel=.017)
    bow=[(-.209,.683),(-.249,.761),(-.249,.898),(-.166,.942),(-.166,1.015),(-.064,1.015),
         (-.064,1.085),(.064,1.085),(.064,1.015),(.166,1.015),(.166,.942),(.249,.898),(.249,.761),(.209,.683)]
    plate('stepped crown bow',bow,.163,[ellipse(0,.835,.125,.095,8,math.pi/8)],bevel=.019)
    for y in [-.095,.095]:
        rod('key escutcheon',[(x,y,z) for x,z in ellipse(0,.835,.149,.119,8,math.pi/8)],.018,'metal',closed=True)
    cube('key collar',(0,0,.614),(.238,.197,.067),'metal',.013)
