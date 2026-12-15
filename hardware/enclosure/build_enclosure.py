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
CORNERS = (7.5, W - 7.5)
PANEL_HOLES = list(product(CORNERS, (18., 49.)))
LID_HOLES = list(product(CORNERS, (7.5, D - 7.5)))
PCB_X, PCB_Z, PCB_Y, PCB_T = 5., 5., 70., 1.6
PCB_BACK = PCB_Y + PCB_T
PCB_RAIL = PCB_BACK + 4.5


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
CLIP_SEAT = CAM_BACK + .25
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
WINDOW_Y, WINDOW_Z = 13.3, 23.8
LEG_LEN, TOE, HUB_R = 49.5, 10., 14.5
LEG_IN, LEG_OUT, HORN_FACE = 12.2, 20.5, 16.3
BAT_W, BAT_L, BAT_H = 40.5, 77.5, 21.5
BAT_END = REAR - 1.5
BAT_START = BAT_END - BAT_L
BAT_HALF = BAT_W / 2
DOOR_HOLES = [(C - 28., 14.), (C + 28., 14.)]
PWR_W, PWR_H, PWR_Z = 59.5, 25.8, 48.
PWR_BACK = REAR - 5.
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


def panel(front):
    y = 0 if front else REAR
    plate = xz([(0,4), (4,0), (W-4,0), (W,4), (W,H), (0,H)], y, y+SKIN)
    cut = []
    for x, z in PANEL_HOLES:
        cut.append(cy(1.7, y-1, y+SKIN+1, x, z))
        a, b = (-1, 1.15) if front else (D-1.15, D+1)
        cut.append(cy(3.15, a, b, x, z))
    return plate, cut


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
    # Only the display uses screws.
    for x, z in OLED_HOLES:
        add.append(cy(2.25, SKIN-.1, OLED_SEAT, x, z))
        cut.append(cy(1.2, -1, OLED_SEAT+1, x, z))
    for side in (-1, 1):
        x = OLED_X + side * (OLED_W/2 + .45 + .8)
        add.append(box(x-.8, x+.8, SKIN-.1, OLED_SEAT+1.6, OLED_Z-7, OLED_Z+7))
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
    for a, b in ((SKIN, 11.), (D-11, REAR)):
        add += both(box(WALL-.1, 12., a, b, FLOOR-.1, H))
    for x, z in PANEL_HOLES:
        cut.extend([cy(1.3, 2, 10.7, x, z), cy(1.3, D-10.7, D-2, x, z)])
    for x, y in LID_HOLES:
        cut.append(cz(1.3, H-7.65, H+1, x, y))

    # Two vertical ribs only. Through access for a driver before fitting modules.
    for lo, hi in ((WALL-.1, PCB_X+8.5), (PCB_X+87.5, W-WALL+.1)):
        add.append(box(lo, hi, PCB_RAIL, PCB_RAIL+5, FLOOR-.1, 64))
    for x, z in MOUNTS:
        add.append(cy(2.7, PCB_BACK, PCB_RAIL+.1, x, z))
        cut.append(cy(1.08, PCB_BACK-.5, PCB_BACK+6, x, z))
        cut.append(cy(3.0, 2, 12, x, z))

    for sy in AXLES:
        for dz in (-EAR_PITCH/2, EAR_PITCH/2):
            z = CASE_Z+dz
            add += both(box(WALL-.1, 5.5, sy-5.3, sy+5.3, z-3.2, z+3.2))
            cut += both(cx(.92, -1, 6, sy, z))
        cut += both(box(-1, 6, sy-WINDOW_Y/2, sy+WINDOW_Y/2,
                        CASE_Z-WINDOW_Z/2, CASE_Z+WINDOW_Z/2))
        # Relief at the edge of the cutout for feeding the wire past the flange.
        cut += both(box(-1, 6, sy+4.6, sy+7.1, CASE_Z-14.4, CASE_Z-10))
    cut.append(yz(bevel(USB_Y, USB_Z, 18, 30, 2), W-WALL-1, W+1))
    for i in range(-2, 3):
        cut.append(yz(bevel(PCB_Y-MIC_STACK+i*3.6, MIC_Z, 1.9, 12-abs(i)*2, .7), -1, WALL+1))
    for i in range(7):
        y = 86+i*9
        cut += both(yz([(y,50), (y+4,50), (y+14,62), (y+10,62)], -1, WALL+1))

    # Longitudinal battery sled. Upper lips keep the pack captive even inverted.
    rail = C-BAT_HALF-.6
    add += both(box(rail-2.2, rail, BAT_START-2.4, REAR, FLOOR-.1, 10))
    for y in (BAT_START+5, BAT_END-23):
        add += both(box(rail-2.2, rail, y, y+14, 8, FLOOR+BAT_H+3))
        add += both(box(rail-.1, rail+3.4, y, y+14, FLOOR+BAT_H+.9, FLOOR+BAT_H+3))
    add += both(box(rail-1, rail+9, BAT_START-2.4, BAT_START-.5, FLOOR-.1, 12))
    for x, z in DOOR_HOLES:
        add.append(box(x-4, x+4, REAR-9, REAR, FLOOR-.1, 20))
        cut.append(cy(1.3, REAR-8, REAR+1, x, z))
    # Two pairs of through slots for tying the wiring to the floor.
    for y in (76, 96):
        for x in (C-9, C+9):
            cut.append(box(x-1.3, x+1.3, y-3., y+3., -1, FLOOR+1))
    return finished(base, add, cut)


def rear_panel():
    plate, cut = panel(False)
    add = []
    cut.append(box(C-BAT_HALF-1, C+BAT_HALF+1, REAR-1, D+1, FLOOR-.6, FLOOR+BAT_H+2))
    for x, z in DOOR_HOLES:
        cut.append(cy(1.75, REAR-1, D+1, x, z))
    for x, z in PWR_HOLES:
        add.append(cy(3.4, PWR_BACK, REAR+.1, x, z))
        cut.append(cy(1.7, PWR_BACK-.5, D+1, x, z))
    for i in range(3):
        cut += both(xz(bevel(15+i*4, 43, 2.2, 18+i*4, .9), REAR-1, D+1))
    # Rear pass-through for a DC lead.
    cut.append(xz(bevel(C, 65, 15, 7, 1.5), REAR-1, D+1))
    return finished(plate, add, cut)


def battery_door():
    plate = xz(bevel(C, 15, 66, 30, 4), D, D+2.6)
    add = both(box(C-18, C-12, BAT_END+.6, D+.1, 6, 20))
    cut = [cy(1.75, D-1, D+3, x, z) for x,z in DOOR_HOLES]
    for z in (11,15,19):
        cut.append(xz(bevel(C,z,28,2,.8), D+1.9, D+3))
    return finished(plate, add, cut)


def lid():
    def outline(z, d):
        return polygon([V(x,y,z) for x,y in ((d,d),(W-d,d),(W-d,D-d),(d,D-d))])

    top = H+LID
    plate = Part.makeLoft([outline(H,0), outline(top-2,0), outline(top,2)], True, True)
    cut = []
    for x,y in LID_HOLES:
        cut.extend([cz(1.7, H-1, top+1, x,y), cz(3.15, top-1.15, top+1, x,y)])
    for y in (38, 144):
        for i in range(6):
            p = y+i*4.5
            cut += both(xy([(C-34,p+5), (C-7,p-3), (C-7,p-.6), (C-34,p+7.4)], H-1, top+1))
    ring = cz(10, top-.65, top+1, C, D/2).cut(cz(7.4, top-1, top+2, C, D/2))
    cut += [ring, xy([(C+2,92), (C+4,94), (C+13,85), (C+11,83)], top-.65, top+1)]
    return finished(plate, [], cut)


def leg():
    """Local +X points outwards, origin on the outer wall at the shaft axis."""
    hub = cx(HUB_R, LEG_IN, LEG_OUT, 0, 0)
    f = -LEG_LEN
    edge = [(11,0), (9,-18), (6.5,-34), (TOE,f+8), (TOE,f+2), (TOE-2,f)]
    limb = yz(edge+[(-u,v) for u,v in reversed(edge)], LEG_IN, LEG_OUT)
    cut = [cx(4.6, LEG_IN-1, HORN_FACE, 0,0),
           box(LEG_IN-1,HORN_FACE,-3.4,3.4,-19.5,0),
           cx(3.15,LEG_IN-1,LEG_OUT+1,0,0)]
    # Keep the factory centre screw. Two separate radial slots retain the horn.
    for z in (-7.5,-14.5):
        cut.append(yz(bevel(0,z,1.9,5.6,.7), HORN_FACE-.1, LEG_OUT+1))
    cut.append(yz(bevel(0,-30.5,6.8,14,2), LEG_IN-1, LEG_OUT+1))
    for y in (-6.,-2.,2.,6.):
        cut.append(box(LEG_IN-1, LEG_OUT+1, y-.65, y+.65, f-1, f+1.1))
    cut.append(cx(12.3, LEG_OUT-.6, LEG_OUT+1, 0,0).cut(
        cx(10.9, LEG_OUT-1, LEG_OUT+2, 0,0)))
    return finished(hub, [limb], cut)


def on_axis(shape, y, left):
    s = shape.copy()
    if left:
        s.rotate(V(), V(0,0,1), 180)
    s.translate(V(0 if left else W, y, SHAFT_Z))
    return s


def servo_sample(body):
    """An actual wall section, including the floor, in the same build direction."""
    sy = AXLES[0]
    return body.common(box(-1, 17, sy-10, sy+10, -1, CASE_Z+20)).removeSplitter()


def for_print(name, shape):
    s = shape.copy()
    if name == "leg":
        s.rotate(V(), V(0,1,0), 90)
    elif name in ("front_panel","OV2640_sample"):
        s.rotate(V(), V(1,0,0), 90)
    elif name in ("rear_panel", "battery_door"):
        s.rotate(V(), V(1,0,0), -90)
    b = s.BoundBox
    s.translate(V(-b.XMin, -b.YMin, -b.ZMin))
    return s


def parts():
    return dict(front_panel=front_panel(), chassis=chassis(), rear_panel=rear_panel(),
                top_lid=lid(), battery_door=battery_door(), leg=leg())


def assembly(items):
    placed = {k:v for k,v in items.items() if k != "leg"}
    for end, sy in zip(("front","rear"), AXLES):
        for side in ("left","right"):
            placed[f"leg_{end}_{side}"] = on_axis(items["leg"], sy, side == "left")
    return placed


if __name__ == "__main__":
    from check_fit import export_checked
    export_checked(parts())
