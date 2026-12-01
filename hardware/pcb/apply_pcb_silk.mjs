// apply_pcb_silk.mjs 把 pcb_silk.mjs 里的丝印布局写回 EasyEDA 的当前 PCB
//
// 用法：node hardware/pcb/apply_pcb_silk.mjs [--dry-run]
// 前提：EasyEDA 已加载 run-api-gateway.eext，桥接服务已启动。
// --dry-run 只比对当前 PCB 和 pcb_silk.mjs，不修改、不保存。
//
// 脚本做三件事：
//   1. 按 SILK_TEXTS 创建或校正板级丝印文字
//   2. 按 REMOVED_SILK 删掉旧位置上的丝印，避免重新生成时又加回来
//   3. 按 DESIGNATORS 恢复器件位号文字的位置、旋转和字号

import { execute } from './eda.mjs';
import { ALIGN_MODES, SILK_TEXTS, DESIGNATORS, REMOVED_SILK } from './pcb_silk.mjs';

const PCB_UUID_FALLBACK = 'bf6c2a1b0c85b1a2';
const MM = 39.3700787; // 1mm = 39.3700787mil
const MATCH_TOLERANCE = 0.3; // 允许 0.3mm 的位置误差，用来识别同一段文字
const DRY_RUN = process.argv.includes('--dry-run');

const toMil = (mm) => Math.round(mm * MM * 1000) / 1000;
const withAlign = (item) => ({
    ...item,
    x: toMil(item.x),
    y: toMil(item.y),
    alignMode: ALIGN_MODES[item.align],
});

const silkTexts = SILK_TEXTS.map(withAlign);
const removedSilk = REMOVED_SILK.map(withAlign);
const designators = Object.entries(DESIGNATORS).map(([ref, item]) => ({ ref, ...withAlign(item) }));

async function main() {
    const result = await execute(`
        const boards = await eda.dmt_Board.getAllBoardsInfo();
        const board = boards && boards[0];
        const pcbUuid = (board && board.pcb && board.pcb.uuid) || ${JSON.stringify(PCB_UUID_FALLBACK)};
        await eda.dmt_EditorControl.openDocument(pcbUuid);
        await new Promise((r) => setTimeout(r, 1200));

        const tolerance = ${MATCH_TOLERANCE} * ${MM};
        const dryRun = ${DRY_RUN};
        const silkTexts = ${JSON.stringify(silkTexts)};
        const removedSilk = ${JSON.stringify(removedSilk)};
        const designators = ${JSON.stringify(designators)};

        const all = await eda.pcb_PrimitiveString.getAll();
        const strings = all.map((s) => ({
            primitive: s,
            id: s.getState_PrimitiveId(),
            layer: s.getState_Layer(),
            text: s.getState_Text(),
            x: s.getState_X(),
            y: s.getState_Y(),
        }));

        const used = new Set();
        let created = 0;
        let adjusted = 0;
        let deleted = 0;

        for (const target of silkTexts) {
            let nearest = null;
            let nearestDistance = Infinity;
            for (const item of strings) {
                if (used.has(item.id)) continue;
                if (item.layer !== target.layer || item.text !== target.text) continue;
                const distance = Math.hypot(item.x - target.x, item.y - target.y);
                if (distance < nearestDistance) {
                    nearestDistance = distance;
                    nearest = item;
                }
            }
            if (nearest && nearestDistance <= tolerance) {
                used.add(nearest.id);
                if (!dryRun) {
                    await eda.pcb_PrimitiveString.modify(nearest.id, {
                        x: target.x,
                        y: target.y,
                        fontFamily: target.fontFamily,
                        fontSize: target.fontSize,
                        lineWidth: target.lineWidth,
                        alignMode: target.alignMode,
                        rotation: target.rotation,
                        mirror: target.mirror,
                    });
                }
                adjusted += 1;
            } else {
                if (!dryRun) {
                    await eda.pcb_PrimitiveString.create(
                        target.layer,
                        target.x,
                        target.y,
                        target.text,
                        target.fontFamily,
                        target.fontSize,
                        target.lineWidth,
                        target.alignMode,
                        target.rotation,
                        false,
                        0,
                        target.mirror,
                        false,
                    );
                }
                created += 1;
            }
        }

        // 删除清单只按“文字 + 层 + 位置”精确匹配，避免误删同名的其它标记
        for (const target of removedSilk) {
            for (const item of strings) {
                if (used.has(item.id)) continue;
                if (item.layer !== target.layer || item.text !== target.text) continue;
                if (Math.hypot(item.x - target.x, item.y - target.y) > tolerance) continue;
                if (!dryRun) await eda.pcb_PrimitiveString.delete([item.id]);
                used.add(item.id);
                deleted += 1;
                break;
            }
        }

        const components = await eda.pcb_PrimitiveComponent.getAll();
        const byRef = new Map();
        for (const component of components) {
            const attrs = await eda.pcb_PrimitiveAttribute.getAll(component.getState_PrimitiveId());
            const designator = attrs.find((a) => a.getState_Key() === 'Designator');
            if (designator) byRef.set(component.getState_Designator(), designator);
        }

        let moved = 0;
        let different = 0;
        const missing = [];
        for (const target of designators) {
            const designator = byRef.get(target.ref);
            if (!designator) {
                missing.push(target.ref);
                continue;
            }
            if (
                Math.abs(designator.getState_X() - target.x) > 0.005 ||
                Math.abs(designator.getState_Y() - target.y) > 0.005 ||
                Math.abs(designator.getState_Rotation() - target.rotation) > 1e-6 ||
                designator.getState_FontSize() !== target.fontSize ||
                designator.getState_LineWidth() !== target.lineWidth ||
                designator.getState_AlignMode() !== target.alignMode ||
                designator.getState_ValueVisible() !== target.visible ||
                designator.getState_Mirror() !== target.mirror
            ) {
                different += 1;
            }
            if (!dryRun) {
                await eda.pcb_PrimitiveAttribute.modify(designator.getState_PrimitiveId(), {
                    x: target.x,
                    y: target.y,
                    rotation: target.rotation,
                    fontSize: target.fontSize,
                    lineWidth: target.lineWidth,
                    alignMode: target.alignMode,
                    valueVisible: target.visible,
                    mirror: target.mirror,
                    layer: 3,
                });
            }
            moved += 1;
        }

        if (!dryRun) await eda.pcb_Document.save();
        return { dryRun, created, adjusted, deleted, moved, different, missing };
    `);

    console.log(JSON.stringify(result, null, 2));
    if (result?.missing?.length) {
        console.log(`PCB 中找不到这些器件的位号：${result.missing.join(', ')}`);
    }
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
