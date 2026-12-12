// patch_esp32_pcb_footprint.mjs 直接修改 PCB 源里内嵌的 ESP32 封装外形
//
// 鹿小班 ESP32-S3-N16R8 实测：
//   板身 57.15 × 27.94 mm；含 USB/天线总长 63.611 mm、总高 27.94 mm
//   2×22 排针，2.54mm 间距，排距 25.4mm
//
// 项目库封装 CONN-TH_ESP32-S3-DEVKITC-1U-N8 是官方 DevKitC-1 的尺寸
// （排距 22.86mm、丝印偏长）。lib_Footprint.updateDocumentSource 对项目库
// 封装返回 false，所以这里直接改 PCB 源文件里的内嵌封装：焊盘移到 25.4mm
// 排距，旧丝印全部删掉，再关闭/重新打开 PCB 让客户端重读。
//
// 用法：node hardware/pcb/patch_esp32_pcb_footprint.mjs

import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execute } from './eda.mjs';

const PCB_UUID = 'bf6c2a1b0c85b1a2';
const PCB_FILE = 'D:/software/LCEDA-Pro/projects/DeskQuad-Carrier-RevC/pcb/PCB1.epcb2';

const BODY_HALF_X = 550; // 27.94mm / 2
const BODY_HALF_Y = 1125; // 57.15mm / 2，不含天线
const OVER_HALF_X = 550; // 27.94mm / 2
const OVER_HALF_Y = 1252.185; // 63.611mm / 2，含天线
// 天线在 +Y 端，USB 在 -Y 端（本体内部）
const ANTENNA_HALF_X = 350;
const USB_HALF_X = 177.165; // 9mm / 2
const USB_INNER_Y = -836; // 本体 -1125 + 7.35mm

const poly = (id, ticket, zIndex, path) =>
    `{"type":"POLY","ticket":${ticket},"id":"${id}"}||` +
    JSON.stringify({
        groupId: 0,
        netName: '',
        layerId: 3,
        width: 10,
        path,
        locked: false,
        zIndex,
        polyType: 'NORMAL',
    });

// 干净的三段式丝印：本体矩形 + 天线凸出 + USB-C 连接器
const newSilk = [
    // 本体 57.15 × 27.94
    poly('e100', 153300, 47, [-BODY_HALF_X, -BODY_HALF_Y, 'L', -BODY_HALF_X, BODY_HALF_Y]),
    poly('e101', 153301, 48, [BODY_HALF_X, -BODY_HALF_Y, 'L', BODY_HALF_X, BODY_HALF_Y]),
    poly('e102', 153302, 49, [-BODY_HALF_X, -BODY_HALF_Y, 'L', BODY_HALF_X, -BODY_HALF_Y]),
    poly('e103', 153303, 50, [-BODY_HALF_X, BODY_HALF_Y, 'L', BODY_HALF_X, BODY_HALF_Y]),
    // 天线凸出 6.461mm
    poly('e104', 153304, 51, [-ANTENNA_HALF_X, BODY_HALF_Y, 'L', -ANTENNA_HALF_X, OVER_HALF_Y]),
    poly('e105', 153305, 52, [ANTENNA_HALF_X, BODY_HALF_Y, 'L', ANTENNA_HALF_X, OVER_HALF_Y]),
    poly('e106', 153306, 53, [-ANTENNA_HALF_X, OVER_HALF_Y, 'L', ANTENNA_HALF_X, OVER_HALF_Y]),
    poly('e107', 153307, 54, [-ANTENNA_HALF_X, BODY_HALF_Y, 'L', ANTENNA_HALF_X, BODY_HALF_Y]),
    // USB-C 连接器 9 × 7.35mm
    poly('e108', 153308, 55, [-USB_HALF_X, -BODY_HALF_Y, 'L', -USB_HALF_X, USB_INNER_Y]),
    poly('e109', 153309, 56, [USB_HALF_X, -BODY_HALF_Y, 'L', USB_HALF_X, USB_INNER_Y]),
    poly('e110', 153310, 57, [-USB_HALF_X, USB_INNER_Y, 'L', USB_HALF_X, USB_INNER_Y]),
    poly('e111', 153311, 58, [-USB_HALF_X, -BODY_HALF_Y, 'L', USB_HALF_X, -BODY_HALF_Y]),
];

// 先关掉 PCB 文档，避免客户端内存覆盖文件
const closed = await execute(`
    const tab = await eda.dmt_EditorControl.openDocument(${JSON.stringify(PCB_UUID)});
    await new Promise((resolve) => setTimeout(resolve, 400));
    const ok = await eda.dmt_EditorControl.closeDocument(tab);
    return { tab, ok };
`);

const original = readFileSync(PCB_FILE, 'utf8');
copyFileSync(PCB_FILE, 'tmp/PCB1.before_esp32_outline.epcb2');

const lines = original.split(/\|\n/);
const titleIndex = lines.findIndex((line) => line.includes('"title":"CONN-TH_ESP32-S3-DEVKITC-1U-N8"'));
if (titleIndex < 0) throw new Error('PCB 源里找不到 ESP32 封装段');

let sectionEnd = lines.findIndex((line, index) => index > titleIndex && line.includes('"type":"DOCHEAD"'));
if (sectionEnd < 0) sectionEnd = lines.length;

const updated = [];
let removedSilk = 0;
let replacedShape = 0;
let updatedPlaceholder = 0;
for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];
    if (i >= titleIndex && i < sectionEnd) {
        line = line
            .replaceAll('"centerX":-450', '"centerX":-500')
            .replaceAll('"centerX":450', '"centerX":500')
            .replaceAll('["CIRCLE",-450,', '["CIRCLE",-500,')
            .replaceAll('["CIRCLE",450,', '["CIRCLE",500,');
    }
    if (i < titleIndex || i >= sectionEnd) {
        updated.push(line);
        continue;
    }
    if (/"type":"POLY"/.test(line) && /"layerId":3(?![0-9])/.test(line)) {
        removedSilk += 1;
        continue;
    }
    if (/"type":"POLY"/.test(line) && /"layerId":48(?![0-9])/.test(line) && /"id":"e46"/.test(line)) {
        const [meta, data] = line.split('||');
        const obj = JSON.parse(data);
        obj.path = [
            -OVER_HALF_X,
            -BODY_HALF_Y,
            'L',
            -OVER_HALF_X,
            OVER_HALF_Y,
            OVER_HALF_X,
            OVER_HALF_Y,
            OVER_HALF_X,
            -BODY_HALF_Y,
            -OVER_HALF_X,
            -BODY_HALF_Y,
        ];
        updated.push(`${meta}||${JSON.stringify(obj)}`);
        replacedShape += 1;
        continue;
    }
    if (/"type":"ELE_PLACEHOLDER"/.test(line) && /"dataType":"POLY"/.test(line)) {
        updated.push(line.replace(/"max":[0-9]+/, '"max":58'));
        updatedPlaceholder += 1;
        updated.push(...newSilk);
        continue;
    }
    updated.push(line);
}

// 如果 ELE_PLACEHOLDER 不在 e46 之后，确保新丝印仍然被插入
if (!updated.some((line) => line.includes('"id":"e100"'))) {
    const anchor = updated.findIndex((line) => /"id":"e46"/.test(line) && /"type":"POLY"/.test(line));
    if (anchor >= 0) updated.splice(anchor + 1, 0, ...newSilk);
    else throw new Error('找不到插入 ESP32 新丝印的位置');
}

writeFileSync(PCB_FILE, updated.join('|\n'));

// 重新打开 PCB，客户端从源文件重新加载封装外形
const opened = await execute(`
    const tab = await eda.dmt_EditorControl.openDocument(${JSON.stringify(PCB_UUID)});
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await eda.pcb_Document.save();
    return true;
`);

console.log(JSON.stringify({
    closed,
    removedSilk,
    replacedShape,
    updatedPlaceholder,
    addedSilk: newSilk.length,
    opened,
}, null, 2));
