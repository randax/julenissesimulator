"""Seat-local clothing patterns for the two pilots, baked once into the cast asset."""
from studio import *

TAU = 2 * pi
LINEN, SNOW, HEM, FLAX = 0xe7d9bf, 0xf6ead3, 0xb8a489, 0xc9b898
WOOL, TWEED = 0x373a36, 0x504f47
HIDE, TANNIN, EDGE, CORD = 0x653721, 0x844d2d, 0x3f251a, 0xd5ac73
BRASS, OXIDE = 0xd6a455, 0x916437

# Elevation, half width, half depth, setback, depth of linen gathers.
# Wide over the shoulders and drawn in at the waist, with the lower fabric
# pooling in the seated pose. The two figures use different tailoring blocks.
SHIRT = [
 (.22,.412,.30,.006,.004),(.34,.492,.353,.022,.006),
 (.446,.503,.347,.018,.008),(.482,.491,.347,.017,.013),
 (.538,.506,.37,.016,.019),(.585,.535,.393,.008,.023),
 (.621,.528,.383,.008,.022),(.664,.517,.375,.000,.021),
 (.708,.534,.396,-.003,.019),(.79,.531,.389,-.015,.017),
 (.90,.513,.375,-.016,.016),(1.04,.512,.358,-.012,.018),
 (1.18,.539,.367,-.009,.015),(1.31,.568,.362,-.002,.014),
 (1.389,.602,.35,-.005,.010),(1.46,.628,.333,-.004,.009),
 (1.516,.635,.301,-.003,.006),(1.574,.577,.275,-.009,.005),
 (1.634,.435,.234,-.021,.004),(1.675,.298,.215,-.023,.001),
 (1.72,.237,.204,-.024,.001)]
JACKET = [
 (.075,.435,.302,-.005,.004),(.135,.515,.37,-.01,.006),
 (.181,.547,.395,-.012,.010),(.22,.559,.397,-.013,.009),
 (.307,.531,.387,-.008,.009),(.436,.497,.372,-.01,.008),
 (.538,.471,.353,-.015,.006),(.622,.46,.347,-.012,.005),
 (.667,.466,.36,-.013,.007),(.72,.456,.353,-.018,.006),
 (.831,.44,.345,-.026,.004),(.985,.451,.34,-.025,.003),
 (1.106,.475,.348,-.024,.004),(1.229,.504,.351,-.022,.003),
 (1.347,.549,.348,-.018,.004),(1.452,.586,.333,-.015,.003),
 (1.541,.61,.306,-.009,.003),(1.598,.561,.265,-.012,.003),
 (1.65,.409,.224,-.02,.002),(1.706,.265,.203,-.022,.001),
 (1.74,.236,.199,-.023,.001)]

def interpolate(pattern,y):
    if y <= pattern[0][0]: return pattern[0][1:]
    for a,b in zip(pattern,pattern[1:]):
        if y <= b[0]:
            t=(y-a[0])/(b[0]-a[0])
            return tuple(x+(z-x)*t for x,z in zip(a[1:],b[1:]))
    return pattern[-1][1:]

def surface(pattern,angle,y,lift=0):
    width,depth,z0,fold = interpolate(pattern,y)
    # Radial seams bend around the shoulder blade instead of lying on a plane.
    phase=angle+0.038*sin(4*y+angle)+.012*sin(9*y-angle)
    pressure = exp(-((y-.69)/.16)**2) + .6*exp(-((y-1.3)/.13)**2)
    ridge = fold*(.68*cos(17*phase)+.32*sin(29*phase+1.4)+
                  .58*pressure*sin(31*y+3*cos(angle*3.1)))
    radius=lift+ridge
    return ((width+radius)*sin(angle),y,z0+(depth+radius)*cos(angle))

def drape(pattern,colour):
    # Include intermediate stations at the widest spans to keep seams fitted.
    ys=[]
    for left,right in zip(pattern,pattern[1:]):
        ys.append(left[0])
        if right[0]-left[0]>.09: ys.append((left[0]+right[0])/2)
    ys.append(pattern[-1][0])
    grid([[surface(pattern,TAU*j/64,y) for j in range(64)] for y in ys],colour,wrap=True)
    for y,sign in [(ys[0],-1),(ys[-1],1)]:
        center=(0,y,pattern[0 if sign<0 else -1][3])
        for j in range(64):
            tri(center,surface(pattern,TAU*j/64,y),surface(pattern,TAU*(j+sign)/64,y),colour)

def mount(pattern,a,y,depth,colour,r=.022,mat=-1):
    p=surface(pattern,a,y,depth)
    ell(p,(r,r,r*.55),colour,8,5,rot=(0,a,0),mat=mat)

def tape(pattern,stations,colour,lift=.017,stitch=None):
    # Stations carry the centre angle, height, half-angle. Sewn leather pieces
    # have an arched centre and twin welts along their edges.
    rows=[]
    for a,y,span in stations:
        rows.append([surface(pattern,a+span*u,y,lift+.006*(1-u*u)) for u in [-1,-.5,0,.5,1]])
    grid(rows,colour)
    for side in [-1,1]:
        tube([surface(pattern,a+side*span,y,lift) for a,y,span in stations],.008,
             EDGE if stitch else HEM,4)
        if stitch:
            for j in range(0,len(stations)-1,2):
                tube([surface(pattern,a+side*(span-.037),y,lift+.009)
                      for a,y,span in stations[j:j+2]],.0032,stitch,3)

def buckle(pattern,a,y,w=.106,h=.078):
    def pos(u,v,l=.05):
        return surface(pattern,a+u,y+v,l)
    # Cast rounded frame and a separate tongue.
    corners=[(-w+.022,-h),(w-.022,-h),(w,-h+.017),(w,h-.017),(w-.022,h),
             (-w+.022,h),(-w,h-.017),(-w,-h+.017),(-w+.022,-h)]
    tube([pos(u,v) for u,v in corners],.0125,BRASS,6,mat=-1)
    tube([pos(-w,.004),pos(w,.004)],.009,OXIDE,5,mat=-1)
    tube([pos(0,.004),pos(0,-h,.061)],.008,BRASS,5,mat=-1)

def braces():
    # Broad brown leather braces follow the convex shoulder into a split
    # Y-shaped harness. Their edges turn over the top and continue in front.
    for side in [-1,1]:
        def seam(y):
            t=max(0,min(1,(y-1.01)/.585))
            return side*(.045+.63*t+.055*sin(t*pi))
        stations=[(seam(y),y,.125) for y in [1.01+.027*i for i in range(23)]]
        tape(SHIRT,stations,HIDE,stitch=CORD)
        # The strap crosses the actual top of the shoulder.
        arch=[]
        for i in range(17):
            t=i/16
            z=.225-.469*t
            y=1.604+.068*sin(pi*t)-.006*t
            x=side*(.359+.022*sin(pi*t))
            arch.append([(x+u*.063,y-.016*u*side+.005*(1-u*u),z) for u in [-1,0,1]])
        grid(arch,HIDE)
        for edge in [0,2]: tube([row[edge] for row in arch],.008,TANNIN,4)
        front=[(pi-side*(.52+.165*t),.53+1.075*t,.136)
               for t in [i/28 for i in range(29)]]
        tape(SHIRT,front,HIDE,stitch=CORD)
        buckle(SHIRT,pi-side*.625,1.199,.15,.082)
        for y in [.918,1.008,1.092]: mount(SHIRT,pi-side*.61,y,.045,EDGE,.011,0)
        mount(SHIRT,pi-side*.522,.554,.045,BRASS,.028)
    tape(SHIRT,[(0,.46+i*.035,.138) for i in range(18)],HIDE,stitch=CORD)
    tape(SHIRT,[(0,y,s) for y,s in [( .936,.14),(.993,.211),(1.059,.262),
        (1.121,.193),(1.172,.011)]],TANNIN,lift=.037)
    for a,y in [(0,.981),(-.161,1.073),(.161,1.073)]:mount(SHIRT,a,y,.058,BRASS,.019)
    buckle(SHIRT,0,.78,.15,.071)
    # Linen yoke and relaxed gathered pleats just below it.
    for side in [-1,1]:
        tube([surface(SHIRT,side*t*1.28,1.382-.055*cos(2*t),.005)
             for t in [i/24 for i in range(25)]],.006,FLAX,4)
        for j in range(3):
            tube([surface(SHIRT,side*(.76+.085*j)+.015*sin(i*.8),
                  1.355-.032*i,.005) for i in range(7)],.004,FLAX,4)

def coat():
    # Charcoal double-cloth waistcoat beneath turned-back notched lapels.
    tape(JACKET,[(pi,y,w) for y,w in [(.327,.49),(.385,.585),(.446,.585),(.538,.566),
        (.622,.524),(.72,.506),(.835,.49),(.985,.479),(1.112,.456),(1.229,.437),
        (1.35,.433),(1.45,.437),(1.55,.458),(1.647,.49)]],TWEED,lift=.016)
    for side in [-1,1]:
        # Lapel rolls extend in relief from the cloth face; both pressed flaps
        # fit the underlying garment rather than cutting straight through it.
        for outline in [
            [(.78,.42,.422),(.925,.36,.51),(1.085,.31,.607),(1.23,.28,.742),
             (1.326,.292,.89),(1.428,.352,1.15),(1.49,.412,.835)],
            [(1.455,.406,.7),(1.525,.45,1.024),(1.615,.55,.958),(1.683,.545,.815)]]:
            rows=[]
            for y,inner,outer in outline:
                rows.append([surface(JACKET,pi+side*(inner+(outer-inner)*t),y,
                                         .032+.029*sin(t*pi)) for t in [0,.25,.5,.75,1]])
            grid(rows,SNOW,flip=side<0)
            for j in [0,-1]:tube([row[j] for row in rows],.007,FLAX,4)
        tube([surface(JACKET,side*(.67+.06*sin(t*pi)),.26+1.19*t,.008)
              for t in [i/20 for i in range(21)]],.006,HEM,4)
        # Pocket welt, back adjustment button and shoulder saddle seam.
        tape(JACKET,[(pi+side*.88,y,.29) for y in [.535,.56,.606]],SNOW,lift=.022)
        mount(JACKET,side*.565,.678,.048,OXIDE,.028)
        tube([surface(JACKET,side*(.24+.95*t),1.649-.158*t,.009)
              for t in [i/14 for i in range(15)]],.008,FLAX,4)
    for sign in [-1,1]:
        tube([surface(JACKET,sign*.012,y,.007) for y,*_ in JACKET[3:-1]],
             .0045,HEM if sign<0 else SNOW,4)
    grid([[surface(JACKET,(i-10)*.076,y,.022) for i in range(21)]
         for y in [.625,.65,.705,.727]],LINEN)
    for y in [.625,.727]:
        tube([surface(JACKET,(i-10)*.076,y,.024) for i in range(21)],.007,FLAX,4)
    for y in [.48,.69,.893,1.096]:
        mount(JACKET,pi,y,.055,BRASS,.028)
    for side in [-1,1]:
        tube([surface(JACKET,pi+side*.33,.672+.035*i,.037) for i in range(10)],.006,WOOL,4)

def shaped(stations,colour,count=20):
    """Bias-cut tubes. Each station gives a centre, two radii and fold depth."""
    rings=[]
    for i,(p,width,height,wrinkle) in enumerate(stations):
        axis=unit(sub(stations[min(len(stations)-1,i+1)][0],stations[max(0,i-1)][0]))
        up=unit(cross(axis,(1,0,0)))
        right=unit(cross(up,axis))
        ring=[]
        for j in range(count):
            a=j*TAU/count
            r=wrinkle*(sin(6*a+.26*i)+.55*cos(4*a-.49*i)+.35*cos(7*a+1.8*i))
            ring.append(add(p,add(mul(right,cos(a)*(width+r)),mul(up,sin(a)*(height+r)))))
        rings.append(ring)
    grid(rings,colour,wrap=True)
    caps(rings,colour,0)
    return rings

def limbs(julius,side):
    shade=0x504238 if julius else 0x64645b
    shoe=0x553521 if julius else 0x37291f
    def p(x,y,z):return (x*side,y,z)
    folds=shaped([
        (p(.233,.217,.28),.188,.156,.002),
        (p(.235,.244,.15),.242,.205,.003),
        (p(.236,.267,-.057),.25,.219,.004),
        (p(.249,.231,-.215),.232,.218,.006),
        (p(.273,.194,-.39),.212,.20,.006),
        (p(.286,.18,-.508),.204,.192,.008),
        (p(.304,.158,-.576),.189,.184,.012),
        (p(.312,.153,-.63),.202,.206,.009),
        (p(.316,.136,-.70),.197,.20,.005),
        (p(.326,.079,-.798),.185,.19,.003),
        (p(.333,-.012,-.866),.167,.172,.003),
        (p(.334,-.095,-.888),.159,.164,.012),
        (p(.340,-.14,-.897),.171,.168,.008),
        (p(.346,-.214,-.904),.150,.161,.005),
        (p(.351,-.31,-.908),.149,.154,.004),
        (p(.352,-.446,-.914),.133,.139,.004),
    ],shade,16)
    tube([r[0 if side==1 else 8] for r in folds[1:-1]],.007,0x807162,4)
    # Excess fabric is compressed at the back of the knee and over the boot.
    for i in [5,7,11,12]:tube(folds[i][1:8],.008,0x42372f,4)
    x=side*.354
    loft([(x,y,z,a,b) for y,z,a,b in [
        (-.802,-.965,.172,.212),(-.731,-.955,.178,.208),
        (-.65,-.933,.162,.183),(-.587,-.923,.156,.177),
        (-.54,-.911,.15,.173),(-.497,-.916,.161,.17),
        (-.425,-.908,.168,.178),(-.301,-.901,.186,.188),
        (-.264,-.9,.19,.19)]],shoe,16)
    # Contoured uppers and heel, toe-cap seam and stitched welt.
    loft([(x,y,z,a,b) for y,z,a,b in [
        (-.773,-1.51,.06,.03),(-.774,-1.484,.14,.066),
        (-.773,-1.43,.173,.084),(-.765,-1.31,.195,.114),
        (-.737,-1.18,.184,.135),(-.718,-1.064,.174,.157),
        (-.72,-.918,.172,.155),(-.762,-.795,.158,.122),
        (-.791,-.739,.123,.082)]],shoe,16,axis='z')
    sole=[(-1.514,.04),(-1.49,.14),(-1.406,.193),(-1.301,.202),
          (-1.133,.19),(-1.01,.159),(-.837,.17),(-.749,.15),(-.717,.08)]
    rim=[(x-w,-.85,z) for z,w in sole]+[(x+w,-.85,z) for z,w in reversed(sole)]
    tube(rim+[rim[0]],.018,0x916643,5)
    low=[(xx,-.918,z) for xx,y,z in rim]
    for i in range(len(rim)):
        j=i-1
        quad(rim[j],rim[i],low[i],low[j],0x291e18)
        tri((x,-.918,-1.17),low[j],low[i],0x291e18)
        tri((x,-.85,-1.17),rim[i],rim[j],shoe)
    tube([(x+cos(i*pi/14)*.19,-.76+sin(i*pi/14)*.115,-1.315) for i in range(15)],.006,0x896146,4)
    for i in range(4):
        y=-.407-.055*i
        z=-1.081-.008*i-.012*i*i
        for direction in [-1,1]:
            tube([(x+.079*direction,y,z+.009),(x,y-.023,z-.04),
                  (x-.079*direction,y-.048,z-.015)],.008,0xab8359,4)
    tube([(x+.19*sin(i*TAU/18),-.271,-.9+.19*cos(i*TAU/18))
          for i in range(19)],.018,TANNIN,5)

def arm(julius,side):
    def p(x,y,z):return (x*side,y,z)
    # Sleeve cap, deltoid, elbow darts and forearm form a single swept pattern.
    sleeve=shaped([
       (p(-.022,.137,.092),.073,.073,.002),
       (p(-.015,.103,.059),.165,.135,.005),
       (p(-.01,.058,.014),.199,.18,.006),
       (p(.005,-.011,-.037),.218,.209,.007),
       (p(.021,-.113,-.118),.215,.21,.01),
       (p(.044,-.202,-.186),.203,.198,.01),
       (p(.054,-.297,-.232),.195,.19,.012),
       (p(.076,-.38,-.293),.212,.208,.013),
       (p(.088,-.425,-.33),.19,.179,.014),
       (p(.096,-.482,-.364),.204,.196,.013),
       (p(.101,-.543,-.399),.191,.19,.009),
       (p(.107,-.598,-.46),.186,.18,.008),
       (p(.107,-.627,-.516),.185,.18,.006),
       (p(.105,-.646,-.59),.187,.189,.008),
       (p(.103,-.642,-.651),.196,.20,.013),
       (p(.092,-.629,-.71),.175,.17,.012),
       (p(.086,-.607,-.777),.192,.179,.012),
       (p(.075,-.592,-.86),.182,.177,.008),
       (p(.068,-.586,-.916),.163,.163,.013),
       (p(.059,-.575,-.965),.172,.171,.014),
       (p(.047,-.56,-1.016),.157,.149,.011),
       (p(.037,-.552,-1.04),.14,.134,.006),
    ],LINEN if julius else 0xe8dcc4,20)
    tube([r[0 if side==1 else 10] for r in sleeve[2:-1]],.005,FLAX,4)
    for i in [7,9,15,18]:
        tube([sleeve[i][(j+(0 if side==1 else 10))%20] for j in range(-3,5)],
             [.001,.003,.006,.008,.008,.007,.004,.001],FLAX,4)
    cuff=shaped([(p(.045,-.554,-1.005),.164,.161,.002),
                 (p(.034,-.548,-1.038),.165,.16,.002),
                 (p(.024,-.546,-1.132),.154,.149,.001),
                 (p(.021,-.546,-1.153),.152,.148,.001)],SNOW,18)
    for j in [1,3]:tube(cuff[j]+[cuff[j][0]],.005,FLAX,4)
    ell(p(.194,-.541,-1.096),(.013,.03,.03),BRASS,8,5,mat=-1)
    if not julius:
        for j in range(3):
            ell(p(.237-j*.007,-.61+j*.008,-.835-j*.062),(.013,.024,.024),OXIDE,7,4,mat=-1)
    # Leather driving gloves for the reins, knitted gloves on the helper.
    hide=0x80523a if julius else 0x64665e
    highlight=0x9d6e4e if julius else 0x8f8e7f
    shaped([(p(.024,-.551,-1.116),.115,.102,.001),
            (p(.022,-.552,-1.174),.13,.119,.001),
            (p(.024,-.545,-1.239),.153,.115,.001),
            (p(.025,-.54,-1.292),.151,.106,.001),
            (p(.023,-.545,-1.331),.139,.092,.001),
            (p(.025,-.561,-1.382),.107,.062,.001)],hide,16)
    for i in range(4):
        x=-.081+i*.071
        z=-1.32-.022*sin(pi*i/3)+.024*(i==3)
        r=.041-.004*(i==3)
        tube([p(x,-.506,z+.049),p(x,-.519,z-.04),p(x-.004,-.567,z-.082),
              p(x-.014,-.625,z-.087),p(x-.021,-.673,z-.052),
              p(x-.028,-.677,z-.014),p(x-.03,-.666,z+.007)],
              [r,r,r,r*.96,r*.94,r*.81,r*.34],hide,8)
        tube([p(x,-.466,z+.037),p(x,-.475,z-.019),
              p(x,-.495,z-.046)], [.002,.004,.001],highlight,4)
        if i<3:
            tube([p(.02+(x+.034)*.7,-.44,-1.179),p(x+.034,-.422,-1.245),
                  p(x+.034,-.435,-1.302)],.005,highlight,5)
    tube([p(-.048,-.579,-1.20),p(-.118,-.566,-1.232),p(-.154,-.567,-1.299),
          p(-.158,-.592,-1.346),p(-.137,-.616,-1.39),p(-.106,-.626,-1.402)],
         [.066,.063,.054,.054,.049,.026],hide,8)

def collar(julius):
    cloth=SHIRT if julius else JACKET
    loft([(0,1.49,-.01,.222,.205),(0,1.623,-.012,.241,.212),
          (0,1.77,-.013,.219,.198),(0,1.93,-.006,.238,.215)],
          0xd4a282 if julius else 0xc79271,18)
    loft([(0,1.618,-.015,.302,.25),(0,1.656,-.012,.323,.259),
          (0,1.724,-.018,.285,.238),(0,1.766,-.014,.252,.225)],SNOW,24)
    for side in [-1,1]:
        a=(side*.014,1.748,-.257)
        b=(side*.274,1.687,-.19)
        c=(side*.192,1.455,-.37)
        d=(side*.106,1.584,-.316)
        quad(a,d,c,b,SNOW)
        tube([a,d,c,b],.006,FLAX,4)
    if julius:
        tape(cloth,[(pi,y,.078) for y,*_ in SHIRT[4:-1]],SNOW)
        for j in range(6):mount(cloth,pi,.59+j*.156,.041,0xc5ab80,.02)

def scarf():
    part('helper.scarf')
    # Charcoal ribbed wool rolled over the cream lapels, with a muted moss edge.
    for row in range(3):
        points=[]
        for i in range(37):
            angle=TAU*i/36
            r=.29+.035*sin(angle+.7*row)
            points.append((r*sin(angle),-.11+.064*row+.039*cos(angle+row*.55),r*cos(angle)))
        tube(points,.076 if row==0 else .068,WOOL if row!=1 else TWEED,8)
    shaped([((-.095,-.038,-.257),.145,.116,.004),
            ((-.122,-.155,-.285),.134,.129,.007),
            ((-.105,-.225,-.31),.115,.107,.006),
            ((-.078,-.302,-.355),.102,.089,.006),
            ((-.031,-.438,-.409),.097,.066,.005)],WOOL,16)
    ell((.216,-.032,.226),(.17,.13,.163),WOOL,12,7)
    for i in range(7):
        part('helper.scarf'+str(i))
        def rib(u,t):
            return ((u-.5)*.23,-.067*t+.016*sin(u*pi)+.005*cos(8*pi*u),.152*t)
        pattern=0x706c55 if i in [1,5] else WOOL
        grid([[rib(j/16,t) for j in range(17)] for t in [0,.5,1]],pattern,flip=True)
        for j in [0,4,8,12,16]:
            tube([rib(j/16,0),rib(j/16,1)],.004,TWEED if i not in [1,5] else 0xa49875,4)
        if i==6:
            for j in range(12):
                x,y,z=rib(j/11,1)
                tube([(x,y,z),(x-.006,y-.025,z+.047),
                      (x+.01*sin(j),y-.057,z+.097+.017*sin(5*j))],[.008,.007,.003],TWEED,4)

def build():
    for julius in [True,False]:
        name='julius' if julius else 'helper'
        part(name+'.torso')
        drape(SHIRT if julius else JACKET,LINEN if julius else 0xe8dcc4)
        if julius:
            braces()
            loft([(0,y,.012,w,d) for y,w,d in [
                (.255,.507,.363),(.325,.52,.373),(.451,.526,.363),(.48,.522,.361)]],0x594637,24)
            loft([(0,.386,.014,.528,.379),(0,.463,.014,.528,.379)],HIDE,28)
            buckle(SHIRT,pi,.428,.185,.056)
        else:
            coat()
        collar(julius)
        for side in [-1,1]:limbs(julius,side)
        for side,label in [(-1,'leftArm'),(1,'rightArm')]:
            part(name+'.'+label)
            arm(julius,side)
    scarf()
