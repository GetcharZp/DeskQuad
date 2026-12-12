// widen_power_traces.mjs 在自动布线后逐段加宽 5V/GND 走线
//
// 自动布线器默认给 5V 20mil、GND 10mil，带不动 3A 的舵机负载。
// 这里按线段长度从长到短尝试加宽，每改一段就复检 DRC；一旦出现新错误
// 就退回该段原来的宽度，保证最终 DRC 为 0。
//
// 目标宽度：
//   5V_IN / 5V_SW  40mil（J1 → F1 → J2，整条 3A 通路）
//   5V             30mil，放不下时试 25mil
//   GND 主干       30mil，放不下时试 20mil；短支线保持原宽
//
// 用法：node hardware/pcb/widen_power_traces.mjs

import { execute } from './eda.mjs';

const result = await execute(`
    const lines = await eda.pcb_PrimitiveLine.getAll();
    const candidates = [];
    for (const line of lines) {
        if (![1, 2].includes(line.getState_Layer())) continue;
        const net = line.getState_Net();
        if (!['5V', '5V_IN', '5V_SW', 'GND'].includes(net)) continue;
        const length = Math.hypot(
            line.getState_EndX() - line.getState_StartX(),
            line.getState_EndY() - line.getState_StartY(),
        );
        if (net === 'GND' && length < 100) continue;
        candidates.push({
            id: line.getState_PrimitiveId(),
            net,
            length,
            original: line.getState_LineWidth(),
        });
    }
    candidates.sort((a, b) => b.length - a.length);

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

    let kept = 0;
    let reverted = 0;
    for (const candidate of candidates) {
        const targets =
            candidate.net === 'GND'
                ? [30, 20]
                : candidate.net === '5V'
                  ? [30, 25]
                  : [40, 30];
        let widened = false;
        for (const width of targets) {
            if (width <= candidate.original) continue;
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
    return { candidates: candidates.length, kept, reverted, finalDrc };
`);

console.log(JSON.stringify(result, null, 2));
if (result?.finalDrc) {
    throw new Error(`DRC 仍有 ${result.finalDrc} 个错误`);
}
