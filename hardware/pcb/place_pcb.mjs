// place_pcb.mjs 把从原理图导入的器件摆到 96mm × 58mm 板框内
//
// 坐标单位是 mm，原点在板子左下角，X 向右、Y 向上。
// rotation 为 EasyEDA 的角度（逆时针）。
//
// 下面的坐标已按 EasyEDA 里的当前布局同步（2026-12-12），
// 四舍五入到 0.01mm 后写回 EasyEDA 不会漂移。
//
// 分区：
//   右半区    ESP32-S3 开发板插座，USB Type-C 朝右板边
//   顶部左侧  摄像头、麦克风
//   左侧下方  OLED（竖插，屏幕朝板外）
//   右侧下方  功放
//   底部左侧  5V 输入 2P 排针
//   底部右侧  四路舵机与 5V 储能
//
// 用法：node hardware/pcb/place_pcb.mjs

import { execute } from './eda.mjs';

// 当前 RevC 工程的 PCB UUID；工程树没刷新时用它兜底
const PCB_UUID_FALLBACK = 'bf6c2a1b0c85b1a2';
const MM = 39.3700787; // 1mm = 39.3700787mil

// 板框 96 × 58 mm：保留原来的上边缘 y=72，把底边从 y=0 抬到 y=14。
// 下排器件整体上移，四角 M3 孔距板边 5mm。
const PLACEMENT = {
    // 主控：鹿小班 ESP32-S3-N16R8 模块，2×22 排针，长边横向；
    // 旋转 90° 让 USB-C 口朝板子右侧，天线端朝板内。焊盘原点保持在这里
    // 是为了和已布好的 44 根线对齐；模块板身 57.15 × 27.94 mm，USB 面
    // 实际在 x≈89.7，离板子右边缘 x=96 还有约 6.3 mm。
    'ESP32-S3': [61.1378, 54.0004, 90],

    // 左上角：摄像头和麦克风；去耦交给成品模块，底板不再放阻容
    // 摄像头模块整体旋转 180°：镜头朝板外（左侧），A 组换到右侧排针
    OV2640_A: [10.0838, 53.0352, 270],
    OV2640_B: [7.5438, 53.0352, 270],
    // INMP441 是两组 1x3 排母，中心距 7.62mm；底板上对应两组 1x3 排针
    INMP441_A: [19.4564, 56.1848, 0],
    INMP441_B: [19.4564, 63.8048, 0],

    // 板子左边：OLED 在 OV2640 正下方，竖插（1 脚朝上），
    // 排针贴着左板边，屏幕本体朝板外。
    OLED: [2.286, 29.083, 270],
    // 右边缘下方：功放，保留一颗 10µF 本地储能
    MAX98357: [87.1982, 28.448, 90],
    C3: [79.375, 26.0096, 90],

    // 电源只留 J1 一个 5V 输入排针，模块自带保险丝和开关
    J1: [11.9888, 19.9898, 90], // 2.54mm 1x2 公排针，杜邦线接模块 5V/GND

    // 舵机：底部一排（随板底上移）
    SERVO1: [47.3708, 19.9898, 0],
    SERVO2: [56.388, 19.9898, 0],
    SERVO3: [65.3796, 19.9898, 0],
    SERVO4: [74.3712, 19.9898, 0],

    // 5V 母线储能：C1 100µF + C2 100nF，放在舵机接口左侧
    C1: [39.3701, 19.9898, 0],
    C2: [47.3708, 27.0002, 0],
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
