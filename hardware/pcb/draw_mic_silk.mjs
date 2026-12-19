// draw_mic_silk.mjs 在 PCB 顶层丝印画出 INMP441 圆形模块的外形和麦克风图标
//
// 模块以两组 1x3 排针（中心距 7.62mm）直插，相对实物丝印方向旋转 180°：
// 下排 A 左→右 L/R(GND)、WS、SCK(BCLK)，上排 B 左→右 GND、VDD(3V3)、SD。
// 外形画成直径 12.6mm 的圆，上下各一个半圆缺口；麦克风图标放在两排之间
// 靠右（ESP32 一侧），和模块上印刷的图标对齐，用来确认插装方向。
//
// 同时把 INMP441_A/B 的位号和 1 脚标记挪到圆圈外侧，避免被模块盖住或压到
// ESP32 天线丝印。脚本可重复运行：会先删掉圆圈范围内的旧顶层丝印折线。
//
// 用法：node hardware/pcb/draw_mic_silk.mjs

import { pathToFileURL } from 'node:url';
import { execute } from './eda.mjs';

// 生成在 EasyEDA 里执行的代码；坐标单位是 mil，板子左下角为原点
export function buildCode() {
    return `
        const p = await eda.dmt_Project.getCurrentProjectInfo();
        const board = p.data.find((x) => x.itemType === 'Board');
        const tabId = await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
        if (eda.dmt_EditorControl.waitForDocumentReady) await eda.dmt_EditorControl.waitForDocumentReady(tabId);
        const MM = 39.3700787;
        const r3 = (v) => Math.round(v * 1000) / 1000;
        const toMil = (mm) => r3(mm * MM);
        const CX = 766;
        const CY = 2362;
        const D2R = Math.PI / 180;

        const BOX = { x0: 12.5 * MM, x1: 26.5 * MM, y0: 53.0 * MM, y1: 67.0 * MM };
        const oldPolys = await eda.pcb_PrimitivePolyline.getAll();
        const oldIds = [];
        for (const pl of oldPolys) {
            if (pl.getState_Layer() !== 3) continue;
            const src = pl.getState_Polygon().getSource();
            const nums = [];
            for (let i = 0; i < src.length; i++) {
                if (typeof src[i] === 'number' && typeof src[i + 1] === 'number') {
                    nums.push([src[i], src[i + 1]]);
                    i++;
                }
            }
            if (nums.length && nums.every(([x, y]) => x >= BOX.x0 && x <= BOX.x1 && y >= BOX.y0 && y <= BOX.y1)) {
                oldIds.push(pl.getState_PrimitiveId());
            }
        }
        if (oldIds.length) await eda.pcb_PrimitivePolyline.delete(oldIds);

        const arc = (cx, cy, r, a0, a1, step) => {
            const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step));
            const pts = [];
            for (let i = 0; i <= n; i++) {
                const a = (a0 + ((a1 - a0) * i) / n) * D2R;
                pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
            }
            return pts;
        };
        const createPoly = async (pts, width, closed) => {
            const use = closed && pts.length > 1 ? [...pts, pts[0]] : pts;
            const path = [r3(use[0][0]), r3(use[0][1]), 'L'];
            for (let i = 1; i < use.length; i++) path.push(r3(use[i][0]), r3(use[i][1]));
            const poly = eda.pcb_MathPolygon.createPolygon(path);
            const pl = await eda.pcb_PrimitivePolyline.create('', 3, poly, width, false);
            return pl && pl.getState_PrimitiveId && pl.getState_PrimitiveId();
        };

        const created = [];

        // 1. 模块外形：Ø12.6mm 圆，上下居中各一个内凹半圆缺口
        const R = 6.3 * MM;
        const Rn = 1.1 * MM;
        const Hn = 6.6 * MM;
        const yi = (R * R + Hn * Hn - Rn * Rn) / (2 * Hn);
        const xi = Math.sqrt(R * R - yi * yi);
        const aOuter = Math.atan2(yi, xi) / D2R;
        const aTopLeft = 180 - aOuter;
        const aBotLeft = 180 + aOuter;
        const aBotRight = 360 - aOuter;
        const aTopRight = aOuter;
        const aTopNotchRight = Math.atan2(yi - Hn, xi) / D2R;
        const aTopNotchLeft = Math.atan2(yi - Hn, -xi) / D2R;
        const aBotNotchLeft = Math.atan2(Hn - yi, -xi) / D2R;
        const aBotNotchRight = Math.atan2(Hn - yi, xi) / D2R;

        const outline = [];
        outline.push(...arc(CX, CY, R, aTopLeft, aBotLeft, 2));
        outline.push(...arc(CX, CY - Hn, Rn, aBotNotchLeft, aBotNotchRight, 3).slice(1));
        outline.push(...arc(CX, CY, R, aBotRight, aTopRight + 360, 2).slice(1));
        outline.push(...arc(CX, CY + Hn, Rn, aTopNotchRight, aTopNotchLeft, 3).slice(1));
        created.push({ name: 'outline', id: await createPoly(outline, 8, true) });

        // 2. 麦克风图标：模块旋转 180° 后图标在两排之间偏右，底座朝右
        const I = (mm) => mm * MM;
        const ic = (x, y) => [CX + I(x), CY + I(y)];

        // 2.1 胶囊形话筒头
        const capCx = 2.892;
        const capHw = 1.125;
        const capHh = 0.553;
        const capStraight = capHw - capHh;
        const rightArc = arc(0, 0, capHh, 90, -90, 15).map(([x, y]) => [capCx + capStraight + x, y]);
        const leftArc = arc(0, 0, capHh, -90, -270, 15).map(([x, y]) => [capCx - capStraight + x, y]);
        const capsule = [...rightArc, ...leftArc];
        created.push({ name: 'capsule', id: await createPoly(capsule.map(([x, y]) => ic(x, y)), 8, true) });

        // 2.2 托架圆弧：包住话筒头右侧，开口朝左
        const cradle = arc(3.581, 0, 0.9, -114, 114, 4).map(([x, y]) => ic(x, y));
        created.push({ name: 'cradle', id: await createPoly(cradle, 8, false) });

        // 2.3 竖杆与底座（在图标最右侧）
        created.push({ name: 'stem', id: await createPoly([ic(4.481, 0), ic(4.932, 0)], 10, false) });
        created.push({ name: 'base', id: await createPoly([ic(4.932, -0.44), ic(4.932, 0.44)], 10, false) });

        // 3. 位号和 1 脚标记挪到圆圈外侧
        const moved = [];
        const moveString = async (oldX, oldY, x, y, note) => {
            const all = await eda.pcb_PrimitiveString.getAll();
            let best = null;
            let bestDist = Infinity;
            for (const s of all) {
                if (s.getState_Layer() !== 3 || s.getState_Text() !== '1') continue;
                const d = Math.hypot(s.getState_X() - oldX * MM, s.getState_Y() - oldY * MM);
                if (d < bestDist) {
                    bestDist = d;
                    best = s;
                }
            }
            if (!best || bestDist > 150) {
                moved.push({ kind: 'string', note, err: '找不到原位置的 1 脚标记' });
                return;
            }
            try {
                await eda.pcb_PrimitiveString.modify(best.getState_PrimitiveId(), { x, y });
                moved.push({ kind: 'string', note, ok: true });
            } catch (e) {
                moved.push({ kind: 'string', note, err: String((e && e.message) || e) });
            }
        };
        const moveDesignator = async (ref, x, y) => {
            const comps = await eda.pcb_PrimitiveComponent.getAll();
            const comp = comps.find((c) => c.getState_Designator() === ref);
            if (!comp) {
                moved.push({ kind: 'designator', ref, err: '找不到器件' });
                return;
            }
            const attrs = await eda.pcb_PrimitiveAttribute.getAll(comp.getState_PrimitiveId());
            const d = attrs.find((a) => a.getState_Key() === 'Designator');
            if (!d) {
                moved.push({ kind: 'designator', ref, err: '找不到位号属性' });
                return;
            }
            try {
                await eda.pcb_PrimitiveAttribute.modify(d.getState_PrimitiveId(), { x, y });
                moved.push({ kind: 'designator', ref, ok: true });
            } catch (e) {
                moved.push({ kind: 'designator', ref, err: String((e && e.message) || e) });
            }
        };
        await moveString(14.91, 57.3, toMil(14.5), toMil(54.2), 'INMP441_A 1 脚标记');
        await moveString(14.91, 64.81, toMil(14.5), toMil(65.9), 'INMP441_B 1 脚标记');
        await moveDesignator('INMP441_A', toMil(16.0), toMil(52.0));
        await moveDesignator('INMP441_B', toMil(16.0), toMil(67.2));

        await eda.pcb_Document.save();
        return { deleted: oldIds, created, moved };
    `;
}

async function main() {
    const result = await execute(buildCode());
    console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    });
}
