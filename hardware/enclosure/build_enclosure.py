"""DeskQuad enclosure and legs. Run with FreeCAD's bin/python.exe. All coordinates in mm.

X right, Y aft, Z up. Front skin Y=0, belly Z=0. PCB top layer faces -Y.
"""
import FreeCAD as App
import Part
from itertools import product
import zipfile
from pathlib import Path

V = App.Vector
ROOT = Path(__file__).resolve().parent
OUT = ROOT / "export"
W, D, H = 114., 190., 71.
C = W / 2
SKIN, WALL, FLOOR, LID = 3., 2.6, 2.6, 3.
REAR = D - SKIN
# Running clearance per face (mm). Tune to the printed coupons at 100% scale.
PLAY = .45
END_X = 8.
LATCH_Y = (39., 148.)
LATCH_W = 10.
LATCH_Z = 53.
END_FOOT = 5.5
PCB_X, PCB_Z, PCB_Y, PCB_T = 5., 5., 70., 1.6
PCB_BACK = PCB_Y + PCB_T
PCB_GAP = PLAY
PCB_TOP = PCB_Z + 58.


def board(x, y):
    return x + PCB_X, y - 14 + PCB_Z


def drills(kind, min_size):
    """Use the production drill file, including the asymmetric upper right hole."""
    with zipfile.ZipFile(ROOT.parent / "production/DeskQuad-Carrier_Gerber.zip") as archive:
        rows = archive.read(f"Drill_{kind}_Through.DRL").decode().splitlines()
    if "METRIC,LZ,0000.00000" not in rows:
        raise ValueError("Check Excellon units")
    sizes, result, tool = {}, [], None
    for row in rows:
        if row.startswith("T"):
            fields = row.split("C")
            if len(fields) == 2:
                sizes[fields[0]] = float(fields[1])
            else:
                tool = row
        elif row.startswith("X") and sizes[tool] >= min_size:
            result.append(board(*map(float, row[1:].split("Y"))))
    return result


MOUNTS = drills("NPTH", 3.)
PINS = drills("PTH", .8)
if len(MOUNTS) != 4 or len(PINS) != 93:
    raise ValueError("Carrier revision changed. Check module envelopes and board mounts.")

# Distances from carrier face to the solder side of each daughterboard.
ESP_STACK, MIC_STACK, AMP_STACK = 11., 15., 11.
# Independent, portrait camera. The right-angle 2x9 header exits downwards.
CAM_X, CAM_Z = 38.12, 55.
CAM_W, CAM_H, CAM_T = 24., 32., 1.6
CAM_TOP = CAM_Z + 3.17  # Hole row aligned with the optical axis by request.
CAM_BOTTOM = CAM_TOP - CAM_H
CAM_FACE = 12.
CAM_BACK = CAM_FACE + CAM_T
CAM_HOLES = [(CAM_X-CAM_W/2+3.18, CAM_TOP-3.17),
             (CAM_X+CAM_W/2-3.17, CAM_TOP-3.17)]
# Hole diameter isn't dimensioned. Keep the fit check and the peg independent.
CAM_HOLE_D, PEG_D = 3., 2.2
CLIP_GAP, CLIP_T, CLIP_LIP = .45, 1.2, .70
CLIP_SEAT = CAM_BACK + .4
CLIP_Z = (CAM_BOTTOM+10., CAM_Z-.4)
CLIP_WIDTH = 5.
MIC_X, MIC_Z = board(19.4564, 59.9948)
USB_Y, USB_Z = PCB_Y - ESP_STACK - 3.5, board(89.713, 54)[1]
OLED_X, OLED_Z = 76., CAM_Z
OLED_W, OLED_H = 26.92, 27.35
OLED_SEAT = SKIN + 3.
OLED_HOLES = list(product((OLED_X - 11.67, OLED_X + 11.67),
                          (OLED_Z - 11.905, OLED_Z + 11.905)))

# SG90 fitted from outside. Case centre and shaft axis are distinct.
AXLES = (26., 168.)
SHAFT_Z, SHAFT_OFFSET, EAR_PITCH = 23.5, 5.35, 27.5
CASE_Z = SHAFT_Z + SHAFT_OFFSET
WINDOW_Y, WINDOW_Z = 13.5, 23.9
EAR_DEPTH = 10.
EAR_LEVELS = (CASE_Z-EAR_PITCH/2, CASE_Z+EAR_PITCH/2)
KEEPER_DEPTH = 6.
KEEPER_W = 10.
CAP_GAP = .55
HORN_W, HORN_LEN = 5.8, 18.5
LEG_LEN, TOE, HUB_R = 49.5, 10., 14.5
LEG_IN, LEG_OUT, HORN_FACE = 11.25, 20.5, 16.3
HORN_SEAT = HORN_FACE + .35
BAT_W, BAT_L, BAT_H = 40.5, 77.5, 21.5
BAT_END = REAR - 1.5
BAT_START = BAT_END - BAT_L
BAT_HALF = BAT_W / 2
DOOR_TAB_X = 27.5
DOOR_T = 2.8
DOOR_Z = 23.
PWR_W, PWR_H, PWR_Z = 59.5, 25.8, 48.
PWR_BACK = REAR - 8.
PWR_T = 1.6
PWR_HOLES = list(product((C - 27.305, C + 27.305),
                         (PWR_Z - 10.795, PWR_Z + 10.795)))


def box(x0, x1, y0, y1, z0, z1):
    return Part.makeBox(x1-x0, y1-y0, z1-z0, V(x0, y0, z0))


def cx(r, a, b, y, z):
    return Part.makeCylinder(r, b-a, V(a, y, z), V(1, 0, 0))


def cy(r, a, b, x, z):
    return Part.makeCylinder(r, b-a, V(x, a, z), V(0, 1, 0))


def cz(r, a, b, x, y):
    return Part.makeCylinder(r, b-a, V(x, y, a), V(0, 0, 1))


def polygon(pts):
    return Part.makePolygon(pts + pts[:1])


def xz(pts, a, b):
    return Part.Face(polygon([V(x, a, z) for x, z in pts])).extrude(V(0, b-a, 0))


def yz(pts, a, b):
    return Part.Face(polygon([V(a, y, z) for y, z in pts])).extrude(V(b-a, 0, 0))


def xy(pts, a, b):
    return Part.Face(polygon([V(x, y, a) for x, y in pts])).extrude(V(0, 0, b-a))


def bevel(u, v, w, h, c):
    l, r, b, t = u-w/2, u+w/2, v-h/2, v+h/2
    return [(l+c,b), (r-c,b), (r,b+c), (r,t-c),
            (r-c,t), (l+c,t), (l,t-c), (l,b+c)]


def both(shape):
    return [shape, shape.mirror(V(C, 0, 0), V(1, 0, 0))]


def finished(base, add, cut):
    s = base.fuse(add) if add else base
    return s.cut(cut).removeSplitter()


def soften_roots(shape, points, radius):
    """Round the through edges on the tensile side of flat printed clips."""
    roots = [edge for edge in shape.Edges
             if any((edge.CenterOfMass-V(*p)).Length < .001 for p in points)]
    if len(roots) != len(points):
        raise ValueError("Check snap root locations")
    return shape.makeFillet(radius, roots).removeSplitter()


def end_rail(clearance=False):
    """Left front T rail. Its channel opens through the top of the chassis."""
    x = END_X
    c = PLAY if clearance else 0.
    z = END_FOOT if clearance else END_FOOT+PLAY
    top = H+1 if clearance else H-2
    # Slight flare at the slot entrance eases starting both tracks together.
    ribs = []
    for half,lo,hi in ((1.8,SKIN-.15,6.4),(3.8,6.2,9.)):
        b = half+c
        rib = box(x-b,x+b,lo-c,hi+c,z,top)
        if clearance:
            for sign in (-1,1):
                rib = rib.fuse(xz([(x+sign*(b-.1),H-1.3),(x+sign*(b+1.25),H+.05),
                                   (x+sign*(b-.1),H+.05)],lo-c,hi+c))
        ribs.append(rib)
    # 45 degree flanks leave just 0.6 mm of unsupported lip on the T.
    for sign in (-1,1):
        edge = x+sign*(1.8+c)
        ribs.append(xy([(edge,4.8-c),(edge+sign*1.4,6.2-c),
                        (edge,6.2-c)],z,top))
    return finished(ribs[0],ribs[1:],[])


def swap_ends(s):
    return s.mirror(V(0,D/2,0),V(0,1,0))


def panel(front):
    plate = xz([(0,4), (4,0), (W-4,0), (W,4), (W,H), (0,H)], 0, SKIN)
    plate = finished(plate, both(end_rail()), [])
    return (plate if front else swap_ends(plate)), []


def camera_snaps():
    """Independent cantilevers flex in +/-X as the module is pressed towards -Y."""
    arms = []
    for sign, z in product((-1, 1), CLIP_Z):
        edge = CAM_X + sign*CAM_W/2
        i, o, y = CLIP_GAP, CLIP_GAP+CLIP_T, CLIP_SEAT
        # Root gusset on the outside, flat retaining face and sloped insertion ramp.
        profile = [(i, SKIN-.1), (o+.95, SKIN-.1), (o, SKIN+1.4),
                   (o, y+3.1), (i, y+3.1), (i, y+2.25),
                   (-CLIP_LIP, y+.75), (-CLIP_LIP, y), (i, y)]
        arms.append(xy([(edge+sign*x, d) for x,d in profile],
                       z-CLIP_WIDTH/2, z+CLIP_WIDTH/2))
    return arms


def front_panel():
    plate, cut = panel(True)
    # Broad bevel at the entrance, no long tube in the field of view.
    cut.append(Part.makeCone(10.5, 6.5, SKIN, V(CAM_X, 0, CAM_Z), V(0,1,0)))
    cut.append(cy(13.5, -1, .65, CAM_X, CAM_Z).cut(cy(12.1, -2, 1, CAM_X, CAM_Z)))
    cut.append(xz(bevel(OLED_X, OLED_Z, 24., 13.6, .8), -1, SKIN+1))
    cut.append(xz(bevel(OLED_X, OLED_Z, 28., 17.6, 2.), -1, .9))
    # The pegs register the two holes. The snaps, not the pegs, retain the board.
    add = camera_snaps()
    for x,z in CAM_HOLES:
        add.append(cy(2.05, SKIN-.1, CAM_FACE, x,z))
        add.append(cy(PEG_D/2, CAM_FACE-.1, CAM_BACK+.2, x,z))
        add.append(Part.makeCone(PEG_D/2, .55, .85, V(x,CAM_BACK+.2,z), V(0,1,0)))
    for s in (-1, 1):
        x = CAM_X+s*(CAM_W/2-.75)
        add.append(box(x-.7,x+.7,SKIN-.1,CAM_FACE,CLIP_Z[0]-3,CLIP_Z[0]+3))
    # OLED slides down two C guides. Support only the bare lower edge.
    # The lid completes the two upper seats above the glass.
    oz = OLED_Z-OLED_H/2
    for s in (-1,1):
        edge = OLED_X+s*(OLED_W/2+PLAY)
        def guide(a,b,y0,y1,z0,z1):
            u,v = sorted((edge+s*a,edge+s*b))
            add.append(box(u,v,y0,y1,z0,z1))
        guide(0,2.2,SKIN-.1,OLED_SEAT+4.6,oz-2.4,67.5)
        guide(-2.6,.2,OLED_SEAT+2+PLAY,OLED_SEAT+4.6,oz-.2,67.5)
        guide(-5.5,.2,SKIN-.1,OLED_SEAT,oz-1.,oz+3.3)
        guide(-5.5,.2,SKIN-.1,OLED_SEAT+4.6,oz-2.4,oz)
    # Short lower air intake. Microphone ports are on the left side wall.
    for i in range(-5, 6):
        cut.append(xz(bevel(C+i*4.5, 16, 2.3, 11-1.2*abs(i), .85), -1, SKIN+1))
    return finished(plate, add, cut)


def camera_sample(panel, body):
    """Fuse a front panel strip and the floor below it to gauge the wire bend."""
    crop = box(CAM_X-17,CAM_X+17,-1,26,-1,H+1)
    return panel.common(crop).fuse(body.common(crop)).removeSplitter()


def chassis():
    section = [(0,H), (0,4), (4,0), (W-4,0), (W,4), (W,H), (W-WALL,H),
               (W-WALL,5), (W-5,FLOOR), (5,FLOOR), (WALL,5), (WALL,H)]
    base = xz(section, SKIN, REAR)
    add, cut = [], []
    for part in both(box(WALL-.1,14.,SKIN,12.,FLOOR-.1,H)):
        add.extend([part,swap_ends(part)])
    for slot in both(end_rail(True)):
        cut.extend([slot,swap_ends(slot)])
    # Give the rear spring noses room behind their sockets, clear of the T slots.
    for z in EAR_LEVELS:
        cut += both(box(EAR_DEPTH+.05,15.,D-13.,D-10.55,z-2.3,z+2.3))

    # Drop the populated carrier's bare headers straight down. Front stops
    # touch only the two bottom margins. The rear guides miss all solder tails.
    for a,b,stop0,stop1,rail0,rail1 in (
            (WALL-.1,PCB_X-PLAY,7.,13.,WALL-.1,5.8),
            (PCB_X+96+PLAY,W-WALL+.1,95.,100.,96.,W-WALL+.1)):
        add.extend([box(a,b,PCB_Y-3,PCB_BACK+4,FLOOR-.1,62),
                    box(rail0,rail1,PCB_BACK+PCB_GAP,PCB_BACK+4,FLOOR-.1,59),
                    box(stop0,stop1,PCB_Y-3,PCB_BACK+4,FLOOR-.1,PCB_Z),
                    box(stop0,stop1,PCB_Y-3,PCB_Y-PCB_GAP,FLOOR-.1,PCB_Z+4),
                    box(stop0,stop1,PCB_BACK+PCB_GAP,PCB_BACK+4,FLOOR-.1,PCB_Z+4)])

    for sy in AXLES:
        # Twin sockets for the flat U keepers, ribbed down to the bed.
        for sign in (-1,1):
            a,b = sorted((sy+sign*6.9, sy+sign*11.95))
            add += both(box(WALL-.1,EAR_DEPTH,a,b,FLOOR-.1,46))
            lo,hi = sorted((sy+sign*6.55, sy+sign*10.25))
            for z in EAR_LEVELS:
                cut += both(box(-1,EAR_DEPTH+1,lo,hi,z-2.05,z+2.05))
        cut += both(box(-1, 6, sy-WINDOW_Y/2, sy+WINDOW_Y/2,
                        CASE_Z-WINDOW_Z/2, CASE_Z+WINDOW_Z/2))
        cut += both(box(-1,6,sy-5,sy+5,CASE_Z-14.4,CASE_Z-10))
        # Cantilever guard plugs in above the SG90. Keep the centre web intact.
        add += both(yz([(sy-7.5,46),(sy+7.5,46),(sy+7.5,62),(sy-7.5,62)],
                       WALL-.1,KEEPER_DEPTH))
        for a,b in ((48.,51.8),(55.6,59.4)):
            cut += both(box(-1,KEEPER_DEPTH+1,sy-KEEPER_W/2-PLAY,
                            sy+KEEPER_W/2+PLAY,a,b))
    for y in LATCH_Y:
        cut += both(box(-1,WALL+1,y-LATCH_W/2-PLAY,y+LATCH_W/2+PLAY,
                        LATCH_Z-4.8,LATCH_Z+PLAY))
    cut.append(yz(bevel(USB_Y, USB_Z, 18, 30, 2), W-WALL-1, W+1))
    for i in range(-2, 3):
        cut.append(yz(bevel(PCB_Y-MIC_STACK+i*3.6, MIC_Z, 1.9, 12-abs(i)*2, .7), -1, WALL+1))
    for i in range(5):
        y = 86+i*9
        cut += both(yz([(y,50), (y+4,50), (y+14,62), (y+10,62)], -1, WALL+1))

    # Longitudinal battery sled. Upper lips keep the pack captive even inverted.
    rail = C-BAT_HALF-.6
    add += both(box(rail-2.2, rail, BAT_START-2.4, REAR, FLOOR-.1, 10))
    for y in (BAT_START+5, BAT_END-23):
        add += both(box(rail-2.2, rail, y, y+14, 8, FLOOR+BAT_H+3))
        add += both(box(rail-.1, rail+3.4, y, y+14, FLOOR+BAT_H+.9, FLOOR+BAT_H+3))
    add += both(box(rail-1, rail+9, BAT_START-2.4, BAT_START-.5, FLOOR-.1, 12))
    # Two pairs of through slots for tying the wiring to the floor.
    for y in (76, 96):
        for x in (C-9, C+9):
            cut.append(box(x-1.3, x+1.3, y-3., y+3., -1, FLOOR+1))
    return finished(base, add, cut)


def power_snaps():
    """Catch the unpopulated corners. The DC jack and headers stay accessible."""
    hooks = []
    y = PWR_BACK-PWR_T-.4
    for sign in (-1,1):
        edge = C+sign*29.845
        # The two PCB widths differ by only 0.19 mm. Grip the short edges.
        pts = [(PLAY,REAR+.15),(2.6,REAR+.15),(1.75,REAR-1.5),
               (1.75,y-3),(PLAY,y-3),(PLAY,y-2.5),(-.8,y-.65),(-.8,y),(PLAY,y)]
        for z in (PWR_Z-10.2,PWR_Z+10.2):
            hooks.append(xy([(edge+sign*u,v) for u,v in pts],z-1.9,z+1.9))
    return hooks


def rear_panel():
    plate, cut = panel(False)
    add = power_snaps()
    cut.append(box(C-BAT_HALF-1, C+BAT_HALF+1, REAR-1, D+1, FLOOR-.6, FLOOR+BAT_H+2))
    # Lower locating tongues and upper catches of the pinch-release hatch.
    x = DOOR_TAB_X
    cut += both(box(x-3.4,x+3.4,REAR-1,D+1,2.85,6.35))
    cut += both(box(x-2.,x+3.95,REAR-1,D+1,DOOR_Z-3.55,DOOR_Z+3.55))
    for x, z in PWR_HOLES:
        add.append(cy(2.2,PWR_BACK,REAR+.1,x,z))
        add.append(cy(1.05,PWR_BACK-1.7,PWR_BACK+.1,x,z))
        add.append(Part.makeCone(1.05,.5,.9,V(x,PWR_BACK-1.7,z),V(0,-1,0)))
    for i in range(3):
        cut += both(xz(bevel(15+i*4, 43, 2.2, 18+i*4, .9), REAR-1, D+1))
    cut.append(xz(bevel(C, 65, 15, 7, 1.5), REAR-1, D+1))
    return finished(plate, add, cut)


def door_hooks():
    x = DOOR_TAB_X
    p = [(x-1.5,D+.2),(x-1.5,REAR-PLAY),(x-3.,REAR-PLAY),
         (x-3.,REAR-1.05),(x-.35,REAR-3.8),(x+1.5,REAR-3.8),(x+1.5,D+.2)]
    return both(xy(p,DOOR_Z-3,DOOR_Z+3))


def battery_door():
    # Long in-plane spring arms. The two exposed pads pinch toward one another.
    x, back = DOOR_TAB_X, D+DOOR_T
    plate = xz(bevel(C, 15, 48, 30, 3), D, back)
    add = [box(x-3.4,W-x+3.4,D,back,1.,6.1)] + door_hooks()
    add += both(xz([(x-1.95,2),(x+1.95,2),(x+.8,7.5),(x+.8,18.5),
                    (x+1.6,20),(x+1.6,28),(x-1.6,28),(x-1.6,20),
                    (x-.8,18.5),(x-.8,7.5)],D,back))
    add += both(box(x-3.7,x+1.7,D,back,19.5,27.8))
    # Guide tongues rooted in the lower crossbar.
    add += both(box(x-2.85,x+2.85,REAR-1.5,D+.2,3.35,5.85))
    add += both(box(C-18,C-12,BAT_END+.6,D+.1,6,20))
    cut = [xz(bevel(C,z,28,2,.8),D-1,back+1) for z in (11,15,19)]
    return finished(plate,add,cut)


def lid():
    def outline(z, d):
        return polygon([V(x,y,z) for x,y in ((d,d),(W-d,d),(W-d,D-d),(d,D-d))])

    top = H+LID
    plate = Part.makeLoft([outline(H,0), outline(top-2,0), outline(top,2)], True, True)
    cut, add = [], lid_hooks()
    # Top stops complete the three drop-in guides when the lid clicks shut.
    for x in (8.9,97.6):
        add.append(box(x-1.65,x+1.65,PCB_Y-2.8,PCB_BACK+2.8,PCB_TOP+PLAY,H+.1))
        add.append(box(x-1.65,x+1.65,PCB_Y-2.8,PCB_Y-PCB_GAP,60.,H+.1))
        add.append(box(x-1.65,x+1.65,PCB_BACK+PCB_GAP,PCB_BACK+2.8,60.,H+.1))
    for x in (OLED_X-9.6,OLED_X+9.6):
        add.append(box(x-1.6,x+1.6,SKIN+PLAY,OLED_SEAT+3.6,OLED_Z+OLED_H/2+PLAY,H+.1))
        add.append(box(x-1.6,x+1.6,SKIN+PLAY,OLED_SEAT-.35,65.,H+.1))
    for y in (16., 133., 159.):
        add += both(box(WALL+PLAY,WALL+PLAY+2.1,y-2.,y+2.,H-3.,H+.1))
    for y in (38, 144):
        for i in range(6):
            p = y+i*4.5
            cut += both(xy([(C-34,p+5), (C-7,p-3), (C-7,p-.6), (C-34,p+7.4)], H-1, top+1))
    ring = cz(10, top-.65, top+1, C, D/2).cut(cz(7.4, top-1, top+2, C, D/2))
    cut += [ring, xy([(C+2,92), (C+4,94), (C+13,85), (C+11,83)], top-.65, top+1)]
    return finished(plate, add, cut)


def lid_hooks():
    edge = WALL+PLAY
    z = LATCH_Z
    # Flat shoulder, tactile push face in the window, a long lead-in below.
    p = [(edge,H+.1),(edge+2.8,H+.1),(edge+1.6,H-2.4),(edge+1.6,z-4.2),
         (edge,z-4.2),(WALL-1.25,z-1.8),(WALL-1.25,z),(edge,z)]
    return [s for y in LATCH_Y for s in both(xz(p,y-LATCH_W/2,y+LATCH_W/2))]


def leg():
    """Local +X points outwards, origin on the outer wall at the shaft axis."""
    hub = cx(HUB_R,LEG_IN,LEG_OUT,0,0).fuse(cx(5.8,10.6,LEG_IN+.1,0,0))
    f = -LEG_LEN
    edge = [(11,0), (9,-18), (6.5,-34), (TOE,f+8), (TOE,f+2), (TOE-2,f)]
    limb = yz(edge+[(-u,v) for u,v in reversed(edge)], LEG_IN, LEG_OUT)
    # Close the outside of the keyed pocket. A stationary snap-on keeper
    # captures the leg and the original horn together against the spline.
    hw = HORN_W/2+PLAY
    cut = [cx(3.65+PLAY,10.,HORN_SEAT,0,0),
           box(10.,HORN_SEAT,-hw,hw,-HORN_LEN-.8,0)]
    cut.append(yz(bevel(0,-30.5,6.8,14,2), LEG_IN-1, LEG_OUT+1))
    for y in (-6.,-2.,2.,6.):
        cut.append(box(LEG_IN-1, LEG_OUT+1, y-.65, y+.65, f-1, f+1.1))
    cut.append(cx(12.3, LEG_OUT-.6, LEG_OUT+1, 0,0).cut(
        cx(10.9, LEG_OUT-1, LEG_OUT+2, 0,0)))
    return finished(hub, [limb], cut)


def ear_clip():
    """Flat, replaceable U spring. Print on the broad XY face, two per servo."""
    x = -EAR_DEPTH-PLAY
    p = [(2.85,8.4),(2.85,7.8),(4.65,7.8),(4.65,9.8),
         (x,9.8),(x,11.15),(x-.7,11.15),(x-3.6,9.),(x-3.6,8.4)]
    arm = xy(p,-1.6,1.6)
    bridge = box(2.85,5.65,-9.8,9.8,-1.6,1.6)
    shape = finished(bridge,[arm,arm.mirror(V(),V(0,1,0))],[])
    return soften_roots(shape,[(2.85,s*8.4,0) for s in (-1,1)],1.2)


def keeper():
    """Stationary J guard, laid sideways to keep both latches in the print plane."""
    x, cap = -KEEPER_DEPTH-PLAY, LEG_OUT+CAP_GAP
    # Two flat tongues deflect toward the centre web. The web seats on the wall.
    outline = [(0,52.15),(0,55.25),(14,55.25),(15,56.25),(15,57.35),
               (x-3.9,57.35),(x-3.9,58.4),(x-.8,60.45),(x,60.45),
               (x,58.95),(15,58.95),(15,61.35),(0,61.35),(0,64.4),
               (16,64.4),(cap+4.5,53),(cap+4.5,SHAFT_Z-2),
               (cap+2.5,SHAFT_Z-4),(cap,SHAFT_Z-4),(cap,SHAFT_Z+3.5),
               (cap+.6,SHAFT_Z+5),(cap+.6,43),(17,48.45),
               (x,48.45),(x,46.95),(x-.8,46.95),(x-3.9,49),
               (x-3.9,50.05),(15,50.05),(15,51.15),(14,52.15)]
    # The upper return bears on the wall to resist rocking under axial load.
    shape = xz(outline,-KEEPER_W/2,KEEPER_W/2)
    return soften_roots(shape,[(15,0,z) for z in (50.05,57.35,58.95,61.35)],.85)


def on_axis(shape, y, left, z=SHAFT_Z):
    s = shape.copy()
    if left:
        s.rotate(V(), V(0,0,1), 180)
    s.translate(V(0 if left else W, y, z))
    return s


def servo_sample(body):
    """An actual wall section, including the floor, in the same build direction."""
    sy = AXLES[0]
    return body.common(box(-1,17,sy-12.5,sy+12.5,-1,64)).removeSplitter()


def corner_samples(items):
    """An assembled column sliced into separate, bed-oriented test pieces."""
    x = 18
    crop = box(-1,x,-1,48,-1,H+5)
    # A full height, narrow corner retains the same T slide and push window.
    return {"corner_body":items["chassis"].common(crop).removeSplitter(),
            "corner_end":items["front_panel"].common(crop).removeSplitter(),
            "corner_top":items["top_lid"].common(crop).removeSplitter()}


def for_print(name, shape):
    s = shape.copy()
    if name == "leg":
        s.rotate(V(), V(0,1,0), 90)
    elif name in ("front_panel","OV2640_sample","corner_end"):
        s.rotate(V(), V(1,0,0), 90)
    elif name in ("rear_panel", "battery_door","keeper"):
        s.rotate(V(), V(1,0,0), -90)
    elif name in ("top_lid","corner_top"):
        s.rotate(V(),V(1,0,0),180)
    b = s.BoundBox
    s.translate(V(-b.XMin, -b.YMin, -b.ZMin))
    return s


def parts():
    return dict(front_panel=front_panel(), chassis=chassis(), rear_panel=rear_panel(),
                top_lid=lid(), battery_door=battery_door(), leg=leg(),
                ear_clip=ear_clip(),keeper=keeper())


def assembly(items):
    placed = {k:v for k,v in items.items() if k not in ("leg","ear_clip","keeper")}
    for end, sy in zip(("front","rear"), AXLES):
        for side in ("left","right"):
            suffix = f"_{end}_{side}"
            left = side=="left"
            placed["leg"+suffix] = on_axis(items["leg"],sy,left)
            placed["keeper"+suffix] = on_axis(items["keeper"],sy,left,0.)
            for i,z in enumerate(EAR_LEVELS):
                placed[f"ear_clip{i}"+suffix] = on_axis(items["ear_clip"],sy,left,z)
    return placed


if __name__ == "__main__":
    from check_fit import export_checked
    export_checked(parts())
