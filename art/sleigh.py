"""Julius' two-place mail sleigh. Dimensions are in the flight rig's Y-up coordinates.

The sheer, runners and carved panels are defined by their individual stations.
The rear and side shields use separate inlaid brass, hardwood and lacquer faces.
"""
from math import cos, sin, pi, hypot
from studio import part, grid, ell, box, tube, tri, quad, loft

GOLD, PALE, SHADE = 0xC78F45, 0xE8BF78, 0x805533
IRON, STEEL = 0x383839, 0x8A8981
WALNUT, BURL, EDGE, DARK = 0x613621, 0x925033, 0xB37946, 0x301D1B
HIDE, WELT, SADDLE = 0x542E27, 0xA0603D, 0x734337
PAINT, INLAY = -4, -5
TWO_PI = 2*pi
# Longitudinal bulkheads, from the raised prow to the rounded transom.
# z, half beam, chine height, sheer height.
FRAMES = (
    (-3.46, 2.08, 1.46, 3.25), (-3.35, 2.21, 1.29, 3.20),
    (-3.12, 2.37, 1.13, 3.07), (-2.78, 2.47, 1.03, 2.85),
    (-2.30, 2.55, .97, 2.52), (-1.85, 2.60, .95, 2.26),
    (-1.40, 2.64, .94, 2.14), (-1.00, 2.66, .94, 2.14),
    (-.55, 2.68, .94, 2.23), (-.02, 2.69, .94, 2.44),
    (.45, 2.68, .94, 2.69), (.91, 2.66, .94, 2.88),
    (1.38, 2.64, .94, 2.94), (1.89, 2.61, .96, 2.92),
    (2.35, 2.57, .99, 2.85), (2.78, 2.53, 1.04, 2.82),
    (3.11, 2.47, 1.10, 2.86), (3.34, 2.39, 1.18, 2.95),
)
STRIPES = (0x552C24, 0x783728, 0x91412D, 0x8C3C29, 0x853829, 0x743022, 0x502320)


def lin(a, b, t):
    return tuple(x+(y-x)*t for x,y in zip(a,b))


def profile(z):
    for a,b in zip(FRAMES,FRAMES[1:]):
        if z <= b[0]:
            return lin(a,b,(z-a[0])/(b[0]-a[0]))
    return FRAMES[-1]


def sheer(z, u, side=1, relief=0):
    _,w,lo,hi = profile(z)
    # The lower strakes flare out from a narrower floor, then tumble home.
    x = w*(.775+.258*u*(2-u)-.033*u**4)
    return (side*(x+relief),lo+(hi-lo)*u,z)


def endboard(q, u, aft=True, relief=0):
    z = FRAMES[-1 if aft else 0][0]
    w,y,_ = sheer(z,u)
    bow = 1-q*q
    if aft:
        return (w*q, y-.24*bow*u**2, z+.235*bow+relief)
    return (w*q,y-.25*bow*u,z-.28*bow-relief)


def curve(ctrl, steps=12):
    result=[]
    for i in range(steps+1):
        points=list(ctrl)
        while len(points)>1:
            points=[lin(a,b,i/steps) for a,b in zip(points,points[1:])]
        result.append(points[0])
    return result


def oval(p, rx, ry, radius, tint=GOLD, n=24, material=INLAY):
    x,y,z=p
    tube([(x+rx*cos(i*TWO_PI/n), y+ry*sin(i*TWO_PI/n), z) for i in range(n+1)],
         radius,tint,6,mat=material)


def cap(p,r=.042):
    ell(p,(r,r,.68*r),PALE,7,4,mat=INLAY)


def shell():
    zs=[f[0] for f in FRAMES]
    # Hand-bevelled outer planks, dark inner walls and contrasting rubbing strips.
    for side in (-1,1):
        for i,c in enumerate(STRIPES):
            us=[i/7,(i+.10)/7,(i+.9)/7,(i+1)/7]
            rows=[[sheer(z,u,side,r) for u,r in zip(us,(0,.014,.014,0))] for z in zs]
            grid(rows,c,mat=PAINT,flip=side<0)
        grid([[sheer(z,u/7,side,-.135) for u in range(8)] for z in zs],WALNUT,flip=side>0)
        for u in [0,1]:
            grid([[sheer(z,u,side,0),sheer(z,u,side,-.135)] for z in zs],EDGE,flip=(side<0)==(u==1))
        for u,thickness,relief,tint,tag in (
            (.035,.064,.025,SHADE,INLAY),(.118,.026,.022,PALE,INLAY),
            (.825,.036,.02,GOLD,INLAY),(.87,.014,.022,PALE,INLAY),
            (.993,.10,-.027,BURL,0),(1.015,.045,.04,PALE,INLAY),
            (.98,.022,-.147,EDGE,0)):
            tube([sheer(z,u,side,relief) for z in zs],thickness,tint,7,mat=tag)
        for z in (-3.29,-2.37,-.18,1.16,2.86,3.26):
            # Curved strap iron, terminating under the rail with countersunk nails.
            grid([[sheer(z+d,u/8,side,.036) for d in (-.047,.047)] for u in range(9)],
                 SHADE,mat=INLAY,flip=side>0)
            for u in (.16,.65,.91):
                ell(sheer(z,u,side,.055),(.025,.038,.038),PALE,6,3,mat=INLAY)
        for z in (-2.7,-1.55,-.6,.53,1.4,2.16,2.87):
            tube([sheer(z,u/7,side,-.15) for u in range(8)],.049,EDGE,5)
        # Thermal footwell lining and a moulded mahogany handhold.
        tube([sheer(z,1.01,side,-.035) for z in (-1.5,-1.4,-1.0,-.55,-.15)],
             [.06,.115,.126,.115,.06],HIDE,9)
    grid([[sheer(z,0,-1),sheer(z,0,1)] for z in zs],DARK)
    for i in range(11):
        box(((i-5)*.346,1.025,-.22),(.334,.105,5.83),[BURL,WALNUT,0x88553C][i%3])
    box((0,1.26,2.09),(3.93,.29,2.49),WALNUT)
    for aft in (False,True):
        qs=[i/12 for i in range(-12,13)]
        # Fan-shaped sill boards close the bow and stern where the curved
        # transoms rise above the straight footwell.
        row = [endboard(q,0,aft) for q in qs]
        foot = [(q*1.92,1.073,2.60 if aft else -2.8) for q in qs]
        grid([foot, row],WALNUT,flip=aft)
        grid([[(x,y-.10,z) for x,y,z in foot],row],DARK,flip=not aft)
        for i in range(7):
            grid([[endboard(q,u,aft,r) for q in qs] for u,r in (
                (i/7,0),((i+.12)/7,.014),((i+.88)/7,.014),((i+1)/7,0))],
                STRIPES[i],mat=PAINT,flip=not aft)
        grid([[endboard(q,u/7,aft,-.13) for q in qs] for u in range(8)],WALNUT,flip=aft)
        grid([[endboard(q,1,aft,r) for q in qs] for r in (0,-.13)],EDGE,flip=not aft)
        for u,r,tint,tag in ((.018,.06,SHADE,INLAY),(.095,.027,PALE,INLAY),
                              (.872,.021,GOLD,INLAY),(1,.092,BURL,0),(1.019,.044,PALE,INLAY)):
            tube([endboard(q,u,aft,.04) for q in qs],r,tint,7,mat=tag)
        for side in (-1,1):
            tube([endboard(side,u/10,aft) for u in range(11)],.083,GOLD,8,mat=INLAY)


def rear_carving():
    # Project each gouge onto the actual tumblehome, rather than a flat decal.
    def relief(x,y,r=.065):
        u=(y-1.18)/1.56
        for _ in range(3):
            w=sheer(3.34,u)[0]
            q=x/w
            u=(y-1.18+.24*(1-q*q)*u*u)/1.77
        return (x,y,3.34+.235*(1-q*q)+r)

    def blade(base,tip,width,arc,side):
        a,b=base; c,d=tip
        length=hypot(c-a,d-b)
        nx,ny=(b-d)/length,(c-a)/length
        spine=[]
        for i in range(8):
            t=i/7; s=sin(pi*t)
            x=a+(c-a)*t+arc*nx*s; y=b+(d-b)*t+arc*ny*s
            w=width*(.038+.962*s**.76)
            spine.append((relief(x*side,y,.097+.026*s),
                         relief((x+nx*w)*side,y+ny*w),
                         relief((x-nx*w)*side,y-ny*w)))
        for (p,l,r),(pp,ll,rr) in zip(spine,spine[1:]):
            if side<0: l,r,ll,rr=r,l,rr,ll
            quad(p,pp,ll,l,PALE,mat=INLAY)
            quad(p,r,rr,pp,GOLD,mat=INLAY)

    for side in (-1,1):
        for ctrl in (
            ((.35,1.89),(.87,1.64),(1.15,2.44),(1.78,2.06)),
            ((.41,1.91),(.98,2.47),(1.36,1.53),(1.89,1.91)),
            ((.83,1.98),(.47,2.23),(.66,2.45),(.91,2.32)),
            ((1.36,1.90),(1.75,1.90),(1.76,1.52),(1.56,1.58)),
        ):
            tube([relief(side*x,y,.083) for x,y in curve(ctrl,14)],
                 [.032-.019*(j/14) for j in range(15)],GOLD,5,mat=INLAY)
        for base,tip,width,arc in (
            ((.48,1.91),(.83,1.55),.066,-.047),((.56,1.90),(1.03,1.65),.057,.045),
            ((.73,1.99),(1.15,1.84),.074,-.043),((.64,2.19),(.48,2.42),.048,.045),
            ((.96,2.12),(1.34,2.34),.078,.054),((1.30,2.16),(1.83,2.41),.083,.055),
            ((1.34,2.11),(1.86,2.15),.047,.047),((1.48,1.80),(1.19,1.48),.067,-.041),
            ((1.68,1.78),(1.92,1.56),.047,-.027),((.86,1.87),(1.29,1.58),.060,-.038)):
            blade(base,tip,width,arc,side)
        for x,y in ((.90,2.325),(1.54,1.59),(1.77,2.06),(.51,1.61),(1.26,2.44)):
            cap(relief(side*x,y,.095),.038)
        for q in (.83,.965):
            tube([endboard(side*q,u/10,True,.044) for u in range(1,10)],.023,GOLD,6,mat=INLAY)
        # Punched corner shield and cut ruby-glass carriage light.
        x=side*2.125
        _,y,z=relief(x,2.03)
        ell((x,y,z),(.223,.323,.09),DARK,14,7)
        oval((x,y,z+.062),.199,.293,.034,PALE)
        ell((x,y,z+.078),(.145,.228,.135),0x9F2118,14,7,mat=.95)
        ell((x,y,z+.165),(.095,.155,.073),0xFF6540,12,6,mat=1.6)
        for yy in (1.51,2.59):
            cap(relief(x,yy,.08),.06)
    # The eight-point Selbu rose is made from folded brass kites.
    ell((0,1.93,3.632),(.534,.532,.1),DARK,28,8)
    oval((0,1.93,3.692),.50,.50,.043,PALE,40)
    oval((0,1.93,3.714),.427,.427,.016,SHADE,36)
    for i in range(8):
        a=i*pi/4
        dx,dy=cos(a),sin(a)
        def p(r,s=0,h=0):
            return (r*dx-s*dy,1.93+r*dy+s*dx,3.733+h)
        base=p(.062); tip=p(.404); l=p(.251,.082); r=p(.251,-.082); crown=p(.238,0,.047)
        for j,(a1,b1) in enumerate(((base,r),(r,tip),(tip,l),(l,base))):
            tri(a1,b1,crown,[GOLD,PALE,GOLD,SHADE][j],mat=INLAY)
        cap(p(.395,.167),.024)
    cap((0,1.93,3.776),.095)


def ski(side):
    # A laminated ash ski, flat through the load-bearing center and rolled
    # to an almost closed fiddlehead over the forward spring.
    path=[(4.56,.34),(4.32,.245),(4.01,.176),(3.65,.139),(3.18,.126),
          (2.73,.127),(1.69,.134),(.35,.138),(-1.4,.13),(-2.55,.124),
          (-3.20,.139),(-3.71,.182),(-4.18,.28),(-4.61,.43),
          (-4.99,.632),(-5.27,.88),(-5.43,1.163),(-5.47,1.45),
          (-5.39,1.708),(-5.20,1.925),(-4.91,2.082),(-4.61,2.14),
          (-4.28,2.11),(-4.00,1.985),(-3.83,1.78),(-3.80,1.58),
          (-3.88,1.43),(-4.04,1.35),(-4.17,1.368)]
    rows=[];groove=[];shoe=[];pin=[]
    for i,(z,y) in enumerate(path):
        before=path[max(i-1,0)];after=path[min(len(path)-1,i+1)]
        dz=after[0]-before[0];dy=after[1]-before[1]
        length=hypot(dz,dy)
        x=side*(2.73-max(0,i-12)*.025)
        taper=min(1,.55+i*.18,.46+(len(path)-i)*.046)
        def pt(across,up):
            return (x+across*taper,y-dz/length*up*taper,z+dy/length*up*taper)
        rows.append([pt(a,b) for a,b in ((-.125,-.082),(-.154,-.057),(-.154,.067),
            (-.124,.096),(.124,.096),(.154,.067),(.154,-.057),(.125,-.082))])
        groove.append(pt(.157*side,.016))
        shoe.append([pt(-.135,-.081),pt(-.135,-.108),pt(.135,-.108),pt(.135,-.081)])
        pin.append(pt(.156*side,.004))
    grid(rows,BURL,wrap=True)
    grid(shoe,STEEL,mat=-1,wrap=True,flip=True)
    tube(groove,.021,PALE,5,mat=INLAY)
    for end in (0,-1):
        center=tuple(sum(dim)/8 for dim in zip(*rows[end]))
        for i,a in enumerate(rows[end]):
            b=rows[end][(i+1)%8]
            tri(center,a,b,SHADE,mat=INLAY) if end else tri(center,b,a,SHADE,mat=INLAY)
    ell((side*2.73,.34,4.56),(.106,.068,.07),SHADE,8,5,mat=INLAY)
    ell(pin[-1],(.12,.105,.13),PALE,10,5,mat=INLAY)
    for j in (2,5,9,12,15,18,21,24,26):
        ell(pin[j],(.038,.046,.043),GOLD,6,3,mat=INLAY)
    for z in (-2.23,2.06):
        # Double bowed steel leaf springs, stirrups and cross-bolts.
        for h in (0,.085,.17):
            arc=curve(((side*2.73,.29,z-1.05+h),
                       (side*2.46,1.04-h,z-.57),
                       (side*2.46,1.04-h,z+.57),
                       (side*2.73,.29,z+1.05-h)),12)
            grid([[(x+dx,y+dy,zz) for dx,dy in [(-.095,0),(-.095,.055),(.095,.055),(.095,0)]]
                  for x,y,zz in arc],IRON if h else STEEL,mat=-1,wrap=True,flip=True)
        box((side*2.55,.85,z),(.38,.16,.46),GOLD,mat=INLAY)
        for delta in (-.98,.98):
            box((side*2.73,.285,z+delta),(.38,.14,.34),IRON,mat=-1)
            ell((side*2.91,.29,z+delta),(.047,.084,.084),PALE,8,4,mat=INLAY)
        for delta in (-.36,.36):
            tube(curve(((side*2.63,.69,z+delta),(side*2.55,1.02,z+delta),
                        (side*2.05,1.15,z+delta*.7)),6),.07,GOLD,7,mat=INLAY)
        tube([(side*2.58,.88,z),(side*1.53,.89,z)],.12,WALNUT,8)
        box((side*2.37,.91,z),(.098,.27,.285),SHADE,mat=INLAY)
        ell((side*2.75,.855,z),(.045,.095,.095),PALE,8,4,mat=INLAY)
    for direction in (-1,1):
        brace=curve(((side*2.71,.24,direction*.85),(side*2.51,.58,direction*.4),
                     (side*2.18,.97,-direction*.45),(side*1.78,.93,-direction*1.95)),8)
        tube(brace,.045,STEEL,6,mat=-1)
    for h in (-.088,.088):
        tube(curve(((side*2.54,1.85+h,-4.12),(side*2.13,2.67+h,-4.05),
                    (side*2.18,2.91+h,-3.32)),8),.053,GOLD,6,mat=INLAY)


def seats():
    # Rounded, barrel-backed oxblood upholstery; buttons sink into each
    # individual diamond instead of floating in front of a flat seat.
    box((0,1.45,-.2),(4.2,.69,1.98),DARK)
    for side in (-1,1):
        x0=side*1.06
        ell((x0,1.84,-.19),(1.064,.229,1.00),SADDLE,20,10)
        tube([(x0+cos(i*pi/15)*1.04,1.848,-.19+sin(i*pi/15)*.995)
              for i in range(31)],.027,WELT,6)
        def back(u,v):
            x=x0+u*(1.01-.045*v)
            y=1.82+v*(1.15-.19*u**4)
            return (x,y,.47+.116*v-.185*u*u)
        def face(u,v):
            x,y,z=back(u,v)
            # Rolled edge and three rows of depressed leather buttons.
            tuft=abs(sin((u+1)*pi*2+v*pi*2.5)*sin((u+1)*pi*2-v*pi*2.5))
            return (x,y,z+.092+.082*tuft)
        for f,c in ((face,HIDE),(back,SADDLE)):
            grid([[f(i/11,j/15) for i in range(-11,12)] for j in range(16)],c,flip=f==back)
        for u in (-1,1):
            grid([[back(u,v/9),face(u,v/9)] for v in range(10)],HIDE,flip=u>0)
        grid([[back(i/11,1),face(i/11,1)] for i in range(-11,12)],HIDE)
        tube([back(i/14,1) for i in range(-14,15)],.073,WELT,7)
        tube([face(i/14,1) for i in range(-14,15)],.027,EDGE,5)
        for u in (-.75,-.25,.25,.75):
            for v in (.2,.6):
                x,y,z=face(u,v)
                ell((x,y,z+.019),(.05,.05,.028),WELT,7,4)
        for u in (-.5,0,.5):
            for v in (.4,.8):
                x,y,z=face(u,v)
                ell((x,y,z+.019),(.046,.046,.026),WELT,7,4)


def lamps():
    # Turned bronze oil lamps under domed vent caps.
    for side in (-1,1):
        x=side*2.28; z=-2.88
        tube([(side*2.37,2.74,z),(x,2.96,z)],.072,SHADE,7,mat=INLAY)
        loft([(x,y,z,r,r) for y,r in ((2.84,.085),(2.969,.254),(3.008,.25),
              (3.053,.195),(3.09,.18))],GOLD,14,mat=INLAY)
        loft([(x,y,z,r,r) for y,r in ((3.045,.158),(3.15,.202),(3.38,.186),
              (3.504,.148))],0xFFB54C,10,mat=1.65)
        loft([(x,y,z,r,r) for y,r in ((3.48,.216),(3.52,.273),(3.57,.25),
              (3.658,.14),(3.724,.11),(3.79,.115),(3.818,.055))],SHADE,14,mat=INLAY)
        for i in range(6):
            a=i*pi/3
            tube([(x+cos(a)*r,y,z+sin(a)*r) for y,r in ((3.02,.198),(3.2,.22),(3.5,.19))],
                 .019,PALE,5,mat=INLAY)
        oval((x,3.875,z),.088,.116,.02,GOLD,16)


def dash():
    # Dashboard and hand-built mechanical telemetry, visible from the driver's seat.
    box((0,2.565,-3.115),(3.66,.73,.29),WALNUT)
    box((0,2.868,-3.082),(3.7,.095,.35),EDGE)
    box((0,2.865,-2.901),(3.7,.047,.043),PALE,mat=INLAY)
    for x in (-1.48,1.48):
        oval((x,2.73,-3.55),.127,.157,.035,PALE,18)
        tube([(x,2.62,-3.54),(x,2.44,-3.24),(x,2.44,-2.91)],.047,GOLD,7,mat=INLAY)
    for x in (-.83,0,.83):
        r=.33 if x==0 else .245
        y=2.59
        loft([(x,y,z,r*t,r*t) for z,t in ((-3.0,1.15),(-2.92,1.19),(-2.89,1.07))],
             SHADE,20,axis='z',mat=INLAY)
        loft([(x,y,-2.89,r,r),(x,y,-2.874,r,r)],0xE2CA96,22,axis='z')
        oval((x,y,-2.863),r,r,.027,PALE,22)
        for i in range(13):
            a=-pi*.25+i*pi/8
            tube([(x+r*cos(a)*q,y+r*sin(a)*q,-2.862) for q in (.86,.61 if i%3==0 else .75)],
                 .0095,IRON,4,mat=-1)
        a=pi/2+.95*x
        tube([(x+r*cos(a)*q,y+r*sin(a)*q,-2.842) for q in (-.17,.76)],
             [.021,.007],0x762D22,5)
        cap((x,y,-2.825),.032)
    for x in (-1.35,1.35):
        tube([(x,2.36,-2.95),(x,2.64,-2.62)],.05,STEEL,7,mat=-1)
        ell((x,2.66,-2.615),(.098,.101,.098),BURL,10,5)


def build():
    part("sleigh")
    shell()
    rear_carving()
    for side in (-1,1):
        ski(side)
    for z in (-2.23,2.06):
        box((0,.892,z),(4.95,.178,.19),WALNUT)
    seats()
    lamps()
    dash()
