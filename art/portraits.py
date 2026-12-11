"""Sculpted pilot busts. Coordinates are local to the facial animation joints."""
from studio import *
from math import pi, tau, sin, cos, sqrt, exp, copysign


def blend(a, b, t):
    t = min(1, max(0, t))
    return sum(round(((a >> k) & 255) * (1-t) + ((b >> k) & 255) * t) << k for k in (16, 8, 0))


def gauss(a, b):
    return exp(-a*a-b*b)


def profile(x, rows):
    """Rounded cubic transitions between manually shaped transverse sections."""
    i = next((i for i in range(len(rows)-1) if rows[i+1][0] >= x),len(rows)-2)
    a, b, c, d = rows[max(0,i-1)],rows[i],rows[i+1],rows[min(i+2,len(rows)-1)]
    h = c[0]-b[0]
    t = max(0,min(1,(x-b[0])/h))
    return tuple((1-t*t*(3-2*t))*b[j]+(t*t*(3-2*t))*c[j] +
        h*t*(1-t)*((1-t)*(c[j]-a[j])/(c[0]-a[0])-t*(d[j]-b[j])/(d[0]-b[0]))
        for j in range(1,len(b)))


def face(j, skin):
    # From the soft pad of the chin through the jaw angle, zygoma, brow and crown.
    rings = [
        (-.525,.012,-.276,-.251),(-.508,.116,-.382,-.077),
        (-.467,.213,-.425,.036),(-.397,.297,-.423,.151),
        (-.344,.334,-.415,.21),(-.288,.357,-.423,.252),
        (-.216,.382,-.409,.298),(-.135,.402,-.401,.34),
        (-.056,.411,-.389,.376),(.012,.407,-.376,.392),
        (.087,.398,-.37,.403),(.156,.399,-.388,.408),
        (.228,.404,-.398,.406),(.323,.395,-.377,.387),
        (.387,.366,-.336,.327),(.474,.276,-.238,.235),(.53,.04,-.025,.05)]
    rows=[]
    for k in range(39):
        y=-.525+k*1.055/38
        width, front, rear=profile(y,rings)
        row=[]
        for i in range(52):
            t=tau*i/52
            x=width*sin(t)*(1 if j else .938)
            a=abs(x)
            z=rear-(rear-front)*(.5+.5*cos(t))
            if cos(t)>0:
                # Paired nasolabial folds, orbital rims and the shallow groove above the lip.
                pad=gauss((a-.235)/.121,(y+.089)/.117)
                fold=gauss((a-.127+.41*(y+.17))/.019,(y+.251)/.102)
                mouth=gauss(a/.148,(y+.279)/.058)
                z+=cos(t)*(-pad*(.094 if j else .076)+fold*(.016 if j else .009)
                   +.036*gauss((a-.172)/.094,(y-.088)/.045)
                   -.037*gauss((a-.165)/.132,(y-.167)/.062)
                   -.024*mouth+.014*gauss(a/.02,(y+.235)/.035)
                   +.012*gauss(a/.087,(y+.38)/.018)
                   -.015*gauss(a/.103,(y+.447)/.051))
            # Crown is tucked inside the shell at its curved temple and nape cuts.
            taper=max(0,min(1,(y-.112)/.204))*(1-max(0,cos(t))**3)
            row.append((x*(1-.185*taper),y,z*(1-.18*taper)))
        rows.append(row)
    def complexion(x,y,z):
        a=abs(x)
        blush=gauss((a-.238)/.111,(y+.118)/.088) if z<-.24 else 0
        base=blend(skin,0xAB6249, .1+.18*max(0,-y-.19)*2+.18*max(0,z+.12))
        return blend(base,0xC76451 if j else 0xB86555,blush*.60)
    grid(rows,complexion,mat=-6,wrap=True,flip=True)
    nose=0xDB9F7D if j else 0xCD9274
    # The nasal bridge is flattened at the root, expanding into the rounded tip.
    loft([(0,-.215,-.462,.027,.024),(0,-.202,-.478,.054,.065),
          (0,-.178,-.482,.078,.092),(0,-.149,-.484,.082,.106 if j else .093),
          (0,-.124,-.471,.073,.103 if j else .096),(0,-.065,-.457,.06,.088),
          (0,.012,-.425,.055,.075),(0,.13,-.38,.057,.059)],
         lambda x,y,z:blend(nose,0xC36C58,gauss((y+.157)/.073,(z+.59)/.061)*.64),20)
    for s in [-1,1]:
        ell((s*.073,-.17,-.472),(.054,.042,.061),nose,14,8)
        ell((s*.063,-.195,-.519),(.027,.009,.018),0x854733,9,5,rot=(.42,0,s*.08))
        tube([(s*.058,-.178,-.539),(s*.082,-.173,-.535),(s*.104,-.172,-.519),
              (s*.12,-.167,-.496)], [.004,.007,.006,.002],0xE1A886,5)
        # A tucked ear and the raised outer helix are visible below the padded headsets.
        ell((s*.39,-.066,.023),(.063,.13,.076),skin,13,8)
        tube([(s*.424,-.166,-.006),(s*.447,-.109,-.02),(s*.449,-.063,-.026),
              (s*.444,-.037,-.009),(s*.429,-.062,.03)],
             [.012,.016,.015,.018,.006],0xC68D73,6)
        if not j:
            tube([(s*.112,-.195,-.437),(s*.145,-.226,-.412),
                  (s*.169,-.26,-.393),(s*.18,-.289,-.383)],
                 [.001,.003,.003,.0007],0xB47C61,4)


def cap(j):
    hide = 0x633828 if j else 0x4D2F25
    pipe = 0x976441 if j else 0x7A5138
    wax = 0xC69A6E
    brass=0xBD9456
    def shell(t,a,d=0):
        # A deeper nape, temple horns above the lugs, lower cut over the ears.
        edge=.236-.351*(.5-.5*cos(a))-.213*sin(a)**4
        angle=t*pi*.5
        r=cos(angle)
        return ((.463+d)*r*sin(a),edge+(.655-edge)*sin(angle),
                .019-(.47+d)*r*cos(a))
    rows=[[shell(i/20*.9999,k*tau/64) for k in range(64)] for i in range(21)]
    grid(rows,lambda x,y,z:blend(hide,pipe,.11+.13*cos(17*x)*cos(7*z)+.065*sin(44*z+3*x)),wrap=True,flip=True)
    # Rolled leather welt, shearling underbinding, and saddler's seams radiating from crown.
    for t,d,r,c in [(0,-.009,.023,0x39251F),(.012,.002,.014,pipe)]:
        tube([shell(t,k*tau/72,d) for k in range(73)],r,c,6)
    for a in [-2.62,-1.57,-.52,.52,1.57,2.62]:
        path=[shell(.98*i/18,a,.004) for i in range(19)]
        tube(path,.0085,blend(pipe,hide,.37),5)
        for k in range(11):
            v=.035+.076*k
            tube([shell(v,a+.029,.009),shell(v+.038,a+.029,.009)],.0028,wax,4)
    ell((0,.653,.019),(.05,.013,.05),hide,12,6)
    for s in [-1,1]:
        x=.426*s
        # Padded leather ear flaps nest against a pressed copper headset cup.
        loft([(x,-.246,.015,.021,.046),(x,-.23,.019,.046,.091),
              (x,-.146,.019,.059,.15),(x,.016,.03,.054,.182),
              (x,.172,.021,.057,.186),(x,.26,.018,.031,.089)],hide,14)
        ell((s*.472,-.02,.025),(.047,.16,.139),0x38271F,16,10)
        ell((s*.499,-.018,.024),(.028,.13,.112),pipe,16,10)
        ell((s*.519,-.018,.024),(.015,.106,.091),hide,16,10)
        for k in range(6):
            a=k*tau/6
            ell((s*.531,-.018+.109*sin(a),.024+.093*cos(a)),(.008,.009,.009),brass,6,4,mat=-1)
        ell((s*.536,-.018,.024),(.009,.042,.036),brass,12,6,mat=-1)
        # Chin strap folds under the jaw.
        tube([(s*.46,-.185,.017),(s*.391,-.303,-.05),(s*.28,-.44,-.068),
              (s*.127,-.484,-.081),(0,-.49,-.08)],.024,0x392A22,6)
        ell((s*.467,-.201,.014),(.018,.025,.025),brass,8,5,mat=-1)
    def band(a,dy,d=0):
        return ((.479+d)*sin(a),.119+.018*cos(a)+dy,.021-(.476+d)*cos(a))
    start=1.028
    arc=[start+(tau-2*start)*i/64 for i in range(65)]
    grid([[band(a,h) for a in arc] for h in [-.071,-.061,0,.061,.071]],0x33261E,flip=True)
    for h in [-.064,.064]:
        tube([band(a,h,.003) for a in arc],.0082,0x654534,5)
        for k in range(0,64,2):
            tube([band(arc[k],h*.8,.004),band(arc[k]+.055,h*.8,.004)],.0025,0xAE885D,3)
    # Rear slide buckle and the double layer of leather running through it.
    for x in [-.108,.0,.108]:
        tube([(x,.03,.502),(x,.172,.502)],.010,brass,7,mat=-1)
    for y in [.03,.172]:
        tube([(-.108,y,.502),(.108,y,.502)],.010,brass,7,mat=-1)
    box((.061,.101,.503),(.089,.111,.018),hide)
    ell((.074,.101,.514),(.011,.011,.005),brass,8,4,mat=-1)


def goggles(j):
    """Moulded flight lenses have clipped nasal corners and a chamfered rolled rim."""
    aged=0xBA8D50 if j else 0xB9905A
    gold=0xE1BB76
    rubber=0x281F1A
    for s in [-1,1]:
        def lens(t,r,depth):
            # Superelliptical lens with a slight downward cant toward the wings.
            c,v=cos(t),sin(t)
            u=copysign(abs(c)**.53,c)
            v=copysign(abs(v)**.58,v)
            x=.214+r*.181*u
            y=.104+r*(.137*v+.009*u)
            if u<0 and v<0:
                y+=.049*r*u*v
                x+=.021*r*u*v
            return (s*x,y,-.552+.089*(x/.411)**2+.014*r*r+depth)
        angles=[i*tau/40 for i in range(40)]
        for (start,end,tint,material) in [
            ((1.133,.103),(1.149,.045),rubber,0),
            ((1.149,.045),(1.12,.019),0x694630,0),
            ((1.12,.019),(1.108,-.004),aged,-1),
            ((1.108,-.004),(1.066,-.015),gold,-1),
            ((1.066,-.015),(1.018,-.015),aged,-1),
            ((1.018,-.015),(.986,-.006),0x433124,0),
            ((.986,-.006),(.97,.007),rubber,0),
        ]:
            grid([[lens(t,r,d) for t in angles] for r,d in [start,end]],tint,material,True,s>0)
        def lens_tint(x,y,z):
            glass=blend(0x6C4932,0x886540,.62+.43*cos(y*14+x*6))
            return blend(glass,0x587883,.8*max(0,min(1,(y-.137)/.079)))
        grid([[lens(t,r,.005) for t in angles] for r in [.97,.82,.58,.36,.16,.001]],
            lens_tint,-2,True,s>0)
        for k in range(12):
            t=tau*(k+.5)/12
            ell(lens(t,1.045,-.018),(.006,.006,.005),gold,6,4,mat=-1)
        for k in range(2):
            tube([lens(1.285+i*.07,.785+k*.07,-.004) for i in range(9)],
                 [.001,.002,.004,.005,.005,.004,.003,.002,.001],0x79A6B3,4,.28)
        # Strap adjusters, bearing pins and hardware at the temple.
        box((s*.43,.116,-.306),(.084,.115,.201),0x382720,rot=(0,s*.212,0))
        for h in [.066,.166]:
            tube([(s*.425,h,-.391),(s*.468,h,-.336),(s*.48,h,-.254)],.011,aged,6,-1)
        for z in [-.335,-.289,-.245]:
            tube([(s*.474,.064,z),(s*.474,.166,z)],.009,aged,6,-1)
        ell((s*.483,.115,-.307),(.012,.032,.032),gold,10,5,mat=-1)
    tube([(-.064,.141,-.523),(-.041,.154,-.536),(0,.158,-.546),(.041,.154,-.536),(.064,.141,-.523)],
         [.013,.019,.025,.019,.013],0x38261F,8)
    tube([(-.06,.14,-.546),(0,.152,-.568),(.06,.14,-.546)],.008,aged,7,-1)
    # The radio spring is visible against the sky and fixed to a knurled brass collar.
    loft([(0,.638,.043,.076,.076),(0,.661,.043,.077,.077),(0,.674,.043,.052,.052),
          (0,.716,.043,.052,.052),(0,.719,.043,.045,.045)],aged,16,mat=-1)
    turns=6 if j else 5
    spring=[]
    lean=.092 if j else -.068
    length=.303 if j else .273
    for k in range(turns*10+1):
        u=k/(turns*10)
        t=u*tau*turns
        spring.append((lean*u*u+.04*cos(t),.709+length*u,.043+.039*sin(t)+.047*u*u))
    tube(spring,.011,0xA17745,6,-1)
    ell((lean,.709+length,.09),(.04,.027,.04),aged,10,6,mat=-1)


def expressions(name,j):
    part(name+'.eyes')
    for s in [-1,1]:
        x=s*.182
        # Small hints of eyes behind the smoked amber lenses, with a dark upper waterline.
        for layer in range(2):
            row=[]
            for i in range(19):
                t=i/9-1
                w=.093*t
                row.append((x+s*w,(.037 if layer else -.025)*(1-t*t)+.005*t,
                     .001+.075*(abs(x+s*w)/.41)**2-.002*(1-t*t)))
            if layer==0:low=row
            else:high=row
        grid([low,high],0x503622,flip=s>0)
        tube(high,[.002+.004*sin(i*pi/18) for i in range(19)],0x3A2A24,5)
        ell((x,.003,.011),(.036,.034,.009),0x53625F if j else 0x673F26,13,7,
            rot=(0,-s*.144,0))
        ell((x,.004,.005),(.018,.018,.008),0x251E19,10,6)
        ell((x-.01,.017,-.004),(.006,.005,.003),0xF7F1DE,6,4,mat=.35)
    part(name+'.lids')
    for s in [-1,1]:
        tube([(s*(.182+.09*t),-.006-.009*(1-t*t),-.49+.075*((.182+.09*t)/.41)**2)
              for t in (i/6-1 for i in range(13))],.006,0x4E3D31,5)
    part(name+'.brows')
    for s in [-1,1]:
        for i in range(13):
            t=i/12
            x=.068+.255*t
            y=-.018+.019*sin(pi*t)-.019*t
            z=-.017+.111*(x/.41)**2
            tube([(s*x,y,z),(s*(x+.025),y+.023,z+.001),(s*(x+.047),y+.018,z+.018)],
                 [.008,.011,.001],(0xE7D8BA if i%3 else 0xC6B599) if j else 0x69422C,4)
    part(name+'.smile')
    # Sculpt both lips around a narrow mouth opening. The whole chin assembly can speak.
    for s in [-1,1]:
        tube([(0,.004,0),(s*.036,.011,.001),(s*.074,.008,.008),
              (s*.119,.016,.026),(s*.151,.033,.044)],
             [.013,.016,.011,.008,.002],0x9E5B4A,6)
    line=[(t*.148,.026*t*t-.005,.044*t*t-.002) for t in (i/9-1 for i in range(19))]
    tube(line,[.003+.01*sin(i*pi/18) for i in range(19)],0x532D26,6)
    tube([(x,y-.013,z+.004) for x,y,z in line],
         [.001+.018*sin(i*pi/18) for i in range(19)],0xC07964,6)


def hair(name,j):
    """Grouped locks are deliberately irregular at the hairline and curl in the slipstream."""
    base=0xC9BFA7 if j else 0x55392A
    light=0xF0E8D4 if j else 0x8B6041
    part(name+'.head')
    # A shaped nape under the leather helmet. Avoid a second beard on the rear of the head.
    # Narrow backing strip hides the join between the goggle band and the hair.
    back=[]
    for yy, r in [(-.29,.329),(-.19,.403),(-.06,.432),(.042,.427)]:
        back.append([(r*sin(a),yy,r*cos(a)+.024) for a in (-1.53+3.06*i/28 for i in range(29))])
    grid(back,blend(base,0x30241F,.32))
    for k in range(24):
        a=-1.56+k*3.12/23
        phase=k*2.4
        length=(.334 if j else .256)+.044*sin(phase*.72)
        points=[]
        for i in range(11):
            t=i/10
            radius=.388+sin(t*3.8)*.057+.027*cos(phase+7*t)
            aa=a+.058*sin(phase+6*t)
            points.append((radius*sin(aa),.046-length*t,radius*cos(aa)+.016+.038*t))
        tube(points,[.055+.002*i if i<6 else .068*(11-i)/6 for i in range(11)],
             blend(base,light,.24+.21*sin(phase)),7)
        for strand in [1 if k%2 else -1]:
            line=[]
            for i,(x,y,z) in enumerate(points):
                t=i/10
                d=.05*(1-t*t)
                line.append((x+d*sin(a)+.015*strand*cos(a),y,z+d*cos(a)-.015*strand*sin(a)))
            tube(line,[.008*(1-i/12) for i in range(11)],blend(base,light,.5+.35*cos(phase+strand)),4)
    if j:
        # Dense undercoat anchored under the chin, not a chain of round primitive tufts.
        loft([(0,-1.095,-.462,.025,.04),(0,-1.02,-.463,.15,.087),
              (0,-.88,-.445,.252,.155),(0,-.631,-.422,.347,.18),
              (0,-.46,-.338,.407,.211),(0,-.365,-.261,.421,.232),
              (0,-.313,-.238,.401,.161)],base,24)
        for s in [-1,1]:
            for n in range(8):
                pts=[]
                for i in range(11):
                    t=i/10
                    pts.append((s*(.381-.122*t+.028*sin(t*6+n)),
                       -.098-.024*n-(.52+.12*sin(n*2))*t,
                       -.156-.032*n-.212*t+.044*cos(t*8+n)))
                tube(pts,[.048+.018*sin(i*pi/10)-.043*(i/10)**4 for i in range(11)],
                     blend(base,light,.38+.28*cos(n*2)),7)
        # The moustache rolls away from the philtrum, leaving the centre of the lip clear.
        for s in [-1,1]:
            for n in range(7):
                path=[]
                for i in range(12):
                    t=i/11
                    path.append((s*(.009+.284*t+.011*sin(n)), -.237-.007*n+.016*sin(pi*t*2)-.087*t*t,
                              -.531-.011*n+.107*t*t-.024*sin(t*pi)))
                tube(path,[.022+.012*sin(i*pi/11)-.02*(i/11)**3 for i in range(12)],
                        blend(base,light,.35+.078*n),6)
                tube([(x,y+.009,z-.027*(1-i/13)) for i,(x,y,z) in enumerate(path)],
                        [.0055*(1-i/13) for i in range(12)],light,4)
    part(name+'.curls')
    if j:
        # Wavy, overlapping secondary locks curling out from the chin and cheeks.
        for k in range(72):
            a=(k/71-.5)
            phase=k*2.39996
            points=[]
            for i in range(19):
                t=i/18
                length=.78-.76*a*a+.115*sin(phase)
                curl=phase+t*(13+4*cos(phase))
                x=a*(.78-.31*t*t)+.029*sin(curl)+.014*sin(21*t+phase)
                y=.051-t*length+.018*cos(curl)
                z=-.075+.48*a*a-.086*sin(pi*t)+.029*cos(curl)+.068*t*t
                points.append((x,y,z))
            tube(points,[.016*(1-(i/19)**3) for i in range(19)],blend(0xC7B89E,0xFFF1D8,.48+.42*sin(phase)),5)

    for k in range(25 if j else 13):
        a=(k/24-.5) if j else k/12-.5
        phase=k*2.399963
        length=(.849-.78*a*a+.077*sin(phase)) if j else (.161+.053*sin(phase))
        points=[]
        for i in range(15):
            t=i/14
            x=a*(.729 if j else .614)*(1-.55*t*t)+(.026*sin(t*12+phase*.25)+.01*sin(t*18+phase))*t
            centre= (.168*a*a*3-.077*sin(2.45*t)) if j else (.045-.55*x*x)
            points.append((x+(.016+.025*t)*sin(phase+t*11),-.008-length*t-.021*sin(phase+6*t)*t,
                           centre+(.016+.026*t)*cos(phase+t*11)+.088*t*t))
        tube(points,[.032+.014*sin(t*pi)-.029*t**4 for t in (i/14 for i in range(15))],
             blend(base,light,.39+.26*sin(phase)),6)
        for strand in [1 if k%2 else -1]:
            tube([(x+strand*.016*(1-i/16),y,z+(-1 if j else 1)*(.036-.032*(i/14)**4))
                  for i,(x,y,z) in enumerate(points)],
                 [.007*(1-i/16) for i in range(15)],blend(base,light,.67+.32*sin(phase+strand)),4)


def build():
    for name,j in [('julius',True),('helper',False)]:
        part(name+'.head')
        face(j,0xD4A282 if j else 0xC79271)
        cap(j)
        goggles(j)
        expressions(name,j)
        hair(name,j)
