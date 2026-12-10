"""The Company of Two Faces, a touring shadow theatre. Masks have real eye openings."""
import math
from workshop import cube, ellipse, lathe, plate, rod, sphere


def plinth(rank):
    r=.245 if rank=='pawn' else .284
    lathe('oval stage',[(0,r*.872),(.019,r),(.056,r),(.083,.90*r)],'inset',ellipse=(1.16,.85))
    lathe('gilt lip',[(.052,r),(.067,r*1.012),(.085,r*.927)],'metal',ellipse=(1.16,.85))


def cloak(height, width, n=8):
    lathe('folded silk',[(.077,width*.84),(.113,width),(.199,width*.95),(height*.74,width*.69),
          (height,width*.45)],'body',n=72,ellipse=(1,.82),folds=n,amplitude=.094,twist=1.5)


def ruff(z,width):
    lathe('pleated collar',[(z,width*.56),(z+.046,width),(z+.076,width*.97),(z+.097,width*.48)],
          'accent',n=72,ellipse=(1,.79),folds=12,amplitude=.08)


def mask(z,s,expression):
    cheek=[(-.214,.22),(-.165,.281),(-.053,.29),(0,.274),(.11,.29),(.204,.25),(.222,.167),
           (.181,.063),(.134,-.047),(.065,-.114),(0,-.13),(-.067,-.107),(-.145,-.046),(-.196,.069)]
    outline=[(x*s,z+y*s) for x,y in cheek]
    holes=[]
    for side in [-1,1]:
        points=[(.031,.153),(.089,.191),(.158,.191),(.17,.172),(.134,.14),(.077,.132)]
        holes.append([(side*x*s,z+y*s) for x,y in points])
    forward=-.103*s
    # The thin pierced shell bows across the brows and tapers back at both cheeks.
    def relief(x,y):
        return s*(.052*(1-(x/(.235*s))**2)+.014*math.cos((y-z)/s*6))
    plate('domed lacquer mask',outline,.047*s,holes,pos=(0,forward,0),bevel=.007*s,relief=relief)
    facey=forward-.075*s
    plate('sculpted nose bridge',[(-.018*s,z+.166*s),(.02*s,z+.163*s),(.046*s,z+.057*s),
          (.008*s,z+.029*s),(-.035*s,z+.056*s)],.057*s,role='metal',pos=(0,facey,0),bevel=.006*s)
    for side in [-1,1]:
        rod('swept brow',[(side*.025*s,facey,z+.181*s),(side*.106*s,facey+.012*s,z+.22*s),
            (side*.18*s,facey+.047*s,z+.21*s)],.012*s,'inset',curved=True)
    smile=.014 if expression=='smile' else -.016
    rod('mouth', [(-.055*s,facey+.008*s,z-.021*s),(0,facey-.002*s,z-(.021+smile)*s),
        (.055*s,facey+.008*s,z-.021*s)],.009*s,'inset',curved=True)


def pawn():
    cloak(.292,.198,7)
    ruff(.232,.211)
    mask(.379,.87,'smile')
    plate('pierrot cap',[(-.135,.526),(.121,.526),(.031,.708),(-.019,.72)],.105,role='accent',pos=(0,-.012,0),bevel=.013)
    sphere('pompon',(-.005,-.013,.72),(.035,.035,.035),'metal')


def knight():
    cloak(.439,.237,8)
    ruff(.337,.262)
    beak=[(-.355,.538),(-.297,.641),(-.203,.741),(-.118,.786),(-.061,.907),(.021,.855),
        (.149,.885),(.217,.801),(.25,.68),(.205,.51),(.101,.43),(-.063,.447),(-.16,.53),
        (-.078,.574),(-.079,.626),(-.174,.626),(-.278,.559)]
    eye=[(-.116,.704),(-.063,.754),(.016,.76),(-.021,.705),(-.086,.679)]
    plate('pierced beaked herald',beak,.205,[eye],bevel=.016)
    for y in [-.121,.121]:
        rod('gold eye ridge',[(-.145,y,.724),(-.069,y,.788),(.03,y,.782),(.104,y,.736)],.018,'metal',curved=True)
        rod('beak ridge',[(-.326,y*.74,.568),(-.233,y,.647),(-.145,y,.682)],.013,'accent',curved=True)
    for x,z,h in [(.151,.709,.234),(.195,.664,.218)]:
        plate('black feather',[(x-.065,z),(x+.014,z+h),(x+.069,z+h*.7),(x+.044,z+.05)],.057,role='accent',pos=(0,.06,0),bevel=.012)


def bishop():
    cloak(.572,.231,8)
    ruff(.464,.242)
    hood=[(-.196,.516),(-.196,.687),(-.141,.842),(-.015,.989),(.116,1.02),(.082,.934),
          (.145,.842),(.205,.678),(.193,.519),(.128,.608),(.116,.712),(.05,.782),
          (-.031,.798),(-.107,.714),(-.121,.61)]
    plate('split prompter hood',hood,.2,role='accent',pos=(0,.006,0),bevel=.018)
    mask(.577,.77,'frown')
    rod('diagonal hat braid',[(-.144,-.117,.701),(-.064,-.127,.826),(.065,-.118,.938)],.021,'metal',curved=True)


def rook():
    # A miniature proscenium with a clear portal through the tower.
    cube('theatre steps',(0,0,.136),(.512,.34,.12),bevel=.023)
    arch=[(-.249,.188),(.249,.188),(.253,.695),(.307,.735),(.303,.796),
          (.23,.802),(.23,.739),(.148,.739),(.148,.823),(.047,.823),(.047,.744),
          (-.043,.744),(-.043,.823),(-.148,.823),(-.148,.739),(-.232,.739),(-.232,.803),
          (-.304,.798),(-.307,.735),(-.249,.695)]
    hole=[(-.145,.257),(.145,.257),(.145,.534),(.12,.607),(.061,.649),(0,.661),(-.073,.641),(-.126,.599),(-.145,.534)]
    plate('stage box and battlement',arch,.22,[hole],bevel=.014)
    for side in [-1,1]:
        curtain=[(.24,.674),(.024,.666),(.073,.608),(.133,.568),(.158,.52),(.125,.293),(.206,.269),(.232,.304)]
        plate('parted curtain',[(side*x,z) for x,z in curtain],.064,role='accent',pos=(0,-.129,0),bevel=.010)
        rod('curtain tie',[(side*.162,-.171,.492),(side*.215,-.183,.501)],.021,'metal')


def queen():
    cloak(.62,.256,10)
    ruff(.47,.308)
    # A palpable fan of shell leaves framing, rather than hiding, the mask.
    for i in [-2,-1,0,1,2]:
        x=i*.108
        z=.976-.058*abs(i)
        plate('opera fan leaf',[(i*.037-.049,.579),(i*.037+.047,.574),(x+.064,z-.058),(x,z+.045),(x-.065,z-.056)],
              .064,role='body' if i%2==0 else 'accent',pos=(0,.075+abs(i)*.006,0),bevel=.013)
        sphere('pearl on fan',(x,.073,z+.034),(.032,.032,.034),'metal')
    mask(.676,.86,'smile')


def king():
    cloak(.647,.271,8)
    ruff(.54,.283)
    mask(.754,.97,'frown')
    plate('doge crown',[(-.214,.902),(-.212,1.035),(-.115,.984),(-.052,1.079),
          (0,1.131),(.053,1.079),(.114,.984),(.214,1.035),(.215,.91),(.129,.867),(-.138,.867)],
          .18,role='body',pos=(0,.012,0),bevel=.017)
    rod('crown gold band',[(-.194,-.093,.925),(-.09,-.112,.904),(0,-.119,.896),(.099,-.111,.908),(.196,-.093,.926)],.021,'metal',curved=True)
    plate('royal forehead diamond',[(0,.941),(.047,1.009),(0,1.081),(-.047,1.009)],.047,role='accent',pos=(0,-.101,0),bevel=.008)
    for side in [-1,1]:
        rod('gilt mantle edge',[(side*.158,-.215,.146),(side*.1,-.169,.316),(side*.043,-.119,.54)],.022,'metal',curved=True)
