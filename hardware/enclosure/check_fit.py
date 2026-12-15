"""Nominal component envelopes and export gates. FreeCAD's Python, no GUI."""
import FreeCAD as App
import Import
import Mesh
import MeshPart
import Part
from contextlib import contextmanager
from itertools import combinations, product
import math
import os
from uuid import uuid4

import build_enclosure as m
from build_enclosure import box, cx, cy, cz, xz, bevel

PREFIX = "DeskQuad_Robot"
EPS = 1e-5


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def union(s, *others):
    return s.fuse(list(others)).removeSplitter()


def servo():
    # Local +X points outwards. The inner face of the mounting ears sits at X=0.
    z = m.SHAFT_OFFSET
    s = union(box(-17, 6.7, -6.2,6.2, z-11.4,z+11.4),
              box(0,2.4,-6.2,6.2,z-16.15,z+16.15), cx(6., 6,10,0,0),
              cx(2.45,9,13.3,0,0))
    return s.cut([cx(1.1,-1,3,0,z+sign*m.EAR_PITCH/2) for sign in (-1,1)])


def horn():
    face = m.HORN_FACE
    return union(cx(3.65,face-2,face,0,0), cx(3.65,face-5,face-1,0,0),
                 box(face-2,face,-2.9,2.9,-18.5,0)).cut(cx(2.55,face-6,13.4,0,0))


def camera_parts(plug_length=14):
    """Camera seats on the front cover. Both connectors include mating space."""
    a,b = m.CAM_X, m.CAM_BOTTOM
    y,t = m.CAM_FACE, m.CAM_BACK
    blank = box(a-m.CAM_W/2,a+m.CAM_W/2,y,t,b,m.CAM_TOP)
    p = {
        "camera": blank.cut([cy(m.CAM_HOLE_D/2,y-1,t+1,x,z) for x,z in m.CAM_HOLES]),
        "lens": cy(5.,y-7.,y,a,m.CAM_Z),
        "fpc": box(a-9.8,a+9.8,y-3.,y,b+7,b+12),
        "camera_elbow": box(a-11.43,a+11.43,t,t+5.08,b-3,b+5.5),
    }
    # Simplified LED packages next to the hole seats, not illuminated surfaces.
    for i, (x,z) in enumerate(m.CAM_HOLES):
        p[f"led{i}"] = box(x-2,x+2,y-2,y,z-6.6,z-4)
    # Female receptacles surround the seated male tails; pin pitch 2.54.
    pins = [(a-m.CAM_W/2+1.84+i*2.54,t+j*2.54) for i,j in product(range(9),(.5,1.5))]
    p["camera_joints"] = Part.makeCompound([
        cy(.75,y-.8,y,x,b+1.78+2.54*row) for x,_ in pins[::2] for row in (0,1)])
    p["bend_pins"] = Part.makeCompound([box(x-.32,x+.32,v-.32,v+.32,b-9,b-3)
                                       for x,v in pins])
    plug = box(a-11.6,a+11.6,t-.2,t+5.28,b-3-plug_length,b-3)
    p["camera_plug"] = plug.cut([box(x-.45,x+.45,v-.45,v+.45,b-10,b-2) for x,v in pins])
    return p


def power_parts(w=m.PWR_W, h=m.PWR_H):
    """Rear panel seen from inside. DC jack left, input terminal right."""
    a,b,t = m.C,m.PWR_Z,m.PWR_BACK
    board = box(a-w/2,a+w/2,t-1.6,t,b-h/2,b+h/2)
    p = {"regulator":board.cut([cy(1.6,t-2,t+1,x,z) for x,z in m.PWR_HOLES])}
    f = t-1.6
    p["dc_jack"] = box(a-31,a-16,f-11,f,b-3.8,b+7.2).cut(
        cx(3.2,a-32,a-21,f-5.5,b+1.7))
    p["input_terminal"] = box(a+20,a+29.75,f-11,f,b-5,b+5)
    for i, dx in enumerate((-8,7)):
        p[f"inductor{i}"] = box(a+dx-4,a+dx+4,f-6,f,b-2,b+6)
    for name, lo, hi in (("vin",-22,-12),("out5",-11,-1),("out3",0,10),("ground",11,23)):
        p[name] = box(a+lo,a+hi,f-10,f,b-12.5,b-7.4)
    return p


def components(mic_stack=m.MIC_STACK):
    """Approximate removable parts. Occupied space, not vendor CAD or a pinout."""
    p = {}
    x, z, y = m.PCB_X, m.PCB_Z, m.PCB_Y
    pcb = xz(bevel(x+48,z+29,96,58,2), y, m.PCB_BACK)
    p["carrier"] = pcb.cut([cy(1.6, y-1, m.PCB_BACK+1, a,b) for a,b in m.MOUNTS])
    p["solder"] = Part.makeCompound([cy(.75,m.PCB_BACK,m.PCB_BACK+3.,a,b)
                                     for a,b in m.PINS])
    for i, (a,b) in enumerate(m.MOUNTS):
        p[f"pcb_head{i}"] = cy(2.3, y-1.8,y,a,b)

    # Top layer connector footprints from the production pick-and-place and PTH files.
    for name, bx, by, w, h, depth in (
        ("j1",11.9888,19.9898,3,5.6,17), ("oled_socket",2.286,29.083,2.9,10.6,18),
        ("camera_header",8.8138,53.0352,5.08,22.86,17),
        ("amp_header",87.1982,28.448,2.54,17.78,m.AMP_STACK),
        ("mic_a",19.4564,56.1848,7.62,2.54,mic_stack),
        ("mic_b",19.4564,63.8048,7.62,2.54,mic_stack),
        ("esp_a",61.13785,41.30043,55.88,2.54,m.ESP_STACK),
        ("esp_b",61.13785,66.70037,55.88,2.54,m.ESP_STACK),
        ("C1",39.37,19.99,6,3.2,3), ("C2",47.371,27,2.1,1.3,1.5),
        ("C3",79.375,26.01,3.3,1.7,1.5),
        *[(f"servo_plug{i}", a,19.9898,8.1,3.2,17)
          for i,a in enumerate((47.371,56.388,65.38,74.3712))]):
        a,b = m.board(bx,by)
        p[name] = box(a-w/2,a+w/2,y-depth,y,b-h/2,b+h/2)

    a,b = m.board(61.13785,54)
    t = y-m.ESP_STACK
    p["esp32"] = union(box(a-28.575,a+28.575,t-1.6,t,b-13.97,b+13.97),
                       box(a-35.036,a-28,t-1.6,t,b-8.89,b+8.89))
    p["esp_shield"] = box(a-28.5,a-9,t-5.5,t-1.6,b-9,b+9)
    for i, offset in enumerate((-6,6)):
        p[f"usb{i}"] = box(a+21.225,a+28.575,t-5.4,t-1.6,b+offset-4.5,b+offset+4.5)
    a,b = m.board(87.1982,28.448)
    t = y-m.AMP_STACK
    p["amplifier"] = box(a-1.8,a+16.2,t-1.6,t,b-9.5,b+9.5)
    p["amp_terminal"] = box(a+6,a+16,t-11,t-1.6,b-5,b+5)
    p["microphone"] = cy(7,y-mic_stack-4,y-mic_stack,m.MIC_X,m.MIC_Z)
    p.update(camera_parts())

    a,b,t = m.OLED_X,m.OLED_Z,m.OLED_SEAT
    screen = box(a-m.OLED_W/2,a+m.OLED_W/2,t,t+2,b-m.OLED_H/2,b+m.OLED_H/2)
    p["oled"] = screen.cut([cy(1.25,t-1,t+3,x,z) for x,z in m.OLED_HOLES])
    p["glass"] = box(a-12.8,a+12.8,t-2.2,t,b-9,b+9)
    p["oled_wire"] = box(a-5.3,a+5.3,t+2,t+14,b+10,b+13.3)

    p.update(power_parts())
    a = m.C
    p["battery"] = box(a-m.BAT_HALF,a+m.BAT_HALF,m.BAT_START,m.BAT_END,
                       m.FLOOR,m.FLOOR+m.BAT_H)
    for name, local in (("sg90",servo()), ("horn",horn())):
        for end, sy in zip(("front","rear"),m.AXLES):
            for side in ("left","right"):
                p[f"{name}_{end}_{side}"] = m.on_axis(local,sy,side=="left")
    return p


def interference(a,b):
    if not a.BoundBox.intersect(b.BoundBox):
        return 0
    return abs(a.common(b).Volume)


def no_overlap(pairs):
    bad = []
    for (k,a),(l,b) in pairs:
        v = interference(a,b)
        if v > EPS:
            bad.append(f"{k} / {l}: {v:.4f} mm^3")
    require(not bad, "Interference:\n" + "\n".join(bad))


def wiring_spaces():
    """Keep-outs for the plug ends and alternative segments of the installed harness."""
    return {
        "camera drop": box(m.CAM_X-11.6,m.CAM_X+11.6,13.4,19,m.CAM_BOTTOM-23,m.CAM_BOTTOM-17),
        "camera turn": box(21,m.CAM_X+11.6,14,31,3.5,8.5),
        "camera rise": box(21,28,25,32,7,48),
        "camera across": box(12,28,36,43,37,48),
        "camera aft": box(21,28,30,39,37,48),
        "camera header": box(11.2,16.5,38,m.PCB_Y-17,32.6,55.47),
        "OLED exit": box(m.OLED_X-5.3,m.OLED_X+5.3,20,36,m.OLED_Z+10,m.OLED_Z+13.3),
        "OLED across": box(6,m.OLED_X+5.3,30,36,61,68.4),
        "OLED descent": box(6,11,34,41,18,66),
        "OLED header": box(5.7,9,37,m.PCB_Y-18,14.7,25.5),
    }


def check_snaps(panel, modules):
    """Check seated registration, the rigid insertion path and space for hook travel."""
    require(m.CAM_HOLE_D-m.PEG_D >= .4, "Peg fit is too tight")
    require(m.CLIP_LIP > m.CLIP_GAP and 0 < m.CLIP_SEAT-m.CAM_BACK < .5,
            "Check latch engagement")
    arms = m.camera_snaps()
    rigid = panel.cut(arms)
    x, t = m.CAM_X, m.CAM_FACE
    sweep = box(x-m.CAM_W/2,x+m.CAM_W/2,t,t+14,m.CAM_BOTTOM,m.CAM_TOP)
    sweep = sweep.cut([cy(m.CAM_HOLE_D/2,t-1,t+15,a,b) for a,b in m.CAM_HOLES])
    require(interference(sweep,rigid)<EPS, "Camera cannot seat over the locating pegs")
    # The plug is fitted before the camera. Include the protruding parts on
    # both faces while approaching the pegs, without filling the holes in the PCB.
    for name in camera_parts():
        if name == "camera":
            continue
        b = modules[name].BoundBox
        path = box(b.XMin,b.XMax,b.YMin,b.YMax+14,b.ZMin,b.ZMax)
        require(interference(path,panel)<EPS, name+" hits camera seat during insertion")
    for i, arm in enumerate(arms):
        sign = -1 if arm.BoundBox.Center.x < x else 1
        # Move the free end's bounding envelope; this checks available space,
        # not the stress or fatigue life of an FDM cantilever.
        travel = m.CLIP_LIP+.15
        tip = arm.common(box(x-20,x+20,m.CLIP_SEAT,20,0,m.H))
        require(interference(tip,sweep)>EPS, "Hook does not capture board")
        tip.translate(App.Vector(sign*travel,0,0))
        require(interference(tip,sweep)<EPS, "Hook cannot clear board")
        require(interference(tip,rigid)<EPS, "Hook hits a fixed feature")
        require(interference(arm,modules["camera"])<EPS, f"Camera hits clip {i}")
    print(f"Camera peg pitch {m.CAM_HOLES[1][0]-m.CAM_HOLES[0][0]:.2f} mm, "
          f"{len(arms)} hooks, tip travel checked {travel:.2f} mm")


def fit(shell, modules):
    all_items = shell | modules
    for name, part in all_items.items():
        require(part.isValid() and part.Volume > 0, name+" invalid")
    no_overlap(combinations(all_items.items(), 2))

    def clearance(name, tool, obstacles):
        no_overlap([((name,tool),(key,ob)) for key,ob in obstacles.items()])

    # Sweep rectangular insertion envelopes all the way to the exterior.
    x, z = m.C, m.FLOOR
    opening = box(x-m.BAT_HALF-.35,x+m.BAT_HALF+.35,m.BAT_START,m.D+80,
                  z,z+m.BAT_H+.5)
    clearance("battery withdrawal", opening, {k:v for k,v in all_items.items()
                                              if k not in ("battery","battery_door")})
    usb = box(m.PCB_X+61.13785+28.575,m.W+50,m.USB_Y-6.5,m.USB_Y+6.5,
              m.USB_Z-13,m.USB_Z+13)
    clearance("USB access upright", usb, all_items)
    chassis = {"chassis":shell["chassis"]}
    # Lower the soldered carrier 3.5 mm forward of its seats. Otherwise some
    # solder tails can hit the two upper bosses on the way down. Fit risers later.
    lead = 3.5
    clearance("PCB top insertion",
              box(m.PCB_X,m.PCB_X+96,m.PCB_Y-lead-12,m.PCB_BACK-lead+3,m.PCB_Z,m.H+60),
              chassis)
    clearance("PCB seating",box(m.PCB_X,m.PCB_X+96,m.PCB_Y-lead-12,m.PCB_BACK,
                                m.PCB_Z,m.PCB_Z+58),chassis)
    tails = Part.makeCompound([cy(.75,m.PCB_BACK-lead,m.PCB_BACK+3,x,z) for x,z in m.PINS])
    clearance("solder travel",tails,chassis)
    sockets = {k:v for k,v in modules.items() if k.endswith("_header") or
               k.startswith(("esp_","mic_","servo_plug","oled_socket","j1"))}
    for x,z in m.MOUNTS:
        clearance("PCB driver",cy(2.7,-10,m.PCB_Y,x,z),chassis)
        clearance("PCB head insertion",cy(2.3,-10,m.PCB_Y,x,z),sockets)
        clearance("PCB pilot",cy(1.05,m.PCB_BACK,m.PCB_BACK+4.5,x,z),chassis)
    for sy in m.AXLES:
        for sign in (-1,1):
            pilot = cx(.9,-2.5,5.2,sy,m.CASE_Z+sign*m.EAR_PITCH/2)
            for gauge in m.both(pilot):
                clearance("SG90 ear",gauge,all_items)
    # Fastener clearance through skins and *separate* checks of pilot bore depth.
    for name, pilot, path in [
        ("front_panel", (m.SKIN,9.9),(-1,m.SKIN)),
        ("rear_panel", (m.D-9.9,m.REAR),(m.REAR,m.D+1))]:
        for x,z in m.PANEL_HOLES:
            clearance(name+" pilot",cy(1.28,*pilot,x,z),chassis)
            clearance(name+" clearance",cy(1.6,*path,x,z),{name:shell[name]})
    for x,y in m.LID_HOLES:
        clearance("lid pilot",cz(1.28,m.H-6.9,m.H,x,y),chassis)
        clearance("lid clearance",cz(1.6,m.H,m.H+4,x,y),{"lid":shell["top_lid"]})
    for x,z in m.PWR_HOLES:
        clearance("power through bolt",cy(1.55,m.PWR_BACK-2,m.D+1,x,z),all_items)
        clearance("power screw head",cy(2.9,m.PWR_BACK-4.6,m.PWR_BACK-1.6,x,z),all_items)
    check_snaps(shell["front_panel"],modules)
    spaces = wiring_spaces()
    for name, volume in spaces.items():
        clearance(name,volume,all_items)
    no_overlap(product(((k,v) for k,v in spaces.items() if k.startswith("camera")),
                       ((k,v) for k,v in spaces.items() if k.startswith("OLED"))))
    # Free volume in front of the carrier connectors for servicing the two harnesses.
    clearance("camera access",box(9,17,34,m.PCB_Y-17,31,57),all_items)
    clearance("OLED access",box(4,12,34,m.PCB_Y-18,13,28),all_items)
    clearance("open wiring bay",box(18,96,21,m.PCB_Y-20,10,69),all_items)
    front_end = max(modules["sg90_front_"+s].BoundBox.YMax for s in ("left","right"))
    require(front_end < m.PCB_Y, "Front servo behind PCB")
    print(f"Front servo rear to carrier: {m.PCB_Y-front_end:.2f} mm")
    for name in ("camera", "oled"):
        print(f"{name} PCB back to carrier: {m.PCB_Y-modules[name].BoundBox.YMax:.2f} mm")
    print(f"Camera plug to floor: {modules['camera_plug'].BoundBox.ZMin-m.FLOOR:.2f} mm")
    clearance("power input leads",box(m.C+29.75,m.C+38,172,179,44,52),all_items)
    clearance("5V/GND sockets",box(m.C-11,m.C+23,156,m.PWR_BACK-11.6,35.5,40.6),all_items)
    for x,z in m.DOOR_HOLES:
        clearance("door screw",cy(1.6,m.REAR,m.D+4,x,z),all_items)
        clearance("door pilot",cy(1.28,m.REAR-6.5,m.REAR,x,z),chassis)
    for x,z in m.OLED_HOLES:
        clearance("OLED bolt",cy(1.05,-1,m.OLED_SEAT+3,x,z),all_items)

    for a,b in (("microphone","esp32"), ("microphone","camera"), ("esp32","camera"),
                ("glass","front_panel"), ("amplifier","chassis"), ("solder","chassis")):
        distance = all_items[a].distToShape(all_items[b])[0]
        print(f"{a} to {b}: {distance:.2f} mm")
        require(distance > .5, f"Insufficient clearance: {a}/{b}")

    # A bounding cylinder encloses each leg for *all* rotations about X, even
    # asynchronous motions. Bound non-circular edges by the entire foot rectangle.
    radius = max(m.HUB_R, math.hypot(m.LEG_LEN,m.TOE))
    gap = m.AXLES[1]-m.AXLES[0]-2*radius
    require(gap > 1, "Leg sweep cylinders collide")
    for end, sy in zip(("front","rear"),m.AXLES):
        for side in ("left","right"):
            suffix = f"_{end}_{side}"
            leg = shell["leg"+suffix]
            # The shaft projects into the coaxial through-hole. Keep only the
            # guaranteed open core out of the swept material.
            annulus = cx(radius,m.LEG_IN,m.LEG_OUT,0,0).cut(
                cx(3.1,m.LEG_IN-1,m.LEG_OUT+1,0,0))
            sweep = m.on_axis(annulus,sy,side=="left")
            require(leg.cut(sweep).Volume < EPS, "Leg outside sweep bound")
            clearance("sweep"+suffix,sweep,{k:v for k,v in all_items.items()
                                            if k not in ("leg"+suffix,"horn"+suffix)})
            # The horn turns with the leg. Its bore must clear the shaft at every angle.
            disk = cx(19,m.HORN_FACE-5,m.HORN_FACE,0,0).cut(cx(2.5,m.HORN_FACE-6,13.35,0,0))
            horn_sweep = m.on_axis(disk,sy,side=="left")
            require(modules["horn"+suffix].cut(horn_sweep).Volume < EPS,"Horn outside sweep")
            clearance("horn sweep"+suffix,horn_sweep,{k:v for k,v in all_items.items()
                                                     if k not in ("leg"+suffix,"horn"+suffix)})
    return gap


def export_step(path, items):
    doc = App.newDocument("DeskQuadRobot")
    try:
        for key, shape in items.items():
            doc.addObject("Part::Feature","Robot_"+key).Shape = shape
        doc.recompute()
        Import.export(doc.Objects,str(path))
    finally:
        App.closeDocument(doc.Name)


@contextmanager
def export_staging(output):
    # Windows keeps file ACLs across os.replace. Use a normal directory that
    # inherits the export folder's permissions, unlike TemporaryDirectory (0700).
    stage = output / f".export-{uuid4().hex}"
    stage.mkdir()
    try:
        yield stage
    finally:
        for pending in stage.iterdir():
            pending.unlink()
        stage.rmdir()


def export_checked(items):
    placed = m.assembly(items)
    hardware = components()
    gap = fit(placed, hardware)
    print(f"{len(placed)} placed parts, {len(hardware)} envelopes; sweep gap >= {gap:.2f} mm")
    m.OUT.mkdir(exist_ok=True)
    with export_staging(m.OUT) as temp:
        samples = {"SG90_sample": m.servo_sample(items["chassis"]),
                   "OV2640_sample": m.camera_sample(items["front_panel"],items["chassis"])}
        no_overlap([(("OV2640_sample", samples["OV2640_sample"]), item)
                    for item in camera_parts().items()])
        for name, shape in (items | samples).items():
            require(shape.isValid() and len(shape.Solids)==1, name+" must be a single solid")
            mesh = MeshPart.meshFromShape(Shape=m.for_print(name,shape),
                                          LinearDeflection=.05,AngularDeflection=.15,Relative=False)
            path = temp / (f"DeskQuad_{name}.stl" if name in samples else f"{PREFIX}_{name}.stl")
            mesh.write(str(path))
            read = Mesh.Mesh(str(path))
            require(read.isSolid() and read.countComponents()==1 and not read.hasNonManifolds()
                    and not read.hasSelfIntersections(),name+" STL topology")
            require(abs(read.Volume/shape.Volume-1)<.003 and abs(read.BoundBox.ZMin)<.001,
                    name+" STL volume or print orientation")
            print(f"{name:15s} {read.CountFacets:6d} triangles {read.Volume/1000:6.2f} cm^3")
        path = temp / f"{PREFIX}.step"
        export_step(path,placed)
        actual = Part.read(str(path))
        require(actual.isValid() and len(actual.Solids)==len(placed),"Bad STEP assembly")
        for key, solid in zip(placed,actual.Solids):
            target = placed[key].Solids[0]
            require((solid.CenterOfMass-target.CenterOfMass).Length < .001
                    and abs(solid.Volume-target.Volume)<.01,key+" STEP mismatch")
        no_overlap(combinations(enumerate(actual.Solids),2))
        print("Read-back:",actual.BoundBox)
        fit_path = temp / "DeskQuad_FitCheck.step"
        export_step(fit_path,placed | hardware)
        full = Part.read(str(fit_path))
        count = sum(len(part.Solids) for part in (placed | hardware).values())
        require(full.isValid() and len(full.Solids)==count, "Bad fit-check STEP")
        for file in temp.iterdir():
            os.replace(file, m.OUT / file.name)


if __name__ == "__main__":
    # Check the larger outline in the dimension drawing and two plug lengths.
    shell = m.assembly(m.parts())
    for length, mic in ((12,14),(14,16)):
        sample = components(mic) | camera_parts(length) | power_parts(59.69,26.67)
        no_overlap(combinations((shell | sample).items(), 2))
        print(f"59.69 x 26.67 / camera plug {length} / INMP441 {mic} mm: clear")
    low = components(11)
    require(interference(low["microphone"],low["esp32"])>EPS, "Revisit mic stack")
