// place_pcb.mjs 把从原理图导入的器件摆到 96mm × 72mm 板框内
//
// 坐标单位是 mm，原点在板子左下角，X 向右、Y 向上。
// rotation 为 EasyEDA 的角度（逆时针）。
//
// 分区：
//   右半区    ESP32-S3 开发板插座，USB Type-C 朝右板边
//   顶部左侧  摄像头、麦克风
//   左侧下方  OLED（竖插，屏幕朝板外）
//   右侧下方  功放
//   底部左侧  电源输入与 MP2315 降压
//   底部右侧  四路舵机与 5V 储能
//   中间      去耦、上下拉、分压等小器件
//
// 用法：node hardware/pcb/place_pcb.mjs

import { execute } from './eda.mjs';

// 当前 RevC 工程的 PCB UUID；工程树没刷新时用它兜底
const PCB_UUID_FALLBACK = 'bf6c2a1b0c85b1a2';
const MM = 39.3700787; // 1mm = 39.3700787mil

// 板框 96 × 72 mm（4:3），四周留 5mm 给 M3 安装孔。
// 相比 96×54 的 16:9，纵向多 18mm，连接器和电源区可以拉开距离。
const PLACEMENT = {
    // 主控：2×22 排母，长边横向；旋转 90° 让 DevKitC-1 的
    // UART Type-C 口朝向板子右边缘（x≈96），天线端朝板内。
    // 封装 local -Y 是 USB 端，local +Y 是天线的凸出端。
    // 模块本体（含天线）占 x≈26.9–96、y≈41.3–66.7。
    'ESP32-S3': [61.13, 54, 90],

    // 左上角：摄像头；麦克风放在摄像头右侧空区
    OV2640: [6, 52.5, 90],
    INMP441: [20, 60, 0], // 2x3 排母
    C16: [16, 54.5, 0],
    C17: [20, 54.5, 0],
    FB1: [13, 45, 90],
    C19: [13.5, 48, 0],
    C20: [13.5, 50.5, 0],
    // 摄像头 I2C 上拉，放在摄像头右侧的空区
    R7: [14.5, 42, 0],
    R8: [18.5, 42, 0],

    // 板子左边：OLED 在 OV2640 正下方，竖插（1 脚朝上），
    // 排针贴着左板边，屏幕本体朝板外。
    OLED: [2.29, 31.62, 270],
    // 右边缘下方：功放
    MAX98357: [91, 17, 90],
    C18: [87, 14, 90],

    // 电源输入与降压：U2 → L1 → 输出电容尽量短，控制网络集中在 U2 左侧
    J1: [10, 14, 90], // XT30
    F1: [22, 22, 0],
    J2: [31, 14, 0], // 外接船型开关
    U2: [41, 24, 0], // MP2315
    L1: [45, 19, 0],
    // 输入电容靠近 IN/GND
    C1: [46.2, 28.5, 0],
    C2: [46.2, 32, 0],
    C24: [47, 25, 0],
    // BST 自举：BST → R10 → C3 → SW
    R10: [38.5, 27.5, 0],
    C3: [41.8, 27.5, 0],
    // 1 脚是阴极 K，rot270 让 K 朝上接 BST，A 朝下接 VCC
    D1: [37.8, 24.5, 270],
    // 控制侧：VCC 去耦、EN 上拉、T 型反馈
    C21: [35, 27, 0],
    R9: [35.5, 29.5, 0],
    R11: [35.5, 22.5, 0],
    R1: [32, 30, 0],
    R2: [31, 27.5, 0],
    // 输出电容靠近 L1 输出
    C4: [51, 23, 0],
    C5: [51, 19, 0],

    // 电池电压采样
    R3: [18, 28, 0],
    R4: [16, 24, 0],
    C6: [26, 27, 0],

    // 舵机：底部一排
    SERVO1: [55, 12, 0],
    SERVO2: [64, 12, 0],
    SERVO3: [73, 12, 0],
    SERVO4: [82, 12, 0],
    C8: [55.5, 20.5, 90],
    C9: [55, 27, 0],
    C10: [64, 20, 90],
    C11: [64, 27, 0],
    C12: [73, 20, 90],
    C13: [73, 27, 0],
    C14: [82, 20, 90],
    C15: [82, 27, 0],

    // 5V 储能，替代原来的 1000µF 直插电解
    C22: [47, 8.5, 90],
    C23: [50.5, 14.5, 0],
};

async function main() {
    const items = Object.entries(PLACEMENT).map(([ref, [x, y, rot]]) => ({
        ref,
        x: Math.round(x * MM),
        y: Math.round(y * MM),
        rot,
    }));

    const pcbUuid = await execute(`
        const boards = await eda.dmt_Board.getAllBoardsInfo();
        if (boards && boards[0] && boards[0].pcb) return boards[0].pcb.uuid;
        return null;
    `) || PCB_UUID_FALLBACK;

    const result = await execute(`
        await eda.dmt_EditorControl.openDocument(${JSON.stringify(pcbUuid)});
        await new Promise((r) => setTimeout(r, 1200));
        const items = ${JSON.stringify(items)};
        const comps = await eda.pcb_PrimitiveComponent.getAll();
        const byRef = new Map(comps.map((c) => [c.getState_Designator(), c]));
        const done = [];
        const missing = [];
        for (const it of items) {
            const c = byRef.get(it.ref);
            if (!c) {
                missing.push(it.ref);
                continue;
            }
            await eda.pcb_PrimitiveComponent.modify(c.getState_PrimitiveId(), {
                x: it.x,
                y: it.y,
                rotation: it.rot,
            });
            done.push(it.ref);
        }
        return { done: done.length, missing };
    `);

    console.log(JSON.stringify(result, null, 2));
    if (result?.missing?.length) {
        throw new Error(`PCB 中找不到器件：${result.missing.join(', ')}`);
    }
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
