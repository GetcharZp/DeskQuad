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
| 板框 | 96.00 × 72.00 mm（4:3），2mm 倒角 |
| 板层 | 2 层，1oz |
| 安装孔 | 4 × 3.2mm NPTH，孔心 (5,5)/(91,5)/(5,67)/(91,67) |
| 电池盒孔 | 2 × 3.2mm NPTH，孔心 (20,6)/(80,6) |
| 器件 | 48 个 |
| 网络 | 41 个 |
| 走线 | 430 段，28 个过孔 |
| DRC | 0 个错误 |

电源走线加粗到 30mil（GND / 5V / VSYS / VBAT / VSW），3V3 与 CAM_3V3
加粗到 15mil；空间不足的局部自动回退到 10–25mil。所有信号按 45° 自动布线。

### 2.1 布局分区

- **右半区**：ESP32-S3 开发板插座，旋转 90°，UART Type-C 口贴住板子右边缘
  （x≈96），天线端朝板内。模块本体（含天线凸出）占 x≈27–96、
  y≈41–67。
- **左上角**：OV2640 摄像头；INMP441 麦克风在摄像头右侧上方（约 20, 60），
  2×3 排母，配套 C16/C17 在麦克风下方。
- **左边、OV2640 正下方**：OLED 竖插（约 2.3, 31.6, rot270），1 脚在上、
  4 脚在下，排针贴着左板边，屏幕朝板外；摄像头 I2C 上拉 R7/R8 在
  摄像头右侧（约 14.5/18.5, 42）。
- **右边缘下方**：MAX98357 功放（约 91, 17），配套 C18 在旁边。
- **底部左侧**：J1 电池、F1 保险丝、J2 总开关、MP2315 降压。U2→L1→C4/C5
  的开关回路集中在 (41–51, 19–29)；控制网络（R9 EN 上拉、R11 T 型反馈、
  C21 VCC 去耦）贴在 U2 左侧，R10/C3 自举和 D1 补电二极管在 U2 上方，
  输入电容 C1/C2/C24 在 U2 右侧，尽量缩短 IN/GND 与 BST/SW 回路。
- **底部**：SERVO1–SERVO4 四路舵机，每路配 100µF + 100nF。
- **5V 储能**：C22/C23（2 × 100µF SMD）替代原 1000µF 直插电解。
- **背面**：底边两个 M3 孔预留给 2S 电池盒。

麦克风和功放一左一右分开，减少扬声器对麦克风的回授；舵机接口集中在
底部，四腿走线不会穿过音频/摄像头区域。

> 5V 储能由 C22/C23（2 × 100µF SMD）替代原 C7 1000µF 直插电解；
> OLED 模块一般自带 I2C 上拉，R5/R6 已删除。当前 BOM 里没有高个子
> 通孔电解电容。
>
> OLED 排针竖插在摄像头正下方，1 脚在上、4 脚在下
> （GND→3V3→SCL→SDA），排针贴左板边，屏幕本体朝板外。竖插后模块
> 本体主要悬在板子左侧，装配时用外壳或支架托住；如果要平贴在板内，
> 先确认 27×27mm 模块的出线方向，避免顶到摄像头或 XT30。
>
> INMP441 用 2×3 排母（LCSC C47552），按实物模块接线：
> 1/2=GND、3=WS、4=3V3、5=BCLK、6=SD。

### 2.2 丝印

顶层丝印只保留板名 `DeskQuad ©️ GetcharZp`（顶部居中）和插接件的 `1` 脚标记；
底层丝印保留 `2S BATTERY BOX`、`2x M3 MOUNT`（左右镜像，从背面看是正的）。
器件位号（`OV2640`、`OLED`、`SERVO1–4`、`MAX98357`、`ESP32-S3` 等）由封装自带，
位置已在 EasyEDA 里逐个手工挪过，记录在
[`pcb_silk.mjs`](pcb_silk.mjs)；位号和文字都按毫米坐标保存，单位与
`place_pcb.mjs` 一致。

原来额外加的 `USB`、`OLED`、`BAT 2S`、`PWR SW`、`5V 3A`、`SERVO1–4`、`CAM`、
`MIC`、`2x3`、`AMP` 等功能文字，以及 J1 的 `B+` / `B-`、U2 的 `1` 脚标记
已经删除：它们和位号重复，或者落在了不显眼的位置。重新生成 PCB 时不要再加回来，
清单见 `pcb_silk.mjs` 的 `REMOVED_SILK`。

保留 `1` 脚标记的接插件：ESP32-S3、OV2640、INMP441、MAX98357、OLED、J2
（`1` / `2` 两个针脚都标了号）、SERVO1–SERVO4。插模块前仍按 1 脚标记核对。

### 2.3 原理图排版

原理图保持单页，分区框、模块位置和分区文字都写在
[`build_schematic.mjs`](build_schematic.mjs)：

- `SCHEMATIC_POSITIONS`：器件坐标，已按手动排版固化（ESP32-S3、摄像头、
  四路舵机、显示/音频、电源区等）
- `SECTION_TEXTS`：分区文字位置
- `SECTION_RECTS`：分区框；页面上已有手动画的框会保留，新页面会自动补画

在 EasyEDA 里再手动挪器件后，把新坐标同步回 `SCHEMATIC_POSITIONS` 和
`SECTION_TEXTS`，下次重新生成就不会回到默认网格。当前表里已经包含 2026-12-01
手工微调过的 R2、C8、C9、C10、C17。未用引脚会自动打 NC
标记；网络标签按引脚方向对齐（左侧引脚右对齐、右侧引脚左对齐，字号 6），
避免长引脚名和 `GPIOx` 标签重叠。标题栏“审阅”填 `GetcharZp`，版本 1.1。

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

# 改版重新布线前，先删掉旧的 1/2 层铜线和过孔，避免旧走线残留
node hardware/pcb/eda.mjs exec "const lines=await eda.pcb_PrimitiveLine.getAll(); const ids=lines.filter(x=>[1,2].includes(x.getState_Layer())).map(x=>x.getState_PrimitiveId()); if(ids.length) await eda.pcb_PrimitiveLine.delete(ids); const vias=await eda.pcb_PrimitiveVia.getAllPrimitiveId(); if(vias.length) await eda.pcb_PrimitiveVia.delete(vias); return {lines:ids.length,vias:vias.length};"

# 5. 画 96×72 板框、加安装孔（见 4.1 的折线写法）
# 6. 自动布线（在 EasyEDA 里执行，约 3–4 分钟）
node hardware/pcb/eda.mjs exec "await eda.pcb_Document.autoRouting({layers:[1,2],cornerStyle:0,optimization:1})"

# 7. 导出生产文件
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
| [`schematic_data.mjs`](schematic_data.mjs) | 48 个器件、41 个网络，改设计的唯一入口 |
| [`build_schematic.mjs`](build_schematic.mjs) | 单页原理图：清理旧标签、分区排版、网络标签、NC 标记、标题栏 |
| [`verify_netlist.mjs`](verify_netlist.mjs) | 对比 EasyEDA 网表与 `schematic_data.mjs` |
| [`place_pcb.mjs`](place_pcb.mjs) | 按 96×72 布局表摆放 PCB 器件 |
| [`pcb_silk.mjs`](pcb_silk.mjs) | 手工丝印布局：板级文字、器件位号坐标、已删除清单 |
| [`sync_pcb_silk.mjs`](sync_pcb_silk.mjs) | 从 `.epcb2` 源文件抓取当前丝印，覆盖 `pcb_silk.mjs` |
| [`apply_pcb_silk.mjs`](apply_pcb_silk.mjs) | 按 `pcb_silk.mjs` 把丝印和位号位置写回 EasyEDA |
| [`export_fab.mjs`](export_fab.mjs) | 导出 Gerber、BOM、坐标文件、原理图 PNG/PDF |
| [`postprocess_fab.mjs`](postprocess_fab.mjs) | 转成嘉立创 UTF-8 CSV（BOM/CPL）；MAX98357 的 BOM 覆盖为母座 C5907841 |
| [`clean_netlabels.mjs`](clean_netlabels.mjs) | 手动清理单页网络标签；`build_schematic.mjs` 已内置清理 |

## 4. 三个容易踩的坑

### 4.1 板框必须用闭合折线

板框层（`BOARD_OUTLINE = 11`）只能用 `pcb_PrimitivePolyline` 画，而且
必须是**逐点闭合的折线**。用 `['R', x, y, w, h, 0, 0]` 矩形虽然能显示、
`zoomToBoardOutline()` 也返回 `true`，但导出的 DSN 边界会退化成一条
对角线，自动布线器会拒绝布任何网络。

正确写法（以 96×72、四个角 2mm 倒角为例）：

```js
const mm = 39.3700787;
const W = 96 * mm, H = 72 * mm, c = 2 * mm;
const pts = [c, 0, 'L', W - c, 0, W, c, W, H - c, W - c, H, c, H, 0, H - c, 0, c, c, 0];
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
底部走廊没有其他走线。不要用细线跨接电池回流路径，宽度保持 30mil。

### 4.5 ESP32-S3 的天线端在封装 local +Y

DevKitC-1 的 2×22 连接器封装里，local +Y 一侧是天线的凸出（丝印
±350mil，伸出板框 250mil），local -Y 一侧才是 USB-C 端（板框
y=-1372.832mil）。旋转 90° 时 local +Y 映射到 -X：天线朝左（板内），
USB 朝 +X（右板边）。把 ESP32-S3 原点放在
`x = 96 - 34.87 ≈ 61.13mm`，USB 端的板框边正好落在 x=96。

不要再按“+Y 是 USB”理解，否则会得到 270° 的错误方向（天线朝外）。

### 4.6 自动布线结果不是稳定的

同样的布局和参数，连续两次 `autoRouting()` 可能得到不同的过孔数和
GND 连通性。曾经两次分别得到 442 段/26 过孔（CAM_D7 距左上 M3 孔差 0.7mil）
和 438 段/26 过孔（GND 分裂）；当前 RevE 已验证版本是 430 段/28 过孔。结果以
`pcb_Drc.check()` 为 0 为准，必要时手工补线；文档里的段数会随后续
重跑变化。

## 5. 后续改造

- **5V 降压已按 MP2315 手册修正**：EN 加 100k 上拉；VCC 去耦 100nF；
  BST 串 20Ω 并加 1N4148 从 VCC 补电；反馈改 T 型 40.2k/7.5k/20k；
  输入改 2×22µF 25V X7R + 100nF；L1 换 4.7µH/6.5A/DCR 14.5mΩ；
  AAM 接 VCC 强制 CCM。U2 仍是 3A，热余量和 5V 储能耐压的限制见
  [`../README.md`](../README.md) 第 7 节。
- 如果要做 4 层板：把 L2 设为完整地平面，L3 走 5V/3V3，板厚和阻抗按
  嘉立创 4 层能力调整；现有网表和布局可以直接复用。
- 如果要全贴片：把 XT30、5.08 端子、2.54 排针、开发板
  插座换成贴片型号，再更新 `schematic_data.mjs` 的 LCSC 料号。
- 如果要加地平面：当前 API 环境下 `rebuildCopperRegion()` 不会真正填充，
  需要在 EasyEDA 界面里手动加 GND 覆铜并点击“重建铜皮”。现有 GND
  已用 30mil 走线连通，DRC 通过。
- 电池盒如果需要更牢固的固定，可以把底边两个 M3 孔改成四个孔，或在
  3D 外壳上做压边；当前布局给 60×36mm 的电池盒留了安装点。
