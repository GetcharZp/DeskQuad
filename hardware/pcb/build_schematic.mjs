// build_schematic.mjs 在 EasyEDA 里生成 DeskQuad 底板的原理图
//
// 流程：清空图页 -> 探测每个器件尺寸 -> 排版 -> 摆放 -> 引脚打网络标签
// 网络连接不画长线，而是给每个引脚拉一小段导线并打网络标签，
// 这样网表正确，图面也不会变成一团毛线。
//
// 用法：node hardware/pcb/build_schematic.mjs

import { readFileSync } from 'node:fs';
import { execute } from './eda.mjs';
import { PARTS, NETS } from './schematic_data.mjs';

// 单页原理图的源文件，重新生成前从这里读取并清掉旧网络标签
const SOURCE_FILE = 'D:/software/LCEDA-Pro/projects/DeskQuad-Carrier-RevC/sch/Schematic1/P3.esch2';

// 图页与工程信息从当前打开工程的 Board 里取，换工程时不用改脚本。
// 如果工程树还没加载完，可以显式传图页 UUID：node build_schematic.mjs <pageUuid>
async function discoverBoard() {
    // 显式传入图页 UUID 时优先使用，方便在一个新页面上重建
    const explicit = process.argv[2];
    if (explicit) {
        return { board: 'explicit', schematicUuid: null, pageUuid: explicit, pcbUuid: null };
    }

    const info = await edaEval(`
        const boards = await eda.dmt_Board.getAllBoardsInfo();
        if (!boards || !boards.length) return null;
        const b = boards[0];
        const page = b.schematic && b.schematic.page && b.schematic.page[0];
        return {
            board: b.name,
            schematicUuid: b.schematic && b.schematic.uuid,
            pageUuid: page && page.uuid,
            pcbUuid: b.pcb && b.pcb.uuid,
        };
    `);
    if (info && info.pageUuid) return info;
    throw new Error('当前工程没有可用的原理图图页，请传入图页 UUID');
}

const PAGE_W = 1170;
const PAGE_H = 825;
const MARGIN = 40;
const GAP = 20;

// 原理图手工排版（单位 10mil，A4 横向 1170×825）。
// 按功能分区放置，右下角留给标题栏（x>850, y<100 不要放器件）。
// 列间距 90 单位，保证相邻器件的引脚引出线和网络标签不会相撞。
// 行间距 80 单位，A4 页面 1170×825，右下角标题栏（x>850, y<100）留空。
const SCHEMATIC_POSITIONS = {
    // 顶部：主控
    'ESP32-S3': [585, 690],

    // 左上：摄像头两组 1x9 排针
    OV2640_A: [80, 475],
    OV2640_B: [155, 475],

    // 右上：电源区，只留 5V 输入端子和 3 颗本地储能（J1 在最左）
    J1: [840, 470],
    C2: [930, 470],
    C1: [1055, 470],

    // 中左：舵机一字排开
    SERVO1: [110, 330],
    SERVO2: [195, 330],
    SERVO3: [280, 330],
    SERVO4: [350, 330],

    // 中部：显示/音频区，INMP441 两组 1x3 排针一上一下
    OLED: [345, 460],
    MAX98357: [450, 465],
    C3: [535, 465],
    INMP441_A: [700, 485],
    INMP441_B: [700, 430],
};

// 原理图分区文字（和用户手动画的分区框对齐）
const SECTION_TEXTS = [
    { x: 190, y: 385, text: '摄像头 DVP' },
    { x: 1020, y: 395, text: '5V 输入 / 储能（外部 DC-DC 模块）' },
    { x: 410, y: 310, text: '舵机 1-4' },
    { x: 525, y: 390, text: '显示 / 音频' },
];

// 重新生成时重建分区框，删掉上一版留下的空框
const SECTION_RECTS = [
    { x: 15, y: 807.5, w: 1135, h: 252.5 }, // ESP32-S3
    { x: 15, y: 550, w: 215, h: 175 }, // 摄像头
    { x: 785, y: 550, w: 360, h: 175 }, // 5V 输入 / 储能（右上）
    { x: 15, y: 370, w: 435, h: 75 }, // 舵机
    { x: 240, y: 550, w: 535, h: 175 }, // 显示/音频（中部）
];

async function edaEval(body) {
    return execute(body);
}

async function resolveParts() {
    const resolved = [];
    for (const part of PARTS) {
        const found = await edaEval(`
            const r = await eda.lib_Device.search(${JSON.stringify(part.lcsc)}, undefined, undefined, undefined, 20, 1);
            const hit = (r || []).find((x) => x.otherProperty && x.otherProperty['Supplier Part'] === ${JSON.stringify(part.lcsc)});
            if (!hit) return null;
            return { uuid: hit.uuid, libraryUuid: hit.libraryUuid, name: hit.name, footprint: hit.footprintName };
        `);
        if (!found) {
            throw new Error(`器件库里找不到 ${part.ref} (${part.lcsc})`);
        }
        resolved.push({ ...part, ...found });
        console.log(`  ${part.ref.padEnd(4)} ${part.lcsc.padEnd(12)} ${found.name}`);
    }
    return resolved;
}

async function cleanNetLabels(pageUuid, sourceFile) {
    await edaEval(`
        await eda.dmt_EditorControl.openDocument(${JSON.stringify(pageUuid)});
        await new Promise((r) => setTimeout(r, 600));
        await eda.sch_Document.save();
        return true;
    `);
    await new Promise((r) => setTimeout(r, 1000));

    let text = '';
    try {
        text = readFileSync(sourceFile, 'utf8');
    } catch {
        return 0;
    }
    const records = text.split('|\n');
    const ids = [];
    for (const record of records) {
        const parts = record.split('||');
        if (parts.length < 2) continue;
        let meta;
        let data;
        try {
            meta = JSON.parse(parts[0]);
            data = JSON.parse(parts[1]);
        } catch {
            continue;
        }
        if (meta?.type === 'ATTR' && meta.id && data?.key === 'NET') ids.push(meta.id);
    }
    const CHUNK = 100;
    for (let i = 0; i < ids.length; i += CHUNK) {
        const chunk = ids.slice(i, i + CHUNK);
        await edaEval(`
            await eda.sch_PrimitiveAttribute.delete(${JSON.stringify(chunk)});
            return true;
        `);
    }
    return ids.length;
}

async function cleanPage() {
    return edaEval(`
        const comps = await eda.sch_PrimitiveComponent.getAll();
        // 图页自带的标题栏/图框对象没有位号，删掉它会把 titleBlockData 清空
        const ids = comps
            .filter((c) => (c.getState_Designator && c.getState_Designator()) || c.designator)
            .map((c) => c.primitiveId || (c.getState_PrimitiveId && c.getState_PrimitiveId()))
            .filter(Boolean);
        const wires = await eda.sch_PrimitiveWire.getAll();
        const wids = wires.map((w) => w.primitiveId).filter(Boolean);
        const texts = await eda.sch_PrimitiveText.getAll();
        const tids = texts.map((t) => t.getState_PrimitiveId()).filter(Boolean);
        if (ids.length) await eda.sch_PrimitiveComponent.delete(ids);
        if (wids.length) await eda.sch_PrimitiveWire.delete(wids);
        if (tids.length) await eda.sch_PrimitiveText.delete(tids);
        return { components: ids.length, wires: wids.length, texts: tids.length };
    `);
}

async function probeSizes(parts, chunkSize = 6) {
    const sizes = [];
    for (let i = 0; i < parts.length; i += chunkSize) {
        const chunk = parts.slice(i, i + chunkSize).map((p) => ({
            ref: p.ref,
            uuid: p.uuid,
            libraryUuid: p.libraryUuid,
        }));
        const out = await edaEval(`
            const parts = ${JSON.stringify(chunk)};
            const out = [];
            for (const p of parts) {
                const c = await eda.sch_PrimitiveComponent.create({ libraryUuid: p.libraryUuid, uuid: p.uuid }, 0, 0, '', 0, false, true, true);
                const id = c.primitiveId || (c.getState_PrimitiveId && c.getState_PrimitiveId());
                const pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(id);
                const xs = pins.map((q) => q.x);
                const ys = pins.map((q) => q.y);
                out.push({
                    ref: p.ref,
                    w: Math.max(...xs) - Math.min(...xs) + 80,
                    h: Math.max(...ys) - Math.min(...ys) + 80,
                    pins: pins.length,
                });
                await eda.sch_PrimitiveComponent.delete([id]);
            }
            return out;
        `);
        sizes.push(...out);
    }
    return sizes;
}

function layout(sizes) {
    const sizeByRef = new Map(sizes.map((s) => [s.ref, s]));
    const positions = new Map();

    // 有手工坐标的按表放
    for (const [ref, [x, y]] of Object.entries(SCHEMATIC_POSITIONS)) {
        positions.set(ref, { x, y });
    }

    // 表格里没有的新器件退回简单行排，避免漏放
    let fallbackX = MARGIN;
    let fallbackY = 180;
    for (const size of sizes) {
        if (positions.has(size.ref)) continue;
        if (fallbackX + size.w > PAGE_W - MARGIN) {
            fallbackX = MARGIN;
            fallbackY -= 120;
        }
        positions.set(size.ref, { x: fallbackX + size.w / 2, y: fallbackY });
        fallbackX += size.w + GAP;
    }
    return positions;
}

async function placeParts(parts, positions, chunkSize = 8) {
    const placed = [];
    for (let i = 0; i < parts.length; i += chunkSize) {
        const chunk = parts.slice(i, i + chunkSize).map((p) => ({
            ref: p.ref,
            value: p.value,
            uuid: p.uuid,
            libraryUuid: p.libraryUuid,
            x: Math.round(positions.get(p.ref).x),
            y: Math.round(positions.get(p.ref).y),
        }));
        const out = await edaEval(`
            const items = ${JSON.stringify(chunk)};
            const result = [];
            for (const it of items) {
                const c = await eda.sch_PrimitiveComponent.create({ libraryUuid: it.libraryUuid, uuid: it.uuid }, it.x, it.y, '', 0, false, true, true);
                const id = c.primitiveId || (c.getState_PrimitiveId && c.getState_PrimitiveId());
                try {
                    await eda.sch_PrimitiveComponent.modify(id, { designator: it.ref });
                } catch (err) {
                    // 组件级改名在部分版本会被自动编号覆盖，下面再改 Designator 属性
                }
                try {
                    const attrs = await eda.sch_PrimitiveAttribute.getAll(id);
                    const d = attrs.find((a) => a.getState_Key && a.getState_Key() === 'Designator');
                    if (d) {
                        await eda.sch_PrimitiveAttribute.modify(d.getState_PrimitiveId(), { value: it.ref });
                    }
                } catch (err) {
                    // 不改位号不影响网表，继续摆放
                }
                result.push({ ref: it.ref, id: id });
            }
            return result;
        `);
        placed.push(...out);
        process.stdout.write(`\r  已摆放 ${placed.length}/${parts.length}`);
    }
    console.log('');
    return placed;
}

// 组件创建后自动编号可能覆盖位号，尤其是最后一批器件。
// 这里逐个核对，把和设计表不一致的位号重新写一遍再确认。
async function ensureDesignators(placed) {
    const items = placed.map((p) => ({ ref: p.ref, id: p.id }));
    const out = await edaEval(`
        const items = ${JSON.stringify(items)};
        const idOf = (c) => c.primitiveId || (c.getState_PrimitiveId && c.getState_PrimitiveId());
        const refOf = (c) => (c.getState_Designator && c.getState_Designator()) || c.designator;
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const comps = await eda.sch_PrimitiveComponent.getAll();
            const byId = new Map(comps.map((c) => [idOf(c), c]));
            let changed = 0;
            for (const it of items) {
                const c = byId.get(it.id);
                if (c && refOf(c) === it.ref) continue;
                try {
                    await eda.sch_PrimitiveComponent.modify(it.id, { designator: it.ref });
                } catch (err) {
                    // 组件级改名失败时继续尝试属性级改名
                }
                try {
                    const attrs = await eda.sch_PrimitiveAttribute.getAll(it.id);
                    const d = attrs.find((a) => a.getState_Key && a.getState_Key() === 'Designator');
                    if (d) {
                        await eda.sch_PrimitiveAttribute.modify(d.getState_PrimitiveId(), { value: it.ref });
                    }
                } catch (err) {
                    // 下一轮再试
                }
                changed += 1;
            }
            if (!changed) break;
            await new Promise((r) => setTimeout(r, 150));
        }
        const comps = await eda.sch_PrimitiveComponent.getAll();
        const byId = new Map(comps.map((c) => [idOf(c), c]));
        return items
            .filter((it) => {
                const c = byId.get(it.id);
                return !c || refOf(c) !== it.ref;
            })
            .map((it) => ({ ref: it.ref, current: byId.get(it.id) && refOf(byId.get(it.id)) }));
    `);
    if (out.length) {
        console.log(`  位号未校正：${out.map((x) => `${x.ref}→${x.current || '缺失'}`).join(', ')}`);
    } else {
        console.log('  位号已全部校正');
    }
}

async function wireParts(placed, chunkSize = 6) {
    let done = 0;
    for (let i = 0; i < placed.length; i += chunkSize) {
        const chunk = placed.slice(i, i + chunkSize).map((p) => ({
            ref: p.ref,
            id: p.id,
            nets: NETS[p.ref] || {},
        }));
        await edaEval(`
            const items = ${JSON.stringify(chunk)};
            let wires = 0;
            for (const it of items) {
                const pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(it.id);
                for (const p of pins) {
                    const net = it.nets[p.pinNumber] || it.nets[p.pinName] || null;
                    if (!net) continue;
                    let dx = 0;
                    let dy = 0;
                    if (p.rotation === 0) dx = 15;
                    else if (p.rotation === 180) dx = -15;
                    else if (p.rotation === 90) dy = 15;
                    else if (p.rotation === 270) dy = -15;
                    else dx = 15;
                    const x2 = p.x + dx;
                    const y2 = p.y + dy;
                    await eda.sch_PrimitiveWire.create([p.x, p.y, x2, y2]);
                    const label = await eda.sch_PrimitiveAttribute.createNetLabel(x2, y2, net);
                    // 左侧引脚（180°）的标签向右扩展会压住符号内的长引脚名，
                    // 改成右对齐让它向左展开；右侧引脚保持左对齐。
                    if (label) {
                        const lid = label.primitiveId || (label.getState_PrimitiveId && label.getState_PrimitiveId());
                        if (lid) {
                            const alignMode = p.rotation === 180 ? 9 : 3;
                            try {
                                await eda.sch_PrimitiveAttribute.modify(lid, { alignMode, fontSize: 6 });
                            } catch (err) {
                                // 个别版本不支持改标签对齐，忽略
                            }
                        }
                    }
                    wires += 1;
                }
            }
            return wires;
        `);
        done += chunk.length;
        process.stdout.write(`\r  已连线 ${done}/${placed.length}`);
    }
    console.log('');
}

// 当前器件库的两个符号有“画布外引脚”：
//   - DevKitC-1 把 RST、GPIO3、GPIO29/30、GPIO31-34、TX/RX 放在 y<0 的位置；
//   - MAX98357 把 NC 的 3/4 脚放在 y<0 的位置。
// 这会把 PNG/PDF 的导出范围拉高一倍，也会在页面外留下 NC 标记。
// 这里把引脚挪回符号旁边的正常列，并恢复 Pin Name/Number 的显示。
async function repairSymbolPins(placed) {
    const esp = placed.find((p) => p.ref === 'ESP32-S3');
    const amp = placed.find((p) => p.ref === 'MAX98357');
    const ov = placed.find((p) => p.ref === 'OV2640');
    if (!esp && !amp && !ov) return;

    await edaEval(`
        const targets = [
            { id: ${JSON.stringify(esp?.id || null)}, kind: 'esp' },
            { id: ${JSON.stringify(amp?.id || null)}, kind: 'amp' },
            { id: ${JSON.stringify(ov?.id || null)}, kind: 'ov' },
        ];
        for (const target of targets) {
            if (!target.id) continue;
            const comps = await eda.sch_PrimitiveComponent.getAll();
            const comp = comps.find((c) => c.primitiveId === target.id);
            if (!comp) continue;
            const pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(target.id);

            if (target.kind === 'esp') {
                // 旧 DevKitC-1 符号有画布外引脚才需要重排；新 N16R8 模块符号如果
                // 引脚都在画布内，就保持库里的原始布局。
                const offPage = pins.some((pin) => pin.y < 0 || pin.y > 825);
                if (offPage) {
                    // 左侧 1-22、右侧 23-44；每脚间距 10，和符号原来的排布一致
                    for (const pin of pins) {
                        const n = Number(pin.pinNumber);
                        if (!Number.isFinite(n)) continue;
                        const left = n <= 22;
                        const x = comp.x + (left ? -440 : 420);
                        const y = left ? comp.y + 100 - (n - 1) * 10 : comp.y - 110 + (n - 23) * 10;
                        if (Math.abs(pin.x - x) > 0.01 || Math.abs(pin.y - y) > 0.01) {
                            await eda.sch_PrimitivePin.modify(pin.primitiveId, { x, y });
                        }
                    }
                }
            } else if (target.kind === 'ov') {
                // 2x9 排针符号也有画布外引脚；按 1-9 左列、10-18 右列重排，
                // 保证 PCLK（15）等已连接引脚在画布内，网络标签才能挂上。
                const offPage = pins.some((pin) => pin.y < 0 || pin.y > 825);
                if (offPage) {
                    for (const pin of pins) {
                        const n = Number(pin.pinNumber);
                        if (!Number.isFinite(n)) continue;
                        const left = n <= 9;
                        const x = comp.x + (left ? -40 : 40);
                        const y = comp.y + 40 - (left ? n - 1 : n - 10) * 10;
                        await eda.sch_PrimitivePin.modify(pin.primitiveId, {
                            x,
                            y,
                            rotation: left ? 180 : 0,
                        });
                    }
                }
            } else {
                // MAX98357 的 3/4 脚是 NC，移到符号下方，隐藏名称和编号
                let index = 0;
                for (const pin of pins) {
                    if (pin.pinNumber !== '3' && pin.pinNumber !== '4') continue;
                    await eda.sch_PrimitivePin.modify(pin.primitiveId, {
                        x: comp.x,
                        y: comp.y - 25 - index * 10,
                        rotation: 270,
                        noConnected: false,
                    });
                    index += 1;
                }
            }

            const attrs = await eda.sch_PrimitiveAttribute.getAll();
            const pinIds = new Set(pins.map((p) => p.primitiveId));
            for (const attr of attrs) {
                if (!pinIds.has(attr.parentPrimitiveId)) continue;
                const offPageAttr =
                    (typeof attr.y === 'number' && (attr.y < 0 || attr.y > 825)) ||
                    (typeof attr.x === 'number' && (attr.x < 0 || attr.x > 1170));
                if (target.kind === 'esp' || target.kind === 'ov') {
                    if (offPageAttr) {
                        // 引脚已挪回画布内，但库符号里没跟着移动的属性直接隐藏，
                        // 否则导出的 PNG/PDF 会被这些画布外文字拉高
                        await eda.sch_PrimitiveAttribute.modify(attr.primitiveId, {
                            valueVisible: false,
                            keyVisible: false,
                        });
                    } else if (attr.key === 'Pin Name' || attr.key === 'Pin Number') {
                        await eda.sch_PrimitiveAttribute.modify(attr.primitiveId, {
                            valueVisible: true,
                            keyVisible: false,
                        });
                    } else if (attr.key === 'Pin Type') {
                        await eda.sch_PrimitiveAttribute.modify(attr.primitiveId, {
                            valueVisible: false,
                            keyVisible: false,
                        });
                    }
                } else {
                    await eda.sch_PrimitiveAttribute.modify(attr.primitiveId, {
                        valueVisible: false,
                        keyVisible: false,
                    });
                }
            }
        }

        // 库符号里的画布外 Pin Name/Number 不一定是实例引脚的子节点，
        // 统一隐藏（跳过 NET 标签和标题栏，标题栏字段在 y≈-13）。
        const allAttrs = await eda.sch_PrimitiveAttribute.getAll();
        for (const attr of allAttrs) {
            if (attr.key === 'NET') continue;
            const off =
                (typeof attr.y === 'number' && (attr.y < -50 || attr.y > 900)) ||
                (typeof attr.x === 'number' && (attr.x < -50 || attr.x > 1250));
            if (!off) continue;
            await eda.sch_PrimitiveAttribute.modify(attr.primitiveId, {
                valueVisible: false,
                keyVisible: false,
            });
        }
    `);
}

async function markNoConnects(placed) {
    const items = placed.map((p) => ({ ref: p.ref, id: p.id, nets: NETS[p.ref] || {} }));
    await edaEval(`
        const items = ${JSON.stringify(items)};
        let count = 0;
        for (const it of items) {
            const pins = await eda.sch_PrimitiveComponent.getAllPinsByPrimitiveId(it.id);
            for (const p of pins) {
                const net = it.nets[p.pinNumber] || it.nets[p.pinName] || null;
                if (net) continue;
                const pid = p.primitiveId || (p.getState_PrimitiveId && p.getState_PrimitiveId());
                if (!pid) continue;
                try {
                    await eda.sch_PrimitivePin.modify(pid, { noConnected: true });
                    count += 1;
                } catch (err) {
                    // 有的引脚可能不允许改 NC 标记
                }
            }
        }
        return count;
    `);
}

async function setTitleBlock(pageUuid, sourceFile) {
    try {
        await edaEval(`
            await eda.dmt_EditorControl.openDocument(${JSON.stringify(pageUuid)});
            await new Promise((r) => setTimeout(r, 700));
            await eda.sch_Document.save();
            return true;
        `);
        await new Promise((r) => setTimeout(r, 800));

        const text = readFileSync(sourceFile, 'utf8');
        const records = text.split('\n');
        let pageParent = null;
        for (const line of records) {
            if (!line.includes('||')) continue;
            const i = line.indexOf('||');
            let meta;
            let data;
            try {
                meta = JSON.parse(line.slice(0, i));
                data = JSON.parse(line.slice(i + 2).replace(/\|\s*$/, ''));
            } catch {
                continue;
            }
            // 页面级标题栏的 parentId 不是元件/符号的 pid*，模板项的 parentId 以 pid 开头
            if (
                meta.type === 'ATTR' &&
                (data.key === 'Drawed' || data.key === 'Reviewed' || data.key === 'Version') &&
                data.parentId &&
                !String(data.parentId).startsWith('pid')
            ) {
                pageParent = data.parentId;
                break;
            }
        }
        if (!pageParent) return;

        const fields = {};
        for (const line of records) {
            if (!line.includes('||')) continue;
            const i = line.indexOf('||');
            let meta;
            let data;
            try {
                meta = JSON.parse(line.slice(0, i));
                data = JSON.parse(line.slice(i + 2).replace(/\|\s*$/, ''));
            } catch {
                continue;
            }
            if (
                meta.type === 'ATTR' &&
                data.parentId === pageParent &&
                (data.key === 'Drawed' || data.key === 'Reviewed' || data.key === 'Version')
            ) {
                fields[data.key] = meta.id;
            }
        }

        const ids = [];
        if (fields.Drawed) ids.push({ id: fields.Drawed, value: 'GetcharZp' });
        if (fields.Reviewed) ids.push({ id: fields.Reviewed, value: 'GetcharZp' });
        if (fields.Version) ids.push({ id: fields.Version, value: '1.2' });
        await edaEval(`
            const items = ${JSON.stringify(ids)};
            for (const it of items) {
                await eda.sch_PrimitiveAttribute.modify(it.id, { value: it.value });
            }
            await eda.sch_Document.save();
            return true;
        `);
        console.log('  标题栏：审阅 GetcharZp，版本 1.2');
    } catch (err) {
        console.log(`  标题栏更新失败：${err.message}`);
    }
}

async function main() {
    console.log('1/6 打开原理图图页');
    const board = await discoverBoard();
    console.log(`  工程板卡 ${board.board}，图页 ${board.pageUuid}`);
    const titleKeys = async () => {
        try {
            return await edaEval(`
                const p = await eda.dmt_Schematic.getSchematicPageInfo(${JSON.stringify(board.pageUuid)});
                return Object.keys(p.titleBlockData || {}).length;
            `);
        } catch {
            return 'ERR';
        }
    };
    await edaEval(`
        await eda.dmt_EditorControl.openDocument(${JSON.stringify(board.pageUuid)});
        await new Promise((r) => setTimeout(r, 800));
        const doc = await eda.dmt_SelectControl.getCurrentDocumentInfo();
        return doc ? doc.documentType : null;
    `);
    console.log(`  标题栏字段（打开后）：${await titleKeys()}`);

    console.log('2/6 解析器件料号');
    const parts = await resolveParts();

    console.log('3/6 清空图页');
    const removedLabels = await cleanNetLabels(board.pageUuid, SOURCE_FILE);
    console.log(`  清理网络标签 ${removedLabels} 个`);
    const cleaned = await cleanPage();
    console.log(`  删除元件 ${cleaned.components} 个，导线 ${cleaned.wires} 根，文字 ${cleaned.texts} 个`);
    console.log(`  标题栏字段（清空后）：${await titleKeys()}`);

    console.log('4/6 排版并摆放');
    const unknown = parts.filter((p) => !SCHEMATIC_POSITIONS[p.ref]);
    const sizes = unknown.length ? await probeSizes(unknown) : [];
    const positions = layout(sizes);
    const placed = await placeParts(parts, positions);
    await ensureDesignators(placed);
    console.log(`  标题栏字段（摆放后）：${await titleKeys()}`);

    console.log('5/6 打网络标签');
    await wireParts(placed);
    await markNoConnects(placed);
    // 旧 DevKitC-1 / MAX98357 符号有画布外引脚，连线后统一挪回画布内
    await repairSymbolPins(placed);
    console.log(`  标题栏字段（连线后）：${await titleKeys()}`);

    console.log('6/6 分区文字、标题栏、连接器名称');
    await edaEval(`
        // 分区框：先删掉上一版的所有框，再按当前布局重画
        const rects = ${JSON.stringify(SECTION_RECTS)};
        const existing = await eda.sch_PrimitiveRectangle.getAll();
        const ids = existing.map((e) => e.getState_PrimitiveId()).filter(Boolean);
        if (ids.length) await eda.sch_PrimitiveRectangle.delete(ids);
        for (const r of rects) {
            await eda.sch_PrimitiveRectangle.create(r.x, r.y, r.w, r.h, 0, 0, '#000000', null, 1);
        }

        // 分区文字
        const sections = ${JSON.stringify(SECTION_TEXTS)};
        for (const s of sections) {
            await eda.sch_PrimitiveText.create(s.x, s.y, s.text, 0, null, null, 14, true, false, false, 5);
        }

        // 连接器只显示位号，不显示很长的器件名
        const refs = ['J1', 'SERVO1', 'SERVO2', 'SERVO3', 'SERVO4', 'OLED', 'INMP441_A', 'INMP441_B', 'MAX98357', 'OV2640_A', 'OV2640_B', 'ESP32-S3'];
        const comps = await eda.sch_PrimitiveComponent.getAll();
        for (const ref of refs) {
            const c = comps.find((x) => (x.getState_Designator?.() || x.designator) === ref);
            if (!c) continue;
            const pid = c.primitiveId || (c.getState_PrimitiveId && c.getState_PrimitiveId());
            if (!pid) continue;
            let attrs = [];
            try {
                attrs = (await eda.sch_PrimitiveAttribute.getAll(pid)) || [];
            } catch (err) {
                continue;
            }
            const name = attrs.find((a) => a.getState_Key && a.getState_Key() === 'Name');
            if (name) {
                try {
                    await eda.sch_PrimitiveAttribute.modify(name.getState_PrimitiveId(), { valueVisible: false });
                } catch (err) {
                    // 个别器件属性可能只读，忽略
                }
            }
        }

        // 标题栏不在这里改：部分 EDA 版本在生成内容后调用
        // modifySchematicPageTitleBlock 会把 titleBlockData 清空。
        // 建页后单独执行 set_schematic_title.mjs，见 pcb/README.md。
        return true;
    `);

    console.log(`  标题栏字段（分区文字后）：${await titleKeys()}`);

    await setTitleBlock(board.pageUuid, SOURCE_FILE);

    // 提交到工程文件，避免后续切页/删页时丢失刚生成的内容
    try {
        await edaEval('return await eda.sch_Document.save();');
    } catch (err) {
        console.log(`  保存原理图失败：${err.message}`);
    }

    console.log('\n原理图生成完成。');
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
