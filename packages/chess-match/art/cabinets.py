"""Solid furniture around the playing field. All dimensions preserve the 8x8 pick surface."""
import math
from workshop import cube, lathe, plate, rod, sphere


def exchange():
    for x in [-1,1]:
        for y in [-1,1]:
            cube('cast corner mounting',(4.31*x,4.31*y,-.061),(.324,.324,.136),'metal',.039)
            cube('inlaid corner stone',(4.32*x,4.32*y,.011),(.126,.126,.024),'accent',.023)
        cube('solid brass ledger edge',(4.432*x,0,-.076),(.045,8.35,.092),'metal',.012)
        for z in [-2.7,-.9,.9,2.7]:
            cube('riveted bracket',(4.407*x,z,-.038),(.108,.203,.077),'accent',.016)


def loom():
    for d in [-1,1]:
        rod('rounded frame roller',[(-4.37,4.385*d,-.011),(4.37,4.385*d,-.011)],.076,'metal')
        rod('wooden side rail',[(4.401*d,-4.29,-.042),(4.401*d,4.29,-.042)],.052,'metal')
        for s in [-1,1]:
            for offset in [0,.126,.252]:
                x=(4.26-offset)*s
                rod('linen binding',[(x,4.308*d,-.056),(x,4.343*d,.045),(x,4.40*d,.079),
                    (x,4.452*d,.028),(x,4.454*d,-.019)],.023,'accent',curved=True)
            lathe('axle peg',[(.005,.074),(.048,.067),(.067,.041)],'body',n=20,xy=(4.32*s,4.322*d))
        for i in range(8):
            pos=i-3.5
            lathe('selvedge peg',[(-.012,.05),(.022,.046),(.044,.029)],'accent',n=18,xy=(4.402*d,pos))


def theatre():
    # The long wings and projecting footlights keep the coordinate band clear.
    for d in [-1,1]:
        cube('velvet wing',(4.415*d,0,-.068),(.081,8.641,.137),'accent',.035)
        cube('stage apron',(0,4.42*d,-.085),(8.62,.092,.147),'inset',.029)
        for x in [-3.8,-2.62,-1.34,0,1.34,2.62,3.8]:
            sphere('brass footlight socket',(x,4.416*d,-.025),(.097,.058,.043),'metal')
            sphere('opal footlight',(x,4.412*d,.004),(.055,.042,.034),'body')
        for side in [-1,1]:
            rod('proscenium scroll',[(side*4.4,d*3.94,.008),(side*4.37,d*4.22,.041),
                (side*4.25,d*4.351,.052),(side*4.03,d*4.392,.015)],.037,'metal',curved=True)
