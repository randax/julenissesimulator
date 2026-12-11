"""Rangifer tarandus. Articulated winter team, in local harness coordinates.

The silhouette is built from painted transverse contour stations. The dorsal
axis rolls from the spine into the nape to keep the chest, shoulders and neck
on a single skin. All pin locations match the animated gait in the simulator.
"""
from studio import *
from math import sin, cos, pi, exp
from random import Random

TAU = pi * 2
BRASS = 0xCB9751
HIDE = 0x472A20
TRIM = 0x98623B
IVORY = 0xDFD3B8
SOOT = 0x332622


def blend(a, b, t):
    t = max(0, min(1, t))
    return sum(round(((a >> i) & 255) * (1-t) + ((b >> i) & 255) * t) << i for i in (16,8,0))


def ramp(a,b,x):
    t = max(0,min(1,(x-a)/(b-a)))
    return t*t*(3-2*t)


def sample(controls, steps=2):
    """Cardinal splines through the artist's cross-section curves."""
    out = []
    for j in range(len(controls)-1):
        rows = [controls[max(0,min(len(controls)-1,j+k))] for k in (-1,0,1,2)]
        for i in range(steps):
            t = i/steps
            out.append(tuple(b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))) for a,b,c,d in zip(*rows)))
    return out+[controls[-1]]


def sweep(controls, color, n=24, steps=2, haunches=False):
    """Controls: y, z, width, dorsal, ventral, spine angle and flank taper."""
    rings = []
    for y,z,w,up,down,tilt,taper in sample(controls,steps):
        pts = []
        for i in range(n):
            a = TAU*i/n
            side, back = cos(a),sin(a)
            # Hollow behind the forelegs, paired muscles either side of the spine.
            r = back*(up if back>=0 else down)
            x = side*w*(1-taper*back)
            if haunches:
                rump = ramp(.55,1.42,z)
                bulge = exp(-((abs(side)-.59)/.29)**2)
                r += rump * (.065*bulge - .018)*max(0,back)
                zoff = rump*(.095*bulge-.062*exp(-(side/.23)**2))*min(1,w/.47)
            else:
                zoff = 0
            # More room for the outside of the bend under the sternum.
            inner = tilt
            if haunches and back > 0:
                inner -= back * .405 * exp(-((y-3.235)/.46)**2)
                inner += back * .194 * exp(-((z+1.05)/.195)**2)
            pts.append((x,y+cos(inner)*r,z+sin(inner)*r+zoff))
        rings.append(pts)
    grid(rings,color,wrap=True,flip=True)
    # The first contour faces +Z. Reverse the final contour for the nose.
    for ring in (rings[0],rings[-1][::-1]):
        centre=tuple(sum(axis)/len(ring) for axis in zip(*ring))
        for i,p in enumerate(ring):
            tri(centre,p,ring[(i+1)%len(ring)],color)
    return rings


def coat(x,y,z):
    # Warm layered guard coat, soot down the spine, pale abdominal hair.
    side = abs(x)
    ripple = .016*sin(x*26+z*13)+.012*cos(x*35-z*18+y*16)
    tone = blend(0xAF8761,0x70513C,ramp(2.15,3.52,y+ripple))
    tone = blend(tone,0x584232,ramp(3.05,3.64,y)*ramp(.42,.03,side))
    belly = ramp(2.11,1.79,y+ripple)*ramp(1.37,.25,abs(z))
    tone = blend(tone,0xCFB893,belly)
    # The horseshoe-shaped winter patch is widest immediately under the tail.
    mantle = z-.42*(y-2.63)**2-.25*side+.06*cos(5*x) + ripple
    tone = blend(tone,0x60432F,ramp(1.19,1.31,mantle))
    tone = blend(tone,0xE1D4B7,ramp(1.3,1.48,mantle))
    neck = ramp(-.86,-1.78,z-.34*(y-3.3)+ripple)
    tone = blend(tone,blend(0xBAA07C,0xEFE1C4,ramp(-1.25,-1.94,z)),neck)
    return blend(tone,0x685242,.52*ramp(3.22,4.58,y)*ramp(-1.53,-.99,z))


def guard_hair(rows, color, amount, length, seed):
    """Short double-sided follicle locks laid along the actual coat surface."""
    rng = Random(seed)
    for _ in range(amount):
        j = rng.randrange(1,len(rows)-2)
        i = rng.randrange(len(rows[j]))
        k = (i+1)%len(rows[j])
        v,u = rng.random(),rng.random()
        p,q,r,s = rows[j][i],rows[j][k],rows[j+1][i],rows[j+1][k]
        x,y,z = tuple((a*(1-v)+b*v)*(1-u)+(c*(1-v)+d*v)*u for a,b,c,d in zip(p,q,r,s))
        tint = blend(color(x,y,z),0xFAE9CC if rng.random()<.58 else 0x372016,rng.uniform(.045,.19))
        l = length*rng.uniform(.5,1.15)
        dx = .24*l*(1 if x>0 else -1)
        back = ramp(-1.15,-1.8,z)
        dz = l*(.8-.95*back)
        dy = -l*(.3+.8*back+.55*ramp(.8,1.6,z))
        w = .13*l
        a,b = (x-w,y+.005,z+.01),(x+w,y+.005,z-.01)
        c = (x+dx,y+dy,z+dz)
        tri(a,b,c,tint)
        tri(b,a,c,tint)


def trunk():
    part("deer.body")
    rows = sweep([
        (2.68,1.77,.018,.023,.022,0,0),
        (2.70,1.74,.27,.33,.34,0,-.01),
        (2.73,1.62,.54,.56,.59,0,-.03),
        (2.71,1.46,.69,.74,.78,0,-.03),
        (2.72,1.17,.787,.878,.895,0,-.025),
        (2.73,.91,.795,.85,.89,0,-.02),
        (2.74,.63,.768,.78,.82,0,.01),
        (2.71,.31,.73,.77,.815,0,.02),
        (2.67,-.06,.745,.84,.90,0,.06),
        (2.66,-.41,.77,.90,.965,0,.055),
        (2.665,-.76,.786,.967,.991,0,.06),
        (2.695,-1.05,.755,.94,.992,.04,.045),
        (2.79,-1.265,.677,.92,.936,.34,.09),
        (2.97,-1.402,.607,.843,.815,.71,.09),
        (3.22,-1.478,.535,.72,.705,1.01,.09),
        (3.53,-1.56,.469,.57,.652,1.15,.055),
        (3.86,-1.662,.405,.475,.562,1.27,.06),
        (4.19,-1.736,.364,.431,.477,1.39,.08),
        (4.45,-1.738,.323,.353,.36,1.53,.08),
        (4.61,-1.723,.22,.205,.209,1.57,.06),
        (4.73,-1.71,.015,.016,.017,1.57,0),
    ],coat,n=32,haunches=True)
    guard_hair(rows,coat,680,.107,123)
    # Long, untrimmed winter bib tapers from white throat into sternum.
    rng = Random(257)
    for i in range(115):
        a=rng.uniform(-1.18,1.18)
        v=rng.uniform(0,1)
        y=2.92+1.19*v
        x=(.56-.215*v)*sin(a)
        z=-1.45-.31*v-(.67-.185*v)*cos(a)
        l=rng.uniform(.16,.33)*(1-v*.28)
        w=rng.uniform(.025,.06)
        tint=blend(0xBBA37D,0xF6EBCF,rng.uniform(.22,.94))
        tri((x-w,y,z+.012),(x+.03*sin(a),y-l,z-.05),(x+w,y,z-.012),tint)
        tri((x+w,y,z-.012),(x+.03*sin(a),y-l,z-.05),(x-w,y,z+.012),tint)
    # Harness follows the shoulders, the breeching lies across the croup.
    for side in [-1,1]:
        def mirror(pts):
            return [(side*x,y,z) for x,y,z in pts]
        def strap(pts,width):
            path=sample(mirror(pts),3)
            tube(path,width,HIDE,8)
            tube([(x+side*.016,y+width*.68,z+.015) for x,y,z in path],width*.21,TRIM,5)
        strap([(0,3.58,-.4),(.34,3.48,-.4),(.635,3.22,-.4),(.781,2.93,-.4),(.802,2.7,-.4),(.77,2.35,-.4),(.66,2.1,-.4),(.46,1.85,-.4),(0,1.675,-.4)],.064)
        strap([(.805,2.7,-.4),(.789,2.67,.16),(.79,2.674,.61),(.84,2.70,1.07),(.785,2.66,1.36),(.64,2.59,1.62),(.45,2.55,1.793),(.22,2.54,1.831),(0,2.545,1.82)],.052)
        strap([(0,3.642,1.05),(.33,3.58,1.06),(.631,3.324,1.07),(.766,3.06,1.07),(.822,2.705,1.07)],.047)
        strap([(.8,2.7,-.4),(.79,2.79,-.93),(.69,2.88,-1.28),(.557,2.967,-1.75),(.33,3.025,-2.021),(0,3.027,-2.094)],.085)
        # Brass fittings sit at the exact animated rein attachment.
        for y,z,x in [(2.7,-.4,.827),(2.7,1.07,.865)]:
            tube([(side*x,y+.101*cos(TAU*j/13),z+.118*sin(TAU*j/13)) for j in range(14)],.023,BRASS,6,-1)
            ell((side*(x+.024),y,z),(.035,.059,.061),BRASS,8,5,mat=-1)
        for x,y,z in [(.615,2.59,1.666),(.3,2.54,1.832),(.58,2.9,-1.72)]:
            tube([(side*x,y,z),(side*x,y-.096,z)],.016,BRASS,5,-1)
            ell((side*x,y-.157,z),(.071,.09,.072),0xD4A254,10,6,mat=-1)
            tube([(side*x-.044,y-.183,z+.053),(side*x,y-.197,z+.067),(side*x+.044,y-.183,z+.053)],.009,SOOT,4)
    part("deer.tail")
    loft([(0,-.5,.09,.012,.02),(0,-.45,.113,.09,.093),(0,-.30,.14,.169,.126),(0,-.135,.125,.173,.132),(0,.035,.04,.127,.134),(0,.125,-.029,.045,.038)],lambda x,y,z:blend(0x806047,0xF5EACE,ramp(.05,-.32,y)),14)


def face_paint(x,y,z):
    shade = blend(0xAE8B69,0x6D503A,ramp(-.3,.34,y))
    shade = blend(shade,0xD5B78D,.82*ramp(.17,.36,abs(x))*ramp(.2,-.17,y))
    shade = blend(shade,0x553729,.85*ramp(.19,.02,abs(x))*ramp(-1.18,-.37,z))
    shade = blend(shade,0xE5D6B9,ramp(-.26,-.40,y)*.94)
    return blend(shade,0x4B392F,.9*ramp(-.85,-1.14,z))


def antler(side):
    """Paired velvet beams with a shovel over the muzzle, bez and rear tines."""
    def mirrored(points):
        return [(side*x,y*(1.015 if side>0 else .991),z+side*.013) for x,y,z in points]
    def ivory(x,y,z):
        age = .42*abs(x)+.28*y
        return blend(0x725036,0xDFCAA2,ramp(.52,1.81,age + .062*sin(z*26)+.028*cos(20*y)))
    def beam(points,radii,n=8):
        line=sample([(*p,r) for p,r in zip(mirrored(points),radii)],3)
        tube([p[:3] for p in line],[max(p[3],.004) for p in line],ivory,n)
    beam([(.215,.405,.08),(.304,.64,.13),(.423,.81,.31),(.645,1.066,.63),
          (.94,1.333,.925),(1.242,1.562,1.054),(1.51,1.865,.98),
          (1.655,2.145,.728),(1.726,2.388,.37),(1.695,2.571,-.046),(1.6,2.713,-.285)],
         [.115,.104,.092,.087,.083,.079,.076,.064,.054,.033,.006],10)
    beam([(.38,.78,.268),(.485,.84,-.025),(.56,.79,-.441),(.52,.717,-.86),(.425,.796,-1.19),(.38,.899,-1.39)],
         [.08,.062,.055,.049,.045,.004],8)
    beam([(.514,.733,-.825),(.598,.84,-.951),(.627,1.02,-1.032)], [.05,.032,.005])
    beam([(.63,1.051,.62),(.81,1.21,.532),(.914,1.46,.251),(.938,1.74,.014),(.905,1.82,-.146)],
         [.076,.057,.043,.028,.005])
    beam([(.849,1.31,.436),(1.064,1.44,.403),(1.202,1.702,.205)],[.043,.027,.005])
    beam([(1.24,1.56,1.044),(1.245,1.82,1.297),(1.16,2.12,1.36),(1.005,2.328,1.36)], [.067,.052,.038,.005])
    beam([(1.5,1.84,1.012),(1.777,1.965,1.24),(1.971,2.25,1.287),(2.024,2.41,1.21)],
         [.068,.049,.026,.005])
    beam([(1.642,2.132,.736),(1.46,2.364,.91),(1.369,2.65,.904),(1.271,2.88,.732)],
         [.069,.051,.025,.005])
    beam([(1.69,2.32,.51),(1.873,2.555,.64),(1.94,2.815,.524),(1.926,2.967,.395)],
         [.056,.045,.023,.004])
    beam([(1.71,2.39,.34),(1.61,2.627,.378),(1.556,2.845,.249),(1.563,3.048,.101)],
         [.058,.043,.026,.005])
    beam([(1.708,2.50,.117),(1.81,2.691,.057),(1.823,2.875,-.145)],[.045,.032,.005])
    # Flattened bone, continuous with the crown, and corrugated burr.
    loft([(side*x,y,z,w,d) for x,y,z,w,d in [
        (1.611,2.06,.832,.049,.062),(1.644,2.19,.689,.081,.126),
        (1.687,2.31,.57,.122,.168),(1.711,2.4,.45,.14,.168),
        (1.718,2.475,.36,.12,.163),(1.707,2.56,.27,.067,.083)]],ivory,10)
    for h in [.482,.527]:
        ell((side*.256,h,.094),(.137,.042,.129),0x91734F,10,4,rot=(.118,0,-side*.32))


def portrait():
    part("deer.head")
    sweep([
        (.008,.545,.02,.025,.028,0,0),(.04,.48,.222,.309,.32,0,.07),
        (.034,.31,.349,.441,.504,0,.08),(.038,.124,.413,.51,.579,0,.063),
        (.034,-.071,.451,.51,.545,0,.016),(.019,-.285,.435,.447,.52,0,.013),
        (-.015,-.45,.382,.391,.477,0,.04),(-.095,-.616,.31,.32,.35,0,.077),
        (-.144,-.792,.276,.253,.295,0,.12),(-.192,-.963,.285,.221,.246,0,.05),
        (-.216,-1.13,.278,.197,.194,0,.017),(-.208,-1.227,.207,.144,.135,0,0),
        (-.214,-1.26,.02,.019,.021,0,0)
    ],face_paint,n=24)
    ell((0,-.196,-1.174),(.284,.164,.149),0x352C29,18,10,mat=-7)
    ell((0,-.387,-.935),(.225,.107,.299),0xD6C8A8,14,6,rot=(-.087,0,0))
    for side in [-1,1]:
        def path(points):
            return [(side*x,y,z) for x,y,z in points]
        ell((side*.169,-.17,-1.28),(.067,.03,.025),0x1D1614,10,5,rot=(.06,-side*.5,side*.38))
        tube(path([(.017,-.354,-1.243),(.178,-.348,-1.185),(.245,-.34,-1.092),(.284,-.326,-.93),(.276,-.313,-.795)]),[.008,.012,.015,.015,.004],SOOT,6)
        # Dark canthus, glossy tapered sclera, amber iris, oblong pupil.
        rot=(.07,side*.36,0)
        ell((side*.409,.067,-.315),(.044,.103,.163),0x432D1F,14,8,rot=rot)
        ell((side*.43,.065,-.333),(.055,.075,.114),0x201918,12,7,rot=rot,mat=-7)
        ell((side*.478,.058,-.348),(.014,.064,.074),0x6C3D23,11,6,rot=rot,mat=-7)
        ell((side*.49,.056,-.352),(.012,.031,.068),0x141012,11,6,rot=rot,mat=-7)
        ell((side*.501,.087,-.378),(.01,.017,.019),0xFFF2D6,7,4,mat=.64)
        tube(path([(.403,.10,-.484),(.442,.152,-.392),(.455,.173,-.29),(.438,.129,-.169)]),[.017,.037,.032,.008],0x5F422B,7)
        tube(path([(.399,.029,-.486),(.436,-.032,-.391),(.453,-.052,-.288),(.444,-.008,-.209)]),[.01,.021,.021,.007],0xDDC9AA,7)
        for i in range(4):
            tube(path([(.451,.125,-.372+i*.034),(.505,.156,-.389+i*.034),(.531,.172,-.407+i*.034)]),[.009,.006,.001],SOOT,4)
        # Headstall, noseband, cheek buckles and brow seam.
        tube(sample(path([(.274,.41,.25),(.414,.23,.13),(.46,-.042,-.053),(.438,-.161,-.268),(.348,-.248,-.559),(.301,-.234,-.815)])),.034,HIDE,7)
        tube(sample(path([(.278,.337,-.322),(.393,.243,-.182),(.438,.091,-.025),(.46,-.042,-.053)])),.031,TRIM,7)
        tube(path([(.301,-.234,-.815),(.261,-.055,-.819),(.16,.054,-.819),(0,.084,-.819)]),.034,HIDE,7)
        tube(path([(.301,-.234,-.815),(.247,-.373,-.819),(.14,-.443,-.819),(0,-.459,-.819)]),.032,HIDE,7)
        tube(path([(.453,-.155+.069*cos(TAU*k/11),-.27+.07*sin(TAU*k/11)) for k in range(12)]),.016,BRASS,5,-1)
        antler(side)
        part("deer.earL" if side<0 else "deer.earR")
        stations=[(.0,0,.0,.078,.064),(.13,.028,.063,.135,.083),(.28,.081,.11,.169,.098),(.438,.16,.151,.16,.09),(.596,.249,.177,.12,.058),(.704,.31,.184,.052,.028),(.749,.34,.188,.006,.006)]
        loft([(side*x,y,z,ry,rz) for x,y,z,ry,rz in (stations if side>0 else stations[::-1])],lambda x,y,z:blend(0x684931,0xD2BB96,ramp(.67,.4,abs(x))),12,'x')
        ell((side*.377,.13,.065),(.283,.097,.034),0x845B48,12,6,rot=(0,-side*.224,side*.412))
        part("deer.head")


def leg(index):
    """Local hip, carpal/hock and pastern meshes overlap the pivot for full gait."""
    rear=index%2==1
    side=1 if index>1 else -1
    def paint(x,y,z):
        saddle = ramp(-.17,-.91,y+.05*sin(z*12))
        return blend(0xAD855D if rear else 0x987252,0x624832,saddle)
    def lower(x,y,z):
        t=ramp(-.105,-.596,y+.072*cos(19*x))
        return blend(blend(0x654933,0x3F312A,t),0xBAA784,ramp(-.683,-.854,y))
    part("deer.hip"+str(index))
    # The haunch swells to the outside of the pelvis while the shoulder blade
    # is longer and flatter; the two leg contours take opposite paths below it.
    if rear:
        stations=[
            (0,-1.065,0,.046,.048),(0,-.998,.038,.126,.131),
            (-.015,-.858,.023,.136,.15),(-.016,-.70,-.08,.172,.17),
            (-.009,-.531,-.182,.202,.216),(.012,-.341,-.209,.244,.284),
            (.017,-.095,-.091,.281,.362),(.026,.152,.044,.315,.45),
            (.017,.423,.077,.33,.48),(.01,.653,.072,.294,.414),
            (-.023,.859,.049,.219,.281),(-.054,.991,.024,.089,.134),
            (-.07,1.055,.01,.01,.022)]
    else:
        stations=[
            (0,-1.064,-.014,.053,.057),(0,-1.019,-.039,.119,.125),
            (.002,-.959,-.023,.146,.153),(.005,-.82,.026,.117,.143),
            (.009,-.621,.084,.134,.159),(.009,-.423,.133,.152,.188),
            (.002,-.29,.159,.168,.212),(.016,-.132,.121,.188,.23),
            (.011,.062,.035,.216,.301),(.004,.294,-.031,.246,.346),
            (-.014,.523,-.042,.233,.321),(-.022,.691,-.055,.181,.236),
            (-.055,.879,-.041,.078,.101),(-.059,.913,-.028,.01,.018)]
    loft([(x*side,y,z,rx,rz) for x,y,z,rx,rz in stations],paint,14)
    part("deer.knee"+str(index))
    bend=.16 if rear else -.055
    loft([(0,-.964,-.052,.024,.03),(0,-.916,-.05,.107,.093),
        (0,-.83,-.048,.118,.126),(0,-.762,-.037,.093,.09),
        (0,-.62,.27*bend-.029,.078,.087),(0,-.43,.62*bend-.022,.088,.099),
        (0,-.263,.84*bend,.092,.102),(0,-.161,bend,.127,.145),
        (0,-.096,bend*.88,.137,.156),(0,.001,.022,.134,.139),
        (0,.092,0,.097,.101),(0,.135,0,.035,.035)],lower,12)
    # Flexor tendon tucked behind the cannon bone.
    tube([(side*.033,-.116,bend+.119),(side*.038,-.29,bend*.75+.085),
          (side*.043,-.605,bend*.26+.049),(side*.025,-.792,.04)],
         [.036,.029,.021,.026],0x4C3C30,7)
    part("deer.fetlock"+str(index))
    loft([(0,-.244,-.055,.111,.107),(0,-.16,-.03,.138,.153),
          (0,-.104,-.012,.11,.115),(0,-.038,.004,.106,.122),
          (0,.044,.008,.12,.125),(0,.119,.011,.066,.074)],0xC7B290,12)
    for direction in [-1,1]:
        def toe_color(x,y,z):
            return blend(0x2D2524,0x675343,ramp(-.365,-.18,y))
        loft([(direction*x,y,z,rx,rz) for x,y,z,rx,rz in [
            (.102,-.399,-.127,.086,.203),(.104,-.383,-.134,.093,.22),
            (.099,-.328,-.131,.094,.224),(.087,-.261,-.099,.086,.199),
            (.076,-.191,-.064,.076,.155),(.069,-.159,-.035,.065,.119)]],
            toe_color,11)
        loft([(direction*.09,-.273,.172,.008,.02),(direction*.088,-.197,.149,.044,.054),
            (direction*.079,-.128,.114,.052,.065),(direction*.066,-.097,.096,.031,.041)],SOOT,8)


def build():
    trunk()
    portrait()
    for index in range(4):
        leg(index)
