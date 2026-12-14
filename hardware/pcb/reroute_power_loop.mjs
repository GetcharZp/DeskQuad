// reroute_power_loop.mjs 重布 C1/C2/SERVO1-4 的 5V/GND 电源回路
//
// 自动布线后，5V 从 C1 到 SERVO1 只有 25mil，GND 经过 C2 的支路只有
// 10-12mil，和 J1 到 C1 的 60mil 主干不在一个量级。这里把这一段统一
// 改成 35mil：
//   - 5V：J1 → C1 5V 焊盘 → 过孔 V1 → 底层 y=700 总线 → SERVO1-4 5V 焊盘；
//         过孔 V2 → 顶层竖线 → C2 5V 焊盘。
//   - GND：J1 → 顶层主干 → 过孔 V3/V4 → 顶层 y=640 总线 → C1/SERVO1-4 GND
//          焊盘；SERVO4 GND 继续向上接 MAX98357 地；C2 GND 经 V5/V6 绕过
//          舵机排针接回 GND 总线。
// 焊盘坐标沿用当前 PCB 实测值；只删除本区域旧的 5V/GND 走线，不动信号线。
//
// 用法：node hardware/pcb/reroute_power_loop.mjs

import { execute } from './eda.mjs';

await execute(`
    const boards = await eda.dmt_Board.getAllBoardsInfo();
    const pcbUuid = boards && boards[0] && boards[0].pcb && boards[0].pcb.uuid;
    if (!pcbUuid) throw new Error('当前工程没有 PCB');
    await eda.dmt_EditorControl.openDocument(pcbUuid);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return true;
`);

const result = await execute(`
    const deleteSpecs = [
        // 5V 顶层旧走线：C1 → C2 / SERVO1，SERVO3 → SERVO4
        ['5V', 1, 1433.4064, 786.998, 1433.4064, 846.7078],
        ['5V', 1, 1433.4064, 846.7078, 1440.4663, 853.7678],
        ['5V', 1, 1440.4663, 853.7678, 1825.6254, 853.7678],
        ['5V', 1, 1825.6254, 853.7678, 1825.6254, 826.3679],
        ['5V', 1, 1825.6254, 826.3679, 1864.9953, 786.998],
        ['5V', 1, 1825.6254, 1062.9973, 1825.6254, 853.7678],
        ['5V', 1, 2928.0026, 786.998, 2877.8527, 837.1479],
        ['5V', 1, 2877.8527, 837.1479, 2624.1533, 837.1479],
        ['5V', 1, 2624.1533, 837.1479, 2574.0035, 786.998],
        // 5V 底层旧走线：SERVO1 → SERVO3
        ['5V', 2, 2220.0044, 786.998, 2271.0042, 735.9981],
        ['5V', 2, 2271.0042, 735.9981, 2523.0036, 735.9981],
        ['5V', 2, 2523.0036, 735.9981, 2574.0035, 786.998],
        ['5V', 2, 2220.0044, 786.998, 2164.8845, 731.8781],
        ['5V', 2, 2164.8845, 731.8781, 1920.1151, 731.8781],
        ['5V', 2, 1920.1151, 731.8781, 1864.9953, 786.998],
        // GND 顶层旧走线：舵机地链、C2 细支路、功放地旧支路
        ['GND', 1, 1666.5858, 786.998, 1764.9955, 786.998],
        ['GND', 1, 1764.9955, 786.998, 1809.9354, 742.0581],
        ['GND', 1, 1809.9354, 742.0581, 1888.4952, 742.0581],
        ['GND', 1, 1888.4952, 742.0581, 1909.6751, 763.2481],
        ['GND', 1, 1909.6751, 763.2481, 1930.8651, 742.0581],
        ['GND', 1, 1930.8651, 742.0581, 2075.0647, 742.0581],
        ['GND', 1, 2075.0647, 742.0581, 2120.0046, 786.998],
        ['GND', 1, 2120.0046, 786.998, 2164.6145, 831.6079],
        ['GND', 1, 2164.6145, 831.6079, 2444.3938, 831.6079],
        ['GND', 1, 2444.3938, 831.6079, 2474.0037, 801.998],
        ['GND', 1, 2474.0037, 801.998, 2474.0037, 786.998],
        ['GND', 1, 2523.3836, 737.6181, 2474.0037, 786.998],
        ['GND', 1, 2778.6229, 737.6181, 2523.3836, 737.6181],
        ['GND', 1, 2828.0028, 786.998, 2778.6229, 737.6181],
        ['GND', 1, 2474.0037, 801.998, 2503.6136, 831.6079],
        ['GND', 1, 2503.6136, 831.6079, 2539.5035, 831.6079],
        ['GND', 1, 2539.5035, 831.6079, 2794.5929, 1086.6972],
        ['GND', 1, 1909.6751, 763.2481, 1909.6751, 1057.6873],
        ['GND', 1, 1904.3652, 1062.9973, 1865.4153, 1101.9472],
        ['GND', 1, 1865.4153, 1101.9472, 1411.6964, 1101.9472],
        ['GND', 1, 1411.6964, 1101.9472, 1146.7471, 836.9979],
    ];

    const samePoint = (ax, ay, bx, by, tol) => Math.abs(ax - bx) <= tol && Math.abs(ay - by) <= tol;
    const lines = await eda.pcb_PrimitiveLine.getAll();
    const used = new Set();
    const toDelete = [];
    const missing = [];
    for (const spec of deleteSpecs) {
        const [net, layer, x1, y1, x2, y2] = spec;
        const hit = lines.find((line) => {
            if (used.has(line.getState_PrimitiveId())) return false;
            if (line.getState_Net() !== net) return false;
            if (line.getState_Layer() !== layer) return false;
            const sx = line.getState_StartX();
            const sy = line.getState_StartY();
            const ex = line.getState_EndX();
            const ey = line.getState_EndY();
            return (
                (samePoint(sx, sy, x1, y1, 2) && samePoint(ex, ey, x2, y2, 2)) ||
                (samePoint(sx, sy, x2, y2, 2) && samePoint(ex, ey, x1, y1, 2))
            );
        });
        if (!hit) {
            missing.push(spec);
            continue;
        }
        used.add(hit.getState_PrimitiveId());
        toDelete.push(hit.getState_PrimitiveId());
    }
    if (missing.length) {
        return { error: '有旧走线没找到', missing };
    }
    await eda.pcb_PrimitiveLine.delete(toDelete);

    const vias = [
        ['5V', 1433.4064, 700],
        ['5V', 1825.6254, 700],
        ['GND', 1146.7471, 836.9979],
        ['GND', 1146.7471, 640],
        ['GND', 1904.3652, 1150],
        ['GND', 2042, 760],
    ];
    for (const [net, x, y] of vias) {
        await eda.pcb_PrimitiveVia.create(net, x, y, 12, 24);
    }

    const newLines = [
        // 5V 底层总线 + 四个舵机 5V 焊盘
        ['5V', 2, 1433.4064, 700, 2928.0026, 700],
        ['5V', 2, 1864.9953, 700, 1864.9953, 786.998],
        ['5V', 2, 2220.0044, 700, 2220.0044, 786.998],
        ['5V', 2, 2574.0035, 700, 2574.0035, 786.998],
        ['5V', 2, 2928.0026, 700, 2928.0026, 786.998],
        // 5V 顶层：V1 → C1 5V，V2 → C2 5V
        ['5V', 1, 1433.4064, 700, 1433.4064, 786.998],
        ['5V', 1, 1825.6254, 700, 1825.6254, 1062.9973],
        // GND 顶层总线 + C1/舵机地
        ['GND', 1, 1146.7471, 640, 2828.0028, 640],
        ['GND', 1, 1666.5858, 640, 1666.5858, 786.998],
        ['GND', 1, 1764.9955, 640, 1764.9955, 786.998],
        ['GND', 1, 2120.0046, 640, 2120.0046, 786.998],
        ['GND', 1, 2474.0037, 640, 2474.0037, 786.998],
        ['GND', 1, 2828.0028, 640, 2828.0028, 786.998],
        // SERVO4 GND → MAX98357 地
        ['GND', 1, 2828.0028, 786.998, 2828.0028, 1086.6972],
        // C2 GND → V5 → 底层绕行 → V6 → GND 总线
        ['GND', 1, 1904.3652, 1062.9973, 1904.3652, 1150],
        ['GND', 1, 2042, 760, 2042, 640],
        ['GND', 2, 1146.7471, 836.9979, 1146.7471, 640],
        ['GND', 2, 1904.3652, 1150, 2042, 1150],
        ['GND', 2, 2042, 1150, 2042, 760],
    ];
    for (const [net, layer, x1, y1, x2, y2] of newLines) {
        await eda.pcb_PrimitiveLine.create(net, layer, x1, y1, x2, y2, 35, false);
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
    await eda.pcb_Document.save();

    const report = await eda.pcb_Drc.check(true, false, true);
    const errors = [];
    const walk = (node) => {
        if (!Array.isArray(node)) return;
        for (const item of node) {
            if (item && item.errorType) {
                errors.push({
                    type: item.errorType,
                    rule: item.ruleName,
                    obj1: item.obj1,
                    obj2: item.obj2,
                });
            } else {
                walk(item.list || []);
            }
        }
    };
    walk(report);
    return { deleted: toDelete.length, vias: vias.length, lines: newLines.length, drcErrors: errors.length, errors: errors.slice(0, 20) };
`);

console.log(JSON.stringify(result, null, 2));
if (result?.error) throw new Error(result.error);
if (result?.drcErrors) process.exitCode = 1;
