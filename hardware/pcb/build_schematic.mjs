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

    // 左侧摄像头框（图框 x=15–230, y=375–550）
    OV2640: [120, 465],

    // 储能框（图框 x=235–1150, y=445–550）：上排 100µF/100nF，下排 5V 储能与采样
    C8: [280, 520],
    C9: [375, 520],
    C10: [475, 520],
    C11: [570, 520],
    C12: [670, 520],
    C13: [770, 520],
    C14: [870, 520],
    C15: [970, 520],
    C16: [1070, 520],
    C17: [280, 470],
    C18: [390, 470],
    C22: [510, 470],
    C23: [630, 470],
    R3: [750, 470],
    R4: [870, 470],
    C6: [990, 470],

    // 去耦/上下拉/反馈框（图框 x=235–1150, y=375–440）
    R2: [290, 405],
    FB1: [420, 407],
    C19: [570, 407],
    C20: [720, 407],
    R7: [870, 407],
    R8: [1020, 407],

    // 电源框（图框 x=15–1150, y=275–370）：U2 两侧留出网络标签的空间
    J1: [250, 345],
    F1: [324, 345],
    J2: [398, 345],
    U2: [520, 345],
    L1: [680, 345],
    C1: [760, 345],
    C2: [840, 345],
    C3: [920, 345],
    C4: [1000, 345],
    C5: [1080, 345],

    // 反馈、VCC 去耦和新的控制网络放在电源框第二排
    C21: [250, 310],
    R1: [360, 310],
    R9: [470, 310],
    R10: [580, 310],
    D1: [690, 310],
    R11: [800, 310],
    C24: [910, 310],

    // 舵机框（图框 x=15–450, y=195–270）
    SERVO1: [110, 230],
    SERVO2: [195, 230],
    SERVO3: [280, 230],
    SERVO4: [350, 230],

    // 显示/音频框（图框 x=15–450, y=15–190）
    OLED: [120, 100],
    MAX98357: [225, 105],
    INMP441: [350, 100],
};

// 原理图分区文字（和用户手动画的分区框对齐）
const SECTION_TEXTS = [
    { x: 190, y: 385, text: '摄像头 DVP' },
    { x: 850, y: 542, text: '舵机储能 / 音频显示去耦' },
    { x: 900, y: 432, text: '去耦 / 上下拉 / 反馈' },
    { x: 740, y: 282, text: '电源输入 / 5V 降压 / 反馈 / 电池采样' },
    { x: 410, y: 210, text: '舵机 1-4' },
    { x: 300, y: 30, text: '显示 / 音频' },
];

// 用户手动画的分区框；重新生成时保留，新页面上则自动补画
const SECTION_RECTS = [
    { x: 15, y: 807.5, w: 1135, h: 252.5 }, // ESP32-S3
    { x: 235, y: 550, w: 915, h: 105 }, // 舵机储能
    { x: 235, y: 440, w: 915, h: 65 }, // 去耦/上下拉/反馈
    { x: 15, y: 550, w: 215, h: 175 }, // 摄像头
    { x: 15, y: 370, w: 1135, h: 95 }, // 电源输入/降压
    { x: 15, y: 270, w: 435, h: 75 }, // 舵机
    { x: 15, y: 190, w: 435, h: 175 }, // 显示/音频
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
        if (fields.Version) ids.push({ id: fields.Version, value: '1.1' });
        await edaEval(`
            const items = ${JSON.stringify(ids)};
            for (const it of items) {
                await eda.sch_PrimitiveAttribute.modify(it.id, { value: it.value });
            }
            await eda.sch_Document.save();
            return true;
        `);
        console.log('  标题栏：审阅 GetcharZp，版本 1.1');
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
    console.log(`  标题栏字段（连线后）：${await titleKeys()}`);

    console.log('6/6 分区文字、标题栏、连接器名称');
    await edaEval(`
        // 分区框：用户在 EasyEDA 里手动画的框保留，新页面上自动补画
        const rects = ${JSON.stringify(SECTION_RECTS)};
        const existing = await eda.sch_PrimitiveRectangle.getAll();
        const sameRect = (e, r) => {
            const x = e.getState_TopLeftX && e.getState_TopLeftX();
            const y = e.getState_TopLeftY && e.getState_TopLeftY();
            const w = e.getState_Width && e.getState_Width();
            const h = e.getState_Height && e.getState_Height();
            return Math.abs(x - r.x) < 1 && Math.abs(y - r.y) < 1 && Math.abs(w - r.w) < 1 && Math.abs(h - r.h) < 1;
        };
        for (const r of rects) {
            if (existing.some((e) => sameRect(e, r))) continue;
            await eda.sch_PrimitiveRectangle.create(r.x, r.y, r.w, r.h, 0, 0, '#000000', null, 1);
        }

        // 分区文字
        const sections = ${JSON.stringify(SECTION_TEXTS)};
        for (const s of sections) {
            await eda.sch_PrimitiveText.create(s.x, s.y, s.text, 0, null, null, 14, true, false, false, 5);
        }

        // 连接器只显示位号，不显示很长的器件名
        const refs = ['J1', 'J2', 'SERVO1', 'SERVO2', 'SERVO3', 'SERVO4', 'OLED', 'INMP441', 'MAX98357', 'OV2640', 'ESP32-S3', 'D1', 'U2'];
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
