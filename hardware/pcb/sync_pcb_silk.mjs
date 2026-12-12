// sync_pcb_silk.mjs 从 EasyEDA 工程源文件抓取 PCB 丝印并写回 pcb_silk.mjs
//
// 在 EasyEDA 里手动挪完位号、删完多余丝印后运行本脚本，把当前状态固化到仓库。
// 直接解析 .epcb2 源文件（工程文件格式见 ../eda/eprj3-intro.md），不依赖桥接服务。
//
// 用法：node hardware/pcb/sync_pcb_silk.mjs [pcb源文件]
//
// 运行前先在 EasyEDA 里保存（Ctrl+S），源码文件会晚几秒才落盘。
// 会把旧文件里已经消失的丝印自动补进 REMOVED_SILK，重新生成 PCB 时不要再加回来。

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PARTS } from './schematic_data.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_FILE = join(HERE, 'pcb_silk.mjs');
const DEFAULT_SOURCE = 'D:/software/LCEDA-Pro/projects/DeskQuad-Carrier-RevC/pcb/PCB1.epcb2';
const MM = 39.3700787; // 1mm = 39.3700787mil

const sourceFile = process.argv[2] || DEFAULT_SOURCE;

// .esch2 / .epcb2 是逐行 JSON：{"type":...}||{data}|
// DOCHEAD 开始一个新文档，PCB 本体是 docType 为 PCB 的那一段。
function parseSource(file) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    const docs = [];
    let cur = null;
    for (const line of lines) {
        if (!line || line[0] !== '{') continue;
        const split = line.indexOf('||');
        if (split < 0) continue;
        let meta;
        try {
            meta = JSON.parse(line.slice(0, split));
        } catch {
            continue;
        }
        const rest = line.slice(split + 2).replace(/\|$/, '');
        let data = null;
        if (rest) {
            try {
                data = JSON.parse(rest);
            } catch {
                data = null;
            }
        }
        if (meta.type === 'DOCHEAD') {
            cur = { docType: data?.docType, uuid: data?.uuid, records: [] };
            docs.push(cur);
        }
        if (cur) cur.records.push({ meta, data });
    }
    const pcb = docs.find((d) => d.docType === 'PCB');
    if (!pcb) throw new Error(`${file} 里没有找到 PCB 文档`);
    return pcb;
}

// 保留 4 位小数（约 0.004mil），回写时再取 3 位 mil，基本无损
const toMm = (mil) => Number((mil / MM).toFixed(4));

function readBoard(file) {
    const doc = parseSource(file);

    // 板级丝印文字；封装内部的文字在 FOOTPRINT 文档里，不会混进来
    const texts = doc.records
        .filter((r) => r.meta.type === 'STRING' && r.data)
        .map((r) => ({
            text: r.data.text,
            layer: r.data.layerId,
            x: toMm(r.data.x),
            y: toMm(r.data.y),
            fontFamily: r.data.fontFamily,
            fontSize: r.data.fontSize,
            lineWidth: r.data.strokeWidth,
            align: r.data.origin,
            rotation: r.data.angle,
            mirror: r.data.mirror,
        }));

    // 器件位号文字的绝对坐标
    const compIds = new Set(
        doc.records.filter((r) => r.meta.type === 'COMPONENT' && r.data).map((r) => r.meta.id),
    );
    const designators = doc.records
        .filter(
            (r) =>
                r.meta.type === 'ATTR' &&
                r.data?.key === 'Designator' &&
                r.data.x != null &&
                compIds.has(r.data.parentId),
        )
        .map((r) => ({
            ref: r.data.value,
            x: toMm(r.data.x),
            y: toMm(r.data.y),
            rotation: r.data.angle,
            fontSize: r.data.fontSize,
            lineWidth: r.data.strokeWidth,
            align: r.data.origin,
            mirror: r.data.mirror,
            visible: r.data.valueVisible,
        }));

    return { texts, designators };
}

function textKey(t) {
    return `${t.layer}|${t.text}`;
}

function placeKey(t) {
    return `${textKey(t)}|${t.x.toFixed(2)}|${t.y.toFixed(2)}`;
}

function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

// 同一文字、同一层的旧丝印按最近位置配对新丝印；配不上的就是被删掉的。
// 用“最近位置”而不是严格相等，位号/文字整体轻微移动时不会被误判为删除。
function findRemoved(oldTexts, newTexts) {
    const byKey = new Map();
    for (const t of newTexts) {
        const key = textKey(t);
        if (!byKey.has(key)) byKey.set(key, []);
        byKey.get(key).push(t);
    }

    const used = new Set();
    const removed = [];
    for (const oldText of oldTexts) {
        const candidates = byKey.get(textKey(oldText)) || [];
        let nearest = null;
        let nearestDistance = Infinity;
        for (const candidate of candidates) {
            if (used.has(candidate)) continue;
            const d = distance(oldText, candidate);
            if (d < nearestDistance) {
                nearestDistance = d;
                nearest = candidate;
            }
        }
        if (nearest) {
            used.add(nearest);
        } else {
            removed.push(oldText);
        }
    }
    return removed;
}

async function loadPrevious() {
    try {
        return await import(`${pathToFileURL(OUT_FILE).href}?v=${Date.now()}`);
    } catch {
        return { SILK_TEXTS: [], REMOVED_SILK: [] };
    }
}

function mergeRemoved(previous, oldTexts, newTexts) {
    const currentPlaces = new Set(newTexts.map(placeKey));
    const removed = new Map();

    // 已经被手动加回来的丝印要从删除清单里移除
    for (const entry of previous.REMOVED_SILK || []) {
        const key = placeKey(entry);
        if (currentPlaces.has(key)) continue;
        removed.set(key, entry);
    }

    for (const entry of findRemoved(oldTexts, newTexts)) {
        const key = placeKey(entry);
        if (removed.has(key)) continue;
        removed.set(key, {
            text: entry.text,
            layer: entry.layer,
            x: entry.x,
            y: entry.y,
            align: entry.align,
            note: '同步时发现该位置的丝印已不存在',
        });
    }

    return [...removed.values()].sort(
        (a, b) => a.layer - b.layer || b.y - a.y || a.x - b.x || a.text.localeCompare(b.text),
    );
}

function render({ texts, designators }, removedSilk) {
    const textLines = texts
        .slice()
        .sort((a, b) => a.layer - b.layer || b.y - a.y || a.x - b.x)
        .map(
            (t) =>
                `    { text: ${JSON.stringify(t.text)}, layer: ${t.layer}, x: ${t.x}, y: ${t.y}, ` +
                `fontFamily: ${JSON.stringify(t.fontFamily)}, fontSize: ${t.fontSize}, lineWidth: ${t.lineWidth}, ` +
                `align: '${t.align}', rotation: ${t.rotation}, mirror: ${t.mirror} },`,
        );

    const designatorLines = designators
        .slice()
        .sort((a, b) => a.ref.localeCompare(b.ref, 'en', { numeric: true }))
        .map(
            (d) =>
                `    ${JSON.stringify(d.ref)}: { x: ${d.x}, y: ${d.y}, rotation: ${d.rotation}, ` +
                `fontSize: ${d.fontSize}, lineWidth: ${d.lineWidth}, align: '${d.align}', ` +
                `mirror: ${d.mirror}, visible: ${d.visible} },`,
        );

    const removedLines = removedSilk.map(
        (t) =>
            `    { text: ${JSON.stringify(t.text)}, layer: ${t.layer}, x: ${t.x}, y: ${t.y}, ` +
            `align: '${t.align}', note: ${JSON.stringify(t.note)} },`,
    );

    return `// pcb_silk.mjs 记录 EasyEDA 里手工调整过的 PCB 丝印
//
// 坐标单位 mm，原点在板子左下角；fontSize / lineWidth 沿用 EasyEDA 的 mil。
// rotation 是 EasyEDA 记录的累计角度（可能超过 360°，视觉角度取其 mod 360）。
// 本文件由 sync_pcb_silk.mjs 从工程源文件生成，通常不要手改；
// REMOVED_SILK 里已有的删除记录会被 sync 原样保留。
// 在 EasyEDA 里挪完丝印、删完多余文字后运行
//   node hardware/pcb/sync_pcb_silk.mjs
//
// SILK_TEXTS   板级丝印文字（板名、区域标记、1 脚标记等）
// DESIGNATORS  器件位号文字的绝对坐标；位号内容由原理图派生，这里只记位置
// REMOVED_SILK 已手工删除的旧丝印，重新生成时不要再加回来
//
// apply_pcb_silk.mjs 会按本文件把丝印写回 EasyEDA。

export const ALIGN_MODES = {
    CENTER_MIDDLE: 5,
    CENTER_BOTTOM: 6,
    CENTER_TOP: 4,
    LEFT_BOTTOM: 3,
    LEFT_MIDDLE: 2,
    LEFT_TOP: 1,
    RIGHT_BOTTOM: 9,
    RIGHT_MIDDLE: 8,
    RIGHT_TOP: 7,
};

export const SILK_TEXTS = [
${textLines.join('\n')}
];

export const DESIGNATORS = {
${designatorLines.join('\n')}
};

export const REMOVED_SILK = [
${removedLines.join('\n')}
];
`;
}

async function main() {
    const current = readBoard(sourceFile);
    const previous = await loadPrevious();
    const removedSilk = mergeRemoved(previous, previous.SILK_TEXTS || [], current.texts);
    writeFileSync(OUT_FILE, render(current, removedSilk));

    console.log(
        `已同步 ${current.texts.length} 条丝印文字、${current.designators.length} 个位号，` +
            `删除清单 ${removedSilk.length} 条 -> ${OUT_FILE}`,
    );
    if (current.designators.length !== PARTS.length) {
        console.log(
            `注意：位号数量为 ${current.designators.length}，与当前设计的 ${PARTS.length} 个器件不一致`,
        );
    }
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
