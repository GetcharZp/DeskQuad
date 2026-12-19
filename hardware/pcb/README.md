# DeskQuad 底板设计数据与生成脚本

本目录是当前底板的可复现设计源，版本由 git 管理。电气定义的唯一入口是
[`schematic_data.mjs`](schematic_data.mjs)，引脚分配的唯一真源是
[`firmware/include/deskquad/config/pins.h`](../../firmware/include/deskquad/config/pins.h)。

## 1. EasyEDA 工程

| 项目 | 值 |
| --- | --- |
| 工程名 | `DeskQuad-Carrier-RevC`（客户端没有改名 API；文件名不带版本号） |
| 工程 UUID | `428d2d2934890d9264d068e61f5a4d94145687e116909b500b40030c831adc94` |
| Board | `Board1` |
| 原理图 | `5c4d4f81b7fbd723`，图页 `043350819434875e`（P3） |
| PCB | `bf6c2a1b0c85b1a2` |

工程目录在 `D:\software\LCEDA-Pro\projects\DeskQuad-Carrier-RevC`，
同时在 [`../eda/DeskQuad-Carrier_EasyEDA.zip`](../eda/DeskQuad-Carrier_EasyEDA.zip)
留了一份压缩包。工程树偶尔会在切换工程后不刷新，此时可以直接用文档 UUID
打开原理图/PCB，不影响文件本身。

## 2. 设计结果

| 项目 | 值 |
| --- | --- |
| 板框 | 96.00 × 58.00 mm（板底上移 14mm），2mm 倒角 |
| 板层 | 2 层，1oz |
| 安装孔 | 4 × 3.2mm NPTH，孔心 (5,19)/(91,19)/(5,67)，右上孔 (92.2,68.6) 避让 ESP32 |
| 器件 | 15 个 |
| 网络 | 28 个 |
| 走线 | 221 段，13 个过孔 |
| DRC | 0 个错误 |

电源走线在自动布线后统一到 35mil：`5V` 23 段全部 35mil；`GND` 舵机/
C1/C2 回路 35mil，功放/摄像头/OLED 侧仍有 10 段 10–20mil 密集区分支；
`3V3` 20–35mil。`widen_power_traces.mjs` 会先把 >35mil 缩到 35mil，再把放得下
的细段逐档加宽（35/30/25/20/15/12mil），最终以 `pcb_Drc.check()` 为 0 为准。
所有信号保持 10mil 按 45° 自动布线。

### 2.1 布局分区

- **右半区**：ESP32-S3 开发板插座，旋转 90°，USB-C 口朝板子右边缘，天线端
  朝板内。鹿小班 N16R8 模块板身 57.15 × 27.94mm，天线从 +Y 端再凸出
  6.461mm（总长 63.611mm），板身约占 x≈32.5–89.7、天线端到 x≈26.1，
  y≈40–68。焊盘原点保持在 x≈61.13mm，和已布好的 44 根线对齐；因此 USB 面
  离板子右边缘 x=96 还有约 6.3mm。
- **左上角**：OV2640/OV5640 摄像头两组 1×9 排针，A 在右 (10.08, 53.04)、
  B 在左 (7.54, 53.04)，整体旋转 180°让镜头朝板外；模块板身 24 × 32mm；
  INMP441 两组 1×3 排针在 (19.46, 56.19/63.81)，中心距 7.62mm。两者周围
  不再放磁珠、上拉和本地电容。INMP441 圆形模块按实物丝印旋转 180° 直插，
  顶层丝印画有 Ø12.6mm 圆圈外形、上下缺口和麦克风图标（图标在圆圈内偏右、
  朝 ESP32 一侧），用来和模块上的印刷图标对齐确认方向。
- **左边、OV2640 正下方**：OLED 竖插（约 2.29, 29.08, rot270），1 脚在上、
  4 脚在下，排针贴着左板边，屏幕朝板外。
- **右边缘下方**：MAX98357 功放（约 87.20, 28.45）；C3（10µF）在功放左侧
  （约 79.38, 26.01）。
- **底部左侧**：J1（5V 输入 2P 2.54mm 排针，约 12, 20）。没有 F1、J2、分压和输入电容。
- **底部**：SERVO1–SERVO4 四路舵机（x≈47.37/56.39/65.38/74.37，y≈20）；
  C1（100µF）和 C2（100nF）在舵机接口左侧（约 39.37/47.37, 20–27），
  作为 5V 母线唯一的一组本地储能。
- **背面**：没有电池盒孔；电源模块放在板外，用杜邦线接 J1。

麦克风和功放一左一右分开，减少扬声器对麦克风的回授；舵机接口集中在
底部，四腿走线不会穿过音频/摄像头区域。

> 电源模块不焊在底板上：J1 只接模块的 5V/GND（2P 排针 + 母对公杜邦线），模块的 3.3V 输出不用，
> 摄像头、OLED、麦克风都从 DevKitC-1 的 3V3 取电。

### 2.2 丝印

顶层丝印只保留板名 `DeskQuad ©️ GetcharZp`（顶部居中）、插接件的 `1` 脚标记，
J1 旁边的 `5V` / `GND` 和 1 脚标记，以及 INMP441 圆形模块的外形圆圈、上下缺口
和麦克风图标（由 `draw_mic_silk.mjs` 绘制）。INMP441_A/B 的位号和 1 脚标记挪到
圆圈外侧，避免被模块盖住或压到 ESP32 天线丝印。底层丝印不再有 `2S BATTERY BOX` 和
`2x M3 MOUNT`。J2 删除后，原来的 `1` / `2` 标记也已通过
`REMOVED_SILK` 清掉。

保留 `1` 脚标记的接插件：ESP32-S3、OV2640_A/B、INMP441_A/B、MAX98357、
OLED、SERVO1–SERVO4。J1 是 2P 2.54mm 排针，旁边有 `5V`、`GND` 和 `1`
文字；接线前按文字和模块输出核对，2P 排针没有防反。

### 2.3 原理图排版

原理图保持单页，分区框、模块位置和分区文字都写在
[`build_schematic.mjs`](build_schematic.mjs)：

- `SCHEMATIC_POSITIONS`：器件坐标，已按手动排版固化
- `SECTION_TEXTS`：分区文字位置
- `SECTION_RECTS`：分区框；现在每次生成都会先删除旧框再重画，
  避免上一版的空框残留

现在只有 15 个器件：ESP32-S3、OV2640_A/B、J1、C1、C2、四路舵机、
OLED、MAX98357、C3、INMP441_A/B。摄像头是两组 1×9，麦克风是两组 1×3
（中心距 7.62mm）。当前手工排布：主控在顶部（585, 690），摄像头在左上
（80/155, 475），电源区在右上（J1/C1/C2 约 840–1055, 470），舵机在
中左一排（110–350, 330），显示/音频区在中部（OLED 345,460、MAX98357
450,465、C3 535,465、INMP441_A/B 700,485/430）；原来的“储能/去耦”
两个框已删除，电源框改成右上 360×175。标题栏“审阅”填 `GetcharZp`，版本 1.4。

> 器件库里的 DevKitC-1 符号会把 RST、GPIO3、GPIO29/30、GPIO31-34、TX/RX
> 放在画布外，MAX98357 的 NC 3/4 脚也在画布外。`repairSymbolPins()` 会把
> 它们挪回符号旁边的正常列，否则导出的 PNG/PDF 会被拉高一倍，页面外还会
> 留下 NC 标记。

## 3. 重新生成流程

前置条件：EasyEDA 客户端已加载 `run-api-gateway.eext`，桥接服务已启动。

```bash
cd C:/Users/zhaopan/.claude/skills/easyeda-api
node scripts/bridge-server.mjs        # 另开一个终端常驻

cd d:/github/getcharzp/DeskQuad

# 1. 建工程和板子（只跑一次）
node hardware/pcb/build.mjs

# 2. 生成单页原理图（清理旧网络标签、打 NC、更新标题栏）
node hardware/pcb/build_schematic.mjs

# 3. 校验网表
node hardware/pcb/verify_netlist.mjs

# 4. 从原理图导入 PCB（force 跳过确认弹窗），然后摆件
node hardware/pcb/eda.mjs exec "return await eda.pcb_Document.importChanges(undefined, true)"
node hardware/pcb/place_pcb.mjs

# 4.1 恢复手工调整过的丝印布局（新板或重新导入后必须跑；先 --dry-run 核对）
node hardware/pcb/apply_pcb_silk.mjs --dry-run
node hardware/pcb/apply_pcb_silk.mjs
node hardware/pcb/draw_mic_silk.mjs

# 改版重新布线前，先删掉旧的 1/2 层铜线和过孔，避免旧走线残留
node hardware/pcb/eda.mjs exec "const lines=await eda.pcb_PrimitiveLine.getAll(); const ids=lines.filter(x=>[1,2].includes(x.getState_Layer())).map(x=>x.getState_PrimitiveId()); if(ids.length) await eda.pcb_PrimitiveLine.delete(ids); const vias=await eda.pcb_PrimitiveVia.getAllPrimitiveId(); if(vias.length) await eda.pcb_PrimitiveVia.delete(vias); return {lines:ids.length,vias:vias.length};"

# 5. 画 96×58 板框（y=14–72）、加四角安装孔（见 4.1 的折线写法；不要再加电池盒孔）
# 6. 自动布线（在 EasyEDA 里执行，约 1 分钟）
node hardware/pcb/eda.mjs exec "await eda.pcb_Document.autoRouting({layers:[1,2],cornerStyle:0,optimization:1})"

# 6.1 当前版本的电源回路手工重布（C1/C2/SERVO1-4 统一 35mil）
#     按当前自动布线坐标精确删除旧线；自动布线结果变了要先改坐标表
node hardware/pcb/reroute_power_loop.mjs

# 7. 把 5V/GND 统一到 35mil（>35 缩窄，细段逐档加宽）并复检 DRC
node hardware/pcb/widen_power_traces.mjs

# 8. 导出生产文件
node hardware/pcb/export_fab.mjs
node hardware/pcb/postprocess_fab.mjs
```

`export_fab.mjs` 会把客户端返回的 Gerber 文件名自动补成 `.zip`。

在 EasyEDA 里手动挪完位号或删完丝印后，运行

```bash
node hardware/pcb/sync_pcb_silk.mjs
```

把当前状态记回 `pcb_silk.mjs`；它直接解析工程源文件，不需要桥接服务。
运行前先在 EasyEDA 里保存（Ctrl+S），源码文件会晚几秒才落盘。

### 3.1 脚本

| 脚本 | 作用 |
| --- | --- |
| [`eda.mjs`](eda.mjs) | 桥接命令行：查状态、选窗口、执行任意 JS |
| [`build.mjs`](build.mjs) | 新建 EasyEDA 工程和 Board |
| [`schematic_data.mjs`](schematic_data.mjs) | 15 个器件、28 个网络，改设计的唯一入口 |
| [`build_schematic.mjs`](build_schematic.mjs) | 单页原理图：清空重建、分区、网络标签、NC、修库符号引脚 |
| [`verify_netlist.mjs`](verify_netlist.mjs) | 对比 EasyEDA 网表与 `schematic_data.mjs` |
| [`place_pcb.mjs`](place_pcb.mjs) | 按 96×58 布局表摆放 PCB 器件 |
| [`widen_power_traces.mjs`](widen_power_traces.mjs) | 把 5V/GND 统一到 35mil（>35 缩窄，细段逐档加宽），保证 DRC 0 |
| [`reroute_power_loop.mjs`](reroute_power_loop.mjs) | 当前版手工补丁：把 C1/C2/SERVO1-4 的 5V/GND 回路重布成 35mil |
| [`patch_esp32_pcb_footprint.mjs`](patch_esp32_pcb_footprint.mjs) | 整段重建 PCB 内嵌 ESP32 封装：板身 57.15×27.94、天线 +Y 凸出 6.461mm（总长 63.611）、USB 9×7.35，并刷新项目库缓存 |
| [`pcb_silk.mjs`](pcb_silk.mjs) | 手工丝印布局：板级文字、位号坐标、已删除清单 |
| [`sync_pcb_silk.mjs`](sync_pcb_silk.mjs) | 从 `.epcb2` 源文件抓取当前丝印，覆盖 `pcb_silk.mjs` |
| [`apply_pcb_silk.mjs`](apply_pcb_silk.mjs) | 按 `pcb_silk.mjs` 把丝印和位号位置写回 EasyEDA |
| [`draw_mic_silk.mjs`](draw_mic_silk.mjs) | 顶层丝印画 INMP441 模块外形圆圈、缺口和麦克风图标，并挪开位号/1 脚标记 |
| [`export_fab.mjs`](export_fab.mjs) | 导出 Gerber、BOM、坐标文件、原理图 PNG/PDF |
| [`postprocess_fab.mjs`](postprocess_fab.mjs) | 转成嘉立创 UTF-8 CSV（BOM/CPL）；把内部料号覆盖成公开 LCSC 料号（C1~C3、排针/排母） |
| [`clean_netlabels.mjs`](clean_netlabels.mjs) | 手动清理单页网络标签；`build_schematic.mjs` 已内置清理 |

## 4. 几个容易踩的坑

### 4.1 板框必须用闭合折线

板框层（`BOARD_OUTLINE = 11`）只能用 `pcb_PrimitivePolyline` 画，而且
必须是**逐点闭合的折线**。用 `['R', x, y, w, h, 0, 0]` 矩形虽然能显示、
`zoomToBoardOutline()` 也返回 `true`，但导出的 DSN 边界会退化成一条
对角线，自动布线器会拒绝布任何网络。

正确写法（以 96×58、板底 y=14、四个角 2mm 倒角为例）：

```js
const mm = 39.3700787;
const W = 96 * mm, y0 = 14 * mm, y1 = 72 * mm, c = 2 * mm;
const pts = [c, y0, 'L', W - c, y0, W, y0 + c, W, y1 - c, W - c, y1, c, y1, 0, y1 - c, 0, y0 + c, c, y0];
const poly = eda.pcb_MathPolygon.createPolygon(pts);
await eda.pcb_PrimitivePolyline.create('', 11, poly, 10, false);
```

判断板框是否可用最快的方法：导出 DSN 看 `(boundary ...)` 是否包含全部
顶点；如果只有四个点或一条斜线，就是画错了。

### 4.2 新图页要先建再写

`createBoard()` 自动生成的图页标题栏是空的，`modifySchematicPageTitleBlock`
会报 `typeSymbols` 错误。正确做法是用 `createSchematicPage` 新建图页，
新页自带默认 A4 标题栏，再在它上面生成原理图。生成后要调用
`sch_Document.save()`，否则切换/删除图页时新内容可能丢失（保存是异步的，
源码文件会晚几秒才更新）。

### 4.3 网络标签删不干净

EasyEDA API 没有提供“枚举网络标签”的接口，`sch_PrimitiveAttribute.getAll()`
只返回器件属性。重新生成原理图前，`clean_netlabels.mjs` 会从源文件
`P1.esch2` 中解析 `type=ATTR, key=NET` 的记录，拿到 id 后调用
`sch_PrimitiveAttribute.delete` 删除。源文件的记录分隔符是 `"|\n"`，
记录内部用 `"||"` 分隔元数据和数据。

`build_schematic.mjs` 的 `cleanPage()` 还会删除分区文字，避免重复叠加。
注意 `sch_PrimitiveWire.create` / `createNetLabel` 之后，内存里的
`getAll()` 可能短暂返回旧状态；以网表和源文件为准，稍等再查。

### 4.4 自动布线可能留下分裂的 GND 岛

`autoRouting()` 返回 `successNetsCount = totalNetsCount` 不代表所有 GND
焊盘都连通。用 `pcb_Drc.check()` 的 Connection Error 检查最可靠。曾经
出现过 GND 分成两个岛的情况（主岛 37 个焊盘；左下角 J1/C6/R4/OV2640_2
共 4 个焊盘单独成岛），DRC 会各报一个焊盘。

修复方法：在成岛的一侧打一个 GND 过孔，再从底部（Layer 2）拉一条
30mil 的 GND 线到主岛已有的 GND 过孔。当时用的是
`via(24.86, 24.85) → line(Layer 2, 30mil) → via(35.03, 30.5)`，这条
底部走廊没有其他走线。不要用细线跨接电源回流路径，宽度保持 30mil。

### 4.5 ESP32-S3 的天线端在封装 local +Y

DevKitC-1 的 2×22 连接器封装里，local +Y 一侧是天线的凸出（官方丝印
±350mil，伸出板框 250mil；鹿小班封装按 6.461mm 重画），local -Y 一侧
才是 USB-C 端（官方板框 y=-1372.832mil）。旋转 90° 时 local +Y 映射到
-X：天线朝左（板内），USB 朝 +X（右板边）。ESP32-S3 原点放在
`x ≈ 61.13mm`，是为了让 44 个焊盘和已经布好的走线对齐；官方封装 USB 端
板框在 x=96，鹿小班板身更短，USB 面实际在 x≈89.7mm（见 4.9）。

不要再按“+Y 是 USB”理解，否则会得到 270° 的错误方向（天线朝外）。

### 4.6 自动布线结果不是稳定的

同样的布局和参数，连续两次 `autoRouting()` 可能得到不同的过孔数和
GND 连通性。当前 15 器件版（2026-12-19 修正 INMP441 引脚并补外形丝印后）
已验证版本是 221 段/13 过孔。结果以 `pcb_Drc.check()` 为 0 为准，必要时手工补线；
文档里的段数会随后续重跑变化。

### 4.7 器件库符号有画布外引脚

当前库里的 DevKitC-1 符号把 RST、GPIO3、GPIO29/30、GPIO31-34、TX/RX
放在 y<0 的位置；MAX98357 把 NC 的 3/4 脚也放在 y<0。直接导出会让 PNG/PDF
的高度翻倍，页面外还会留下 NC 标记。`build_schematic.mjs` 的
`repairSymbolPins()` 在打网络标签后把 ESP32 引脚按左右两列重新排到
y=580–790，并把 MAX98357 的 3/4 脚挪到符号下方、隐藏名称。重新生成后
确认 PNG 在 4096×4555 左右；如果高度明显超过 5000，检查画布外是否还有
未处理的引脚/属性。

### 4.8 摄像头和左上角 M3 孔之间只有一条窄缝

OV2640 的两组 1×9 排针 A 在右 (10.08, 53.04)、B 在左 (7.54, 53.04)，
整体旋转 180°让镜头朝板外；模块板身 24 × 32mm，顶边到 y≈69.0mm；左上角
M3 孔（5, 67）半径 1.6mm，摄像头模块本体压到孔的范围比上一版更大（约
2–3mm）。装外壳时这个角要留出摄像头避让；如果不需要把摄像头抬高，建议
整体再下移 2.54mm（和 OLED 的间距一起检查）。

### 4.9 ESP32 封装外形是后改的

鹿小班 N16R8 实测板身 **57.15 × 27.94mm**，两组排针中心距 **25.4mm**，
天线从 +Y 端再凸出 **6.461mm**，含天线总长 **63.611mm**；官方 DevKitC-1
封装的焊盘位置对，但丝印/外框是按 63.5mm 板长画的，直接套用会多出一截旧外框。

`patch_esp32_pcb_footprint.mjs` 现在整段重建，而不是像旧版那样只追加新丝印：

- 删掉封装里全部 `POLY`，包括官方 DevKitC-1 的旧外框和上一版追加的丝印；
- 重新生成板身、+Y 天线、内侧 USB-C 三组丝印，以及 48 层
  `COMPONENT_SHAPE`；
- 关掉 PCB → 改 `PCB1.epcb2` → 重新打开 → 再打开封装编辑器用图元 API
  重画一遍，刷新项目库缓存；
- 44 个焊盘（60mil 焊盘 / 36mil 孔）、2.54mm 间距、25.4mm 排距和 1-44
  编号都保持不变。

运行后 DRC 仍为 0。封装在板上的位置没有动，44 个焊盘中心仍在原坐标；
鹿小班板身只有 57.15mm，USB 面在 x≈89.7mm，离板子右边缘 x=96 还有约
6.3mm。要让 USB 口完全贴边，需要整体右移并重布 44 根线，不能只改封装。

`lib_Footprint.updateDocumentSource()` 对项目库封装不可靠（返回 `true` 但
刷新后内容没变），所以脚本改走编辑器图元 API，并且会同时刷新项目库里的
这个封装。以后如果重新从原理图 `importChanges`、换工程或重新导入官方库，
先确认封装外形还在；被覆盖的话重跑一次这个脚本即可。删除旧图元后源文件
里会留下几行空的 `POLY` 记录，这是客户端同步删除用的占位，不影响显示和
DRC。

### 4.10 INMP441 模块方向与引脚

圆形 INMP441 模块的实物丝印（模块正视图）：一排 SCK / WS / L/R，另一排
SD / VDD / GND，L/R 与 GND 是方形焊盘，麦克风图标在 SD/SCK 一侧。
底板上 `INMP441_A` 在下（y=56.185）、`INMP441_B` 在上（y=63.805），
模块旋转 180° 直插后对应：A 组 1/2/3 = L/R(GND) / WS / SCK(BCLK)，
B 组 1/2/3 = GND / VDD(3V3) / SD。改线时注意 GND 原来靠 A2 经 35mil
走线到 OV2640_A 1 脚再回 ESP32 44 脚；A2 改成 WS 后，B1 改接 OV2640_A 1 脚，
并在底层 x=690mil 加了一条 35mil 的 GND 桥接到 A1，避免 GND 分成两个岛。

## 5. 后续改造

- **补回舵机去耦**：如果换 MG90S/MG996R、长时间堵转或出现开发板复位，
  在每路舵机的 5V/GND 旁边补 100µF + 100nF；PCB 上还留着空间。
- **补回摄像头外围**：如果画面有横纹，在 OV2640 电源脚旁补 10µF + 100nF；
  如果 SCCB 初始化失败，补 R7/R8 4.7k 上拉。
- **换 5A 模块**：如果换大舵机或需要长时间堵转，把外部模块换成 5V/5A
  开关型；J1 的 2P 排针和杜邦线扛不住 5A，需要一起换成 2×2 排针或 XT30，
  用 18AWG 线，并重新布线。
- **需要电量显示**：在模块输入端加分压，接到 DevKitC-1 的空闲 ADC 脚，
  再恢复一版网页卡片；底板已经不留分压电阻。
- **如果要做 4 层板**：把 L2 设为完整地平面，L3 走 5V/3V3，板厚和阻抗按
  嘉立创 4 层能力调整；现有网表和布局可以直接复用。
- **如果要全贴片**：把 J1、2.54 排针、开发板插座换成贴片型号，再更新
  `schematic_data.mjs` 的 LCSC 料号。
- **如果要加地平面**：当前 API 环境下 `rebuildCopperRegion()` 不会真正填充，
  需要在 EasyEDA 界面里手动加 GND 覆铜并点击“重建铜皮”。现有 GND
  已用 35mil 主干和 10–20mil 密集区分支连通，DRC 通过。
- **电源模块固定**：模块可以放在外壳底部，也可以用 M3 铜柱单独固定；
  底板不再给电池盒留孔，外壳需要重新确认模块和电池的安装位置。
