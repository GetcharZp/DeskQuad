"""Render the exported STEP assemblies with FreeCAD's Python, VTK and Pillow."""
import FreeCAD
import Part
import vtk
from vtk.util.numpy_support import vtk_to_numpy
from PIL import Image, ImageDraw, ImageFont
import numpy as np

import build_enclosure as m
from check_fit import components, camera_parts, power_parts

HERE = m.ROOT / "preview"
BG = "#f3f5f6"
INK = "#142e41"
TEAL = "#007b78"
GRAY = "#516775"
PAPER = "#fdf7ea"
COLORS = {
    "front_panel": PAPER, "rear_panel":"#dce3df", "chassis":"#46627a",
    "top_lid":PAPER, "battery_door":"#ff9c40", "leg":"#f18235",
    "carrier":"#318074", "esp32":"#243b48", "esp_shield":"#c4d0cd",
    "camera_elbow":"#324052", "camera_plug":"#596775",
    "camera_header":"#263544", "camera":"#2989a0", "lens":"#182432", "microphone":"#f09b42",
    "regulator":"#305663", "dc_jack":"#212e38", "input_terminal":"#4fb892",
    "vin":"#e75d58", "out3":"#fdcc47", "out5":"#37bf85", "ground":"#242933",
    "inductor":"#bccfcd", "battery":"#efb650", "led":"#f8eb91",
    "sg90":"#257da2", "horn":"#ebf1eb", "oled":"#226877", "glass":"#122635",
    "solder":"#ced8dc", "amplifier":"#bd5462", "amp_terminal":"#cf6d70",
    "usb":"#b8c5cb","ear_clip":"#ffbc47","keeper":"#1eaaa1"
}


def color(key):
    return next((v for k,v in COLORS.items() if key.startswith(k)), "#283b4d")


def rgb(hexcode):
    return tuple(int(hexcode[i:i+2],16)/255 for i in (1,3,5))


def read_steps():
    keys = ["front_panel", "chassis", "rear_panel", "top_lid", "battery_door"]
    for end in ("front","rear"):
        for side in ("left","right"):
            keys.extend(f"{name}_{end}_{side}" for name in ("leg","keeper","ear_clip0","ear_clip1"))
    shell = Part.read(str(m.OUT / "DeskQuad_Robot.step")).Solids
    parts = dict(zip(keys,shell,strict=True))
    full = Part.read(str(m.OUT / "DeskQuad_FitCheck.step")).Solids
    i = len(shell)
    for k,v in components().items():
        n = len(v.Solids)
        group = Part.makeCompound(full[i:i+n])
        if abs(group.Volume-v.Volume) > .01:
            raise ValueError("Stale STEP or unexpected order: "+k)
        parts[k] = group
        i += n
    if len(full) != i:
        raise ValueError("Unexpected STEP component count")
    return parts


def actor(key, s):
    vertices, triangles = s.tessellate(.06)
    points = vtk.vtkPoints()
    for v in vertices:
        points.InsertNextPoint(*v)
    faces = vtk.vtkCellArray()
    for tri in triangles:
        faces.InsertNextCell(3,tri)
    poly = vtk.vtkPolyData()
    poly.SetPoints(points)
    poly.SetPolys(faces)
    normals = vtk.vtkPolyDataNormals()
    normals.SetInputData(poly)
    normals.SetFeatureAngle(35)
    mapper = vtk.vtkPolyDataMapper()
    mapper.SetInputConnection(normals.GetOutputPort())
    a = vtk.vtkActor()
    a.SetMapper(mapper)
    prop = a.GetProperty()
    prop.SetColor(*rgb(color(key)))
    prop.SetAmbient(.26)
    prop.SetDiffuse(.78)
    prop.SetSpecular(.12)
    prop.SetSpecularPower(32)
    return a


def render(actors, keys, direction, span, center, size=(1500,1080), up=(0,0,1)):
    ren = vtk.vtkRenderer()
    win = vtk.vtkRenderWindow()
    win.SetOffScreenRendering(True)
    win.SetMultiSamples(0)
    w,h = size
    win.SetSize(2*w,2*h)
    win.AddRenderer(ren)
    ren.SetBackground(*rgb(BG))
    for k in keys:
        ren.AddActor(actors[k])
    for pos, intensity in [((-0.45, .85, 1),.85), ((1,.25,.4),.43), ((0,.7,-1),.38)]:
        light = vtk.vtkLight()
        light.SetLightTypeToCameraLight()
        light.SetPosition(*pos)
        light.SetIntensity(intensity)
        ren.AddLight(light)
    camera = ren.GetActiveCamera()
    camera.SetFocalPoint(*center)
    camera.SetPosition(*(np.array(center)+500*np.array(direction)))
    camera.SetViewUp(*up)
    camera.ParallelProjectionOn()
    camera.SetParallelScale(span/2)
    ren.ResetCameraClippingRange()
    ren.UseSSAOOn()
    ren.SetSSAORadius(7.)
    ren.SetSSAOBias(.08)
    ren.SetSSAOKernelSize(48)
    ren.SSAOBlurOn()
    win.Render()
    buf = vtk.vtkWindowToImageFilter()
    buf.SetInput(win)
    buf.ReadFrontBufferOff()
    buf.Update()
    pixels = vtk_to_numpy(buf.GetOutput().GetPointData().GetScalars())
    pixels = pixels.reshape(2*h,2*w,3)[::-1]
    im = Image.fromarray(pixels).resize(size,Image.Resampling.LANCZOS)
    win.Finalize()
    return im


def font(size,bold=False):
    for name in (("msyhbd.ttc" if bold else "msyh.ttc"),"NotoSansCJK-Regular.ttc"):
        try:
            return ImageFont.truetype(name,size)
        except OSError:
            pass
    raise RuntimeError("Install Microsoft YaHei or Noto Sans CJK for sheet labels")


def label(d, x, y, text, size=28, fill=INK, bold=False, align="lm"):
    d.text((x,y),text,font=font(size,bold),fill=fill,anchor=align)


def layout(actors):
    view = render(actors,[k for k in actors if k!="top_lid"],(0,0,1),
                  244,(m.C,95,30),(1120,1220),(0,1,0))
    page = Image.new("RGB",(2000,1440),BG)
    page.paste(view,(440,166))
    d = ImageDraw.Draw(page)
    label(d,74,62,"DeskQuad    /    3D 模型",32,TEAL,True)
    label(d,74,138,"舱内布置与装配尺寸",48,INK,True)
    label(d,1926,138,"俯视 · 已移除顶盖     /     mm",28,GRAY,False,"rm")
    d.line((74,197,1926,197),fill="#bbc9ce",width=2)
    for side, items in enumerate([
        [(31,181.2,326,"电源板","孔距 54.61 × 21.59"),
         (5,168,530,"SG90 舵机","上下各一只 U 形耳扣"),
         (37,121,745,"电池导轨","两侧上沿限制上下跳动"),
         (23,m.PCB_Y+.8,944,"主控底板","96 × 58，元件面朝机头"),
         (37,13,1230,"OV2640","双柱定位，四个侧扣固定")],
        [(75,191.3,291,"电池门","捏住两侧弹片，向后抽出"),
         (63,150,506,"双节电池盒","纵放 40.5 × 77.5 × 21.5"),
         (66,96,768,"扎带孔","集中固定电源线和舵机线"),
         (104,m.PCB_Y-12,980,"MAX98357","右侧预留功放空间"),
         (104,m.AXLES[0],1100,"前舵机","轴心位于主板前方 44 mm"),
         (78,6,1250,"OLED","沿槽下滑，排针朝上")]]):
        for x,y,v,title,body in items:
            u0, v0 = 1000+(x-m.C)*5, 776+(95-y)*5
            u = 1530 if side else 466
            xtext = 1550 if side else 74
            d.line([(u0,v0),(u+(-40 if side else 40),v0),(u,v)],
                   fill=TEAL,width=3)
            d.ellipse((u0-7,v0-7,u0+7,v0+7),fill=TEAL,outline="white",width=2)
            label(d,xtext,v-20,title,31,INK,True)
            label(d,xtext,v+28,body,23,GRAY)
    label(d,1000,1348,"机头  ↓",28,TEAL,True,"mm")
    label(d,74,1394,"模块按估算外形显示，未绘制线束。端盖内侧的安装方向见安装详图。",23,GRAY)
    page.save(HERE/"component_layout.png")


def covers(actors):
    # Look at both panels from inside the body. The front view here reverses X.
    power = ["rear_panel", *power_parts()]
    camera = ["front_panel","oled","glass","oled_wire",*camera_parts()]
    page = Image.new("RGB",(1840,1270),BG)
    d = ImageDraw.Draw(page)
    label(d,60,68,"DeskQuad    /    3D 模型",32,TEAL,True)
    label(d,60,140,"端盖安装方向",46,INK,True)
    label(d,1780,140,"两块盖板均从机身内部看，顶边向上",28,GRAY,False,"rm")
    d.line((60,195,1780,195),fill="#bbc9ce",width=2)
    for col, (names, direction, center, title, lines) in enumerate([
        (power, (0,-1,0), (m.C,182,35.5), "后盖  /  电源板",
         ["孔距 54.61 × 21.59 mm，四柱定位，侧扣锁住板边。",
          "左侧为 DC 圆座，右侧为绿色输入端子。先接线，再合盖。",
          "下沿从左到右为 VIN、5V、3.3V、GND。",
          "只将 5V 和 GND 接主板 J1，外壳长孔供导线穿出。"]),
        (camera,(0,1,0),(m.C,10,35.5),"前盖  /  OV2640",
         ["镜头朝外，弯针朝下。图中蓝板为摄像头背面。",
          "两孔对准定位柱，按住板边，压入两侧四个卡扣。",
          "先插弯针母头。OLED 从上方滑入，排针朝上。",
          "用母对母短线按信号接回 A、B 两列公针。"])]):
        x = 45+col*900
        label(d,x+15,254,title,34,INK,True)
        view = render(actors,names,direction,81,center,(860,540))
        page.paste(view,(x,305))
        for i, line in enumerate(lines):
            label(d,x+16,896+i*61,line,25,INK if i==0 else GRAY,i==0)
    d.line((60,1150,1780,1150),fill="#bbc9ce",width=2)
    label(d,60,1206,"图中接头为简化包络。按实物丝印逐脚核对，不能仅凭排针颜色或左右位置接线。",25,TEAL,True)
    page.save(HERE/"mounting.png")


def wiring(actors):
    """Dimension a true-scale orthographic crop of the assembled front bay."""
    page = Image.new("RGB",(2100,1400),BG)
    view = render(actors,[k for k in actors if k!="top_lid"],(0,0,1),
                  90,(m.C,43,30),(1700,900),(0,1,0))
    page.paste(view,(80,200))
    d = ImageDraw.Draw(page)
    label(d,80,74,"DeskQuad    /    3D 模型",32,TEAL,True)
    label(d,80,146,"机头走线与前轴位置",46,INK,True)
    label(d,2020,146,"拆去顶盖俯视  ·  机头朝下  /  mm",28,GRAY,False,"rm")
    def pt(x,y):
        return (round(930+10*(x-m.C)), round(1080-10*y))
    def route(points, shade):
        line = [pt(*p) for p in points]
        d.line(line,fill="white",width=14,joint="curve")
        d.line(line,fill=shade,width=8,joint="curve")
        for u,v in (line[0],line[-1]):
            d.ellipse((u-10,v-10,u+10,v+10),fill=shade,outline="white",width=3)
    orange = "#c34f13"
    route([(m.CAM_X,16),(24,16),(24,40),(13.8,40),(13.8,m.PCB_Y-17)],TEAL)
    route([(m.OLED_X,20),(m.OLED_X,33),(8.2,33),(8.2,m.PCB_Y-18)],orange)
    for y, start, title in ((m.PCB_Y,100,"主板元件面"),(m.AXLES[0],134,"前腿轴心"),(0,114,"前盖外表面")):
        u,v = pt(start,y)
        d.line((u,v,2020,v),fill=GRAY,width=2)
        label(d,2020,v-28,title,25,INK,True,"rm")
    for y1,y2 in ((m.PCB_Y,m.AXLES[0]),(m.AXLES[0],0)):
        y1px,y2px = pt(0,y1)[1],pt(0,y2)[1]
        mid = (y1px+y2px)/2
        d.line((1850,y1px,1850,y2px),fill=TEAL,width=3)
        for y,s in ((y1px,1),(y2px,-1)):
            d.polygon([(1850,y),(1841,y+s*18),(1859,y+s*18)],fill=TEAL)
        label(d,1880,mid,f"{y1-y2:g}",37,TEAL,True)
    label(d,930,1154,"机头  ↓",27,GRAY,True,"mm")
    label(d,80,1225,"●  摄像头线束",32,TEAL,True)
    label(d,395,1225,"●  OLED 线束",32,orange,True)
    label(d,2018,1225,"中部预留空间  78 × 29 × 59 mm",32,INK,True,"rm")
    label(d,80,1322,"走线为示意。摄像头从下方出线，沿前舵机内侧向上。OLED 从上方跨过，两束线在图中交叉处上下分层。",27,GRAY)
    page.save(HERE/"wiring.png")


def snaps(actors):
    page = Image.new("RGB",(1800,1120),BG)
    panel, body = Part.read(str(m.OUT/"DeskQuad_Robot.step")).Solids[:2]
    sample = m.camera_sample(panel,body)
    detail = sample.common(m.box(m.CAM_X-18,m.CAM_X+18,-1,27,m.CAM_BOTTOM-1,m.H+1))
    subset = {"seat":actor("front_panel",sample), **{k:actors[k] for k in camera_parts()}}
    bare = render({"seat":actor("front_panel",detail)},["seat"],(0,1,0),51,(m.CAM_X,9,47),(840,714))
    fitted = render(subset,subset,(-.63,1,.12),82,(m.CAM_X,10,35.5),(840,714))
    page.paste(bare,(30,160))
    page.paste(fitted,(930,160))
    d = ImageDraw.Draw(page)
    label(d,70,72,"OV2640   /   免螺丝卡座",43,INK,True)
    label(d,1730,72,"试装片内侧  ·  镜头朝外  /  mm",26,GRAY,False,"rm")
    d.line((70,132,1730,132),fill="#bbc9ce",width=2)
    px = sorted(round(450-(x-m.CAM_X)*14) for x,z in m.CAM_HOLES)
    for u in px:
        d.line((u,268,u,385),fill=TEAL,width=3)
        d.ellipse((u-22,383,u+22,427),outline=TEAL,width=3)
    d.line((px[0],279,px[1],279),fill=TEAL,width=3)
    label(d,450,239,"17.65",31,TEAL,True,"mm")
    label(d,450,911,"局部放大  ·  两柱对准镜头两侧的孔",29,INK,True,"mm")
    label(d,1350,911,"四钩扣住板背  ·  插头下方余 6.57 mm",29,INK,True,"mm")
    label(d,900,1032,"弯针朝下，先接线再压板边。图中母头长 14 mm，试装片带有一段壳底，可用实物检查线尾转弯空间。",26,GRAY,False,"mm")
    page.save(HERE/"camera_snap.png")


def fastening(parts):
    """STEP details. The corner and servo cuts are the printable test pieces."""
    corner = m.corner_samples(parts)
    window = m.servo_sample(parts["chassis"])
    def move(s, x=0, y=0, z=0):
        copy = s.copy()
        copy.translate(m.V(x,y,z))
        return copy
    def closeup(selection, direction, span, center, size):
        group = {key:actor(key,solid) for key,solid in selection.items()}
        return render(group,group,direction,span,center,size)
    page = Image.new("RGB",(1960,1540),BG)
    d = ImageDraw.Draw(page)
    label(d,65,67,"DeskQuad    /    免螺丝装配",44,INK,True)
    label(d,1895,68,"端盖、舵机和单腿试装",26,TEAL,False,"rm")
    d.line((65,120,1895,120),fill="#bbc9ce",width=2)
    end = {"front_panel":move(corner["corner_end"],z=13),"chassis":corner["corner_body"],
           "top_lid":move(corner["corner_top"],z=30)}
    ear = {"chassis":window, **{k:parts[k] for k in (
        "sg90_front_left","ear_clip0_front_left","ear_clip1_front_left")}}
    full = {**ear, **{k:parts[k] for k in ("horn_front_left","leg_front_left","keeper_front_left")}}
    leg = {"leg":parts["leg_front_left"], "horn":move(parts["horn_front_left"],x=9)}
    scenes = [
        (end,(-1.,-.78,.49),123,(8,22,50),"端盖与顶盖","端盖沿 T 槽落到底，顶盖向下按至侧窗扣合。"),
        ({"battery_door":parts["battery_door"]},(.42,-1,.52),58,(m.C,189,15),
         "电池门内侧","下方两个插舌定位。拆卸时从壳外捏拢两翼，向后抽出。"),
        (ear,(-1.,-.85,.33),76,(5,26,32),"舵机与 U 形耳扣","舵机从外侧推入，两只黄色耳扣跨过安装耳。"),
        (full,(-.8,-1.25,.24),106,(-5,26,18),"腿与 J 形防脱架","舵盘就位后再装腿，最后从外侧插入绿色防脱架。")]
    for i,(group,view,span,center,title,note) in enumerate(scenes):
        x,y = 60+930*(i%2),150+680*(i//2)
        label(d,x+8,y+24,f"0{i+1}   {title}",32,TEAL,True)
        page.paste(closeup(group,view,span,center,(890,495)),(x,y+62))
        label(d,x+8,y+607,note,26,INK)
        if i==2:
            page.paste(closeup({"ear_clip":parts["ear_clip1_front_left"]},
                (-.1,-.25,1),35,(4,26,42.6),(228,200)),(x+655,y+80))
            label(d,x+765,y+294,"耳扣 × 2",21,GRAY,False,"mm")
        if i==3:
            page.paste(closeup(leg,(1,-.74,.28),80,(-10,26,4),(235,290)),(x+640,y+70))
            label(d,x+758,y+380,"腿内侧与单臂舵盘",21,GRAY,False,"mm")
    page.save(HERE/"snap_fit.png")


def main():
    HERE.mkdir(exist_ok=True)
    parts = read_steps()
    fastening(parts)
    actors = {k:actor(k,v) for k,v in parts.items()}
    center = (m.C,95,24)
    front_group = {"front_panel","oled","glass","oled_wire",*camera_parts()}
    views = [
        ("iso_front",actors,(.95,-1.25,.78),218,center,"右前视图"),
        ("iso_back",actors,(-1.,1.24,.75),218,center,"左后视图"),
        ("front",actors,(0,-1,0),133,center,"机头"),
        ("side",actors,(1,0,0),161,center,"右侧"),
        ("chassis",["chassis"],(.88,-1.25,1.23),241,(m.C,95,35),"主壳"),
        ("open",[k for k in actors if k!="top_lid" and k not in front_group],
         (.48,-1,1.23),244,center,"拆下顶盖与机头端盖"),
    ]
    sheet = Image.new("RGB",(2000,1660),BG)
    d = ImageDraw.Draw(sheet)
    label(d,70,67,"DeskQuad    /    3D 模型",44,INK,True)
    bb = Part.read(str(m.OUT / "DeskQuad_Robot.step")).BoundBox
    dims = " × ".join(f"{n:g}" for n in (bb.XLength, bb.YLength, bb.ZLength))
    label(d,1927,68,f"装配预览     {dims} mm",30,TEAL,True,"rm")
    d.line((70,124,1930,124),fill="#bdccce",width=2)
    for i,(key, group, direction, span, target, title) in enumerate(views):
        im = render(actors,group,direction,span,target)
        im.save(HERE/(key+".png"))
        print("rendered",key,flush=True)
        if i in (0,1,4,5):
            x,y = 40+(i%2)*960,135+(i//4)*710
            sheet.paste(im.resize((950,684),Image.Resampling.LANCZOS),(x,y))
            label(d,x+477,y+675,title,29,INK,True,"mm")
    label(d,70,1610,"根据 STEP 渲染  /  颜色仅帮助区分零件，电子模块为简化包络。",25,GRAY)
    sheet.save(HERE/"preview.png")
    layout(actors)
    covers(actors)
    wiring(actors)
    snaps(actors)


if __name__ == "__main__":
    main()
