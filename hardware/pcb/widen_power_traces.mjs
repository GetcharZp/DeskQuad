// widen_power_traces.mjs 把 5V/GND 走线统一到 35mil（放不下的退回下一档）
//
// 30-35mil 对 1oz 铜、3A 负载已经够用；之前加宽到 60mil 视觉上太粗，
// 而且同一回路里还有 10-25mil 的细段，粗细不一致。这里做两步：
//   1. 所有 5V/GND 线 >35mil 的缩到 35mil（缩短不引入间距错误）
//   2. 所有 <35mil 的按长度从长到短尝试 35/30/25/20/15/12mil，
//      每改一段复检 DRC，放不下就试下一档，都不行再退回原宽
// 3V3 和信号线不动（3V3 最大已经是 35mil，信号线保持 10mil）。
//
// 用法：node hardware/pcb/widen_power_traces.mjs

import { execute } from './eda.mjs';

// 导出原理图 PNG/PDF 后当前文档可能停在原理图，先切回 PCB 再操作
await execute(`
    const boards = await eda.dmt_Board.getAllBoardsInfo();
    const pcbUuid = boards && boards[0] && boards[0].pcb && boards[0].pcb.uuid;
    if (!pcbUuid) throw new Error('当前工程没有 PCB');
    await eda.dmt_EditorControl.openDocument(pcbUuid);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return true;
`);

const result = await execute(`
    const TARGET = 35;
    const lines = await eda.pcb_PrimitiveLine.getAll();
    const powerLines = lines.filter((line) => {
        if (![1, 2].includes(line.getState_Layer())) return false;
        const net = line.getState_Net();
        return net === '5V' || net === 'GND';
    });

    const drcTotal = async () => {
        const report = await eda.pcb_Drc.check(true, false, true);
        let total = 0;
        const walk = (node) => {
            if (!Array.isArray(node)) return;
            for (const item of node) {
                if (item && item.errorType) total += 1;
                else walk(item.list || []);
            }
        };
        walk(report);
        return total;
    };

    const initialDrc = await drcTotal();
    if (initialDrc !== 0) {
        return { initialDrc, narrowed: 0, candidates: 0, kept: 0, reverted: 0, finalDrc: initialDrc };
    }

    // 第一步：>35mil 的缩到 35mil
    let narrowed = 0;
    for (const line of powerLines) {
        const width = line.getState_LineWidth();
        if (width > TARGET + 0.01) {
            await eda.pcb_PrimitiveLine.modify(line.getState_PrimitiveId(), { lineWidth: TARGET });
            narrowed += 1;
        }
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    const afterNarrowDrc = await drcTotal();
    if (afterNarrowDrc !== 0) {
        await eda.pcb_Document.save();
        return { initialDrc, narrowed, candidates: 0, kept: 0, reverted: 0, finalDrc: afterNarrowDrc };
    }

    // 第二步：<35mil 的逐段尝试加宽
    const refreshed = await eda.pcb_PrimitiveLine.getAll();
    const candidates = [];
    for (const line of refreshed) {
        if (![1, 2].includes(line.getState_Layer())) continue;
        const net = line.getState_Net();
        if (net !== '5V' && net !== 'GND') continue;
        const width = line.getState_LineWidth();
        if (width >= TARGET - 0.01) continue;
        const length = Math.hypot(
            line.getState_EndX() - line.getState_StartX(),
            line.getState_EndY() - line.getState_StartY(),
        );
        if (length < 50) continue;
        candidates.push({
            id: line.getState_PrimitiveId(),
            length,
            original: width,
        });
    }
    candidates.sort((a, b) => b.length - a.length);

    const targets = [35, 30, 25, 20, 15, 12];
    let kept = 0;
    let reverted = 0;
    for (const candidate of candidates) {
        let widened = false;
        for (const width of targets) {
            if (width <= candidate.original + 0.01) continue;
            await eda.pcb_PrimitiveLine.modify(candidate.id, { lineWidth: width });
            await new Promise((resolve) => setTimeout(resolve, 15));
            if ((await drcTotal()) === 0) {
                widened = true;
                kept += 1;
                break;
            }
        }
        if (!widened) {
            await eda.pcb_PrimitiveLine.modify(candidate.id, { lineWidth: candidate.original });
            reverted += 1;
        }
    }

    await eda.pcb_Document.save();
    const finalDrc = await drcTotal();
    return { initialDrc, narrowed, candidates: candidates.length, kept, reverted, finalDrc };
`);

console.log(JSON.stringify(result, null, 2));
if (result?.finalDrc) {
    throw new Error(`DRC 仍有 ${result.finalDrc} 个错误`);
}
