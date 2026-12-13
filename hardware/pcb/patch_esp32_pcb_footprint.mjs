// patch_esp32_pcb_footprint.mjs 重画 PCB 源里内嵌的 ESP32 封装
//
// 鹿小班 ESP32-S3-N16R8 实测：
//   板身 57.15 × 27.94 mm；天线从 +Y 端再凸出 6.461 mm，总长 63.611 mm
//   2×22 排针，2.54 mm 间距，排距 25.4 mm；焊盘 60 mil、孔径 36 mil
//
// 旧版脚本只追加新丝印、没删官方 DevKitC-1 的旧外框，结果 PCB 上同时出现
// 两套丝印，天线也只画到总长的一半。这里改成整段重建：删掉封装里全部 POLY，
// 按实测尺寸重新生成板身、天线、USB-C 丝印和 COMPONENT_SHAPE，再关掉 PCB →
// 写源文件 → 重新打开，让客户端重读封装。
//
// 用法：node hardware/pcb/patch_esp32_pcb_footprint.mjs

import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execute } from './eda.mjs';

const PROJECT_UUID = '428d2d2934890d9264d068e61f5a4d94145687e116909b500b40030c831adc94';
const PCB_UUID = 'bf6c2a1b0c85b1a2';
const PCB_FILE = 'D:/software/LCEDA-Pro/projects/DeskQuad-Carrier-RevC/pcb/PCB1.epcb2';
const FOOTPRINT_UUID = '38e77a18de6048cd';

const MIL_PER_MM = 39.3700787;
const round = (value) => Math.round(value * 1000) / 1000;

const BODY_HALF_X = round((27.94 * MIL_PER_MM) / 2); // 550
const BODY_HALF_Y = round((57.15 * MIL_PER_MM) / 2); // 1125
const ANTENNA_HALF_X = 350;
const ANTENNA_TIP_Y = round(BODY_HALF_Y + 6.461 * MIL_PER_MM); // 1379.37
const USB_HALF_X = round((9 * MIL_PER_MM) / 2); // 177.165
const USB_INNER_Y = round(-BODY_HALF_Y + 7.35 * MIL_PER_MM); // -835.63

const SILK_WIDTH = 10;
const SHAPE_WIDTH = 2;

// POLY 记录：元数据 || 数据；末尾的 '|' 由行数组统一拼接
const poly = (id, ticket, zIndex, layerId, width, path) =>
    `{"type":"POLY","ticket":${ticket},"id":"${id}"}||` +
    JSON.stringify({
        groupId: 0,
        netName: '',
        layerId,
        width,
        path,
        locked: false,
        zIndex,
        polyType: 'NORMAL',
    });

// 板身 57.15 × 27.94
const bodyPath = [
    -BODY_HALF_X,
    -BODY_HALF_Y,
    'L',
    BODY_HALF_X,
    -BODY_HALF_Y,
    BODY_HALF_X,
    BODY_HALF_Y,
    -BODY_HALF_X,
    BODY_HALF_Y,
    -BODY_HALF_X,
    -BODY_HALF_Y,
];
// 天线从 +Y 端凸出 6.461 mm
const antennaPath = [
    -ANTENNA_HALF_X,
    BODY_HALF_Y,
    'L',
    -ANTENNA_HALF_X,
    ANTENNA_TIP_Y,
    ANTENNA_HALF_X,
    ANTENNA_TIP_Y,
    ANTENNA_HALF_X,
    BODY_HALF_Y,
];
// USB-C 连接器 9 × 7.35 mm，画在板身内侧
const usbPath = [
    -USB_HALF_X,
    -BODY_HALF_Y,
    'L',
    -USB_HALF_X,
    USB_INNER_Y,
    USB_HALF_X,
    USB_INNER_Y,
    USB_HALF_X,
    -BODY_HALF_Y,
];
// COMPONENT_SHAPE：板身 + 天线，供选中和 DRC 使用
const shapePath = [
    -BODY_HALF_X,
    -BODY_HALF_Y,
    'L',
    BODY_HALF_X,
    -BODY_HALF_Y,
    BODY_HALF_X,
    BODY_HALF_Y,
    ANTENNA_HALF_X,
    BODY_HALF_Y,
    ANTENNA_HALF_X,
    ANTENNA_TIP_Y,
    -ANTENNA_HALF_X,
    ANTENNA_TIP_Y,
    -ANTENNA_HALF_X,
    BODY_HALF_Y,
    -BODY_HALF_X,
    BODY_HALF_Y,
    -BODY_HALF_X,
    -BODY_HALF_Y,
];

const newPolys = [
    poly('e100', 197000, 47, 3, SILK_WIDTH, bodyPath),
    poly('e101', 197001, 48, 3, SILK_WIDTH, antennaPath),
    poly('e102', 197002, 49, 3, SILK_WIDTH, usbPath),
    poly('e103', 197003, 46, 48, SHAPE_WIDTH, shapePath),
];

// 先关掉 PCB 文档，避免客户端内存里的旧封装覆盖文件
const closed = await execute(`
    const tab = await eda.dmt_EditorControl.openDocument(${JSON.stringify(PCB_UUID)});
    await new Promise((resolve) => setTimeout(resolve, 400));
    const ok = await eda.dmt_EditorControl.closeDocument(tab);
    return { tab, ok };
`);

const original = readFileSync(PCB_FILE, 'utf8');
copyFileSync(PCB_FILE, 'tmp/PCB1.before_esp32_redraw.epcb2');

const lines = original.split(/\|\n/);
const start = lines.findIndex(
    (line) => line.includes(`"uuid":"${FOOTPRINT_UUID}"`) && line.includes('"docType":"FOOTPRINT"'),
);
if (start < 0) throw new Error('PCB 源里找不到 ESP32 封装段');

let end = lines.findIndex((line, index) => index > start && line.includes('"type":"DOCHEAD"'));
if (end < 0) end = lines.length;

const updated = [];
let inserted = false;
let removedPolys = 0;
let padCount = 0;

for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i <= start || i >= end) {
        updated.push(line);
        continue;
    }
    if (/"type":"POLY"/.test(line)) {
        removedPolys += 1;
        continue;
    }
    if (!inserted && /"type":"PAD"/.test(line)) {
        updated.push(...newPolys);
        inserted = true;
    }
    if (/"type":"PAD"/.test(line)) padCount += 1;
    updated.push(line);
}

if (!inserted) throw new Error('找不到插入 ESP32 新丝印的位置');
if (padCount !== 44) throw new Error(`ESP32 焊盘数量不是 44，实际 ${padCount}`);

writeFileSync(PCB_FILE, updated.join('|\n'));

// 重新打开 PCB，客户端从源文件重新加载封装外形
const opened = await execute(`
    const tab = await eda.dmt_EditorControl.openDocument(${JSON.stringify(PCB_UUID)});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const saved = await eda.pcb_Document.save();
    return { tab, saved };
`);

// 项目库缓存里的封装不会跟着 PCB 文件自动刷新；打开封装编辑器把旧 POLY
// 删掉再重画一遍，保存后项目库和 PCB 才是同一套外形。
const library = await execute(`
    const libraryUuid = ${JSON.stringify(PROJECT_UUID)};
    const footprintUuid = ${JSON.stringify(FOOTPRINT_UUID)};
    const tab = await eda.dmt_EditorControl.openLibraryDocument(libraryUuid, '4', footprintUuid);
    if (!tab) return { error: '无法打开 ESP32 封装编辑器' };
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await eda.dmt_EditorControl.activateDocument(tab);

    const polys = await eda.pcb_PrimitivePolyline.getAll();
    const ids = polys
        .filter((item) => [3, 48].includes(item.getState_Layer()))
        .map((item) => item.getState_PrimitiveId());
    const deleted = ids.length ? await eda.pcb_PrimitivePolyline.delete(ids) : true;

    const make = async (layer, width, path) => {
        const polygon = eda.pcb_MathPolygon.createPolygon(path);
        return await eda.pcb_PrimitivePolyline.create('', layer, polygon, width, false);
    };
    const created = [
        await make(3, ${SILK_WIDTH}, ${JSON.stringify(bodyPath)}),
        await make(3, ${SILK_WIDTH}, ${JSON.stringify(antennaPath)}),
        await make(3, ${SILK_WIDTH}, ${JSON.stringify(usbPath)}),
        await make(48, ${SHAPE_WIDTH}, ${JSON.stringify(shapePath)}),
    ];
    const saved = await eda.pcb_Document.save();
    await eda.dmt_EditorControl.closeDocument(tab);

    const pcbTab = await eda.dmt_EditorControl.openDocument(${JSON.stringify(PCB_UUID)});
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const pcbSaved = await eda.pcb_Document.save();

    const report = await eda.pcb_Drc.check(true, false, true);
    let drcErrors = 0;
    const walk = (node) => {
        if (!Array.isArray(node)) return;
        for (const item of node) {
            if (item && item.errorType) drcErrors += 1;
            else walk(item.list || []);
        }
    };
    walk(report);
    return { tab, deletedCount: ids.length, deleted, created: created.map(Boolean), saved, pcbTab, pcbSaved, drcErrors };
`);

if (library.drcErrors) {
    throw new Error(`ESP32 封装重建后 DRC 还有 ${library.drcErrors} 个错误`);
}

console.log(
    JSON.stringify(
        {
            closed,
            removedPolys,
            addedPolys: newPolys.length,
            padCount,
            opened,
            library,
        },
        null,
        2,
    ),
);
