// pcb_silk.mjs 记录 EasyEDA 里手工调整过的 PCB 丝印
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
    { text: "DeskQuad ©️ GetcharZp", layer: 3, x: 49.022, y: 69.596, fontFamily: "黑体", fontSize: 60, lineWidth: 5, align: 'CENTER_MIDDLE', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 14.91, y: 64.81, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 6.04, y: 63.2, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 12.64, y: 63.2, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 14.91, y: 57.3, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 34.47, y: 40.2, fontFamily: "default", fontSize: 14, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 4.5, y: 32.86, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "GND", layer: 3, x: 14, y: 20.9, fontFamily: "default", fontSize: 16, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 84.09, y: 20.86, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 42.83, y: 20, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 51.85, y: 20, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 60.84, y: 20, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 69.83, y: 20, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 10.2, y: 17.6, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "5V", layer: 3, x: 14, y: 17.6, fontFamily: "default", fontSize: 16, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
];

export const DESIGNATORS = {
    "C1": { x: 38.88, y: 21.881, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C2": { x: 46.88, y: 28.5, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C3": { x: 78.118, y: 27, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "ESP32-S3": { x: 61.468, y: 38.481, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "INMP441_A": { x: 21.96, y: 57.454, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "INMP441_B": { x: 21.96, y: 65.054, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "J1": { x: 9.271, y: 21.082, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "MAX98357": { x: 90.551, y: 24.795, rotation: 450, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "OLED": { x: 1.016, y: 21.971, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "OV2640_A": { x: 12.54, y: 39.502, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "OV2640_B": { x: 3.04, y: 39.502, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO1": { x: 45.593, y: 17.144, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO2": { x: 54.229, y: 17.017, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO3": { x: 62.611, y: 17.144, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO4": { x: 71.6585, y: 17.1135, rotation: 1800, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
};

export const REMOVED_SILK = [
    { text: "MIC", layer: 3, x: 15, y: 64.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "2x3", layer: 3, x: 23.5, y: 64.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "CAM", layer: 3, x: 21, y: 45, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "1", layer: 3, x: 11.6, y: 41, align: 'LEFT_BOTTOM', note: "OV2640 改成 2x9 后重建" },
    { text: "1", layer: 3, x: 3.5, y: 40.3, align: 'LEFT_BOTTOM', note: "摄像头旋转 180° 后重建" },
    { text: "1", layer: 3, x: 6.3, y: 40.3, align: 'LEFT_BOTTOM', note: "摄像头旋转 180° 后重建" },
    { text: "USB", layer: 3, x: 90, y: 37, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "OLED", layer: 3, x: 13, y: 34.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "5V 3A", layer: 3, x: 42, y: 33, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "AMP", layer: 3, x: 84, y: 30.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "5V IN", layer: 3, x: 16, y: 23.5, align: 'LEFT_BOTTOM', note: "J1 换 2P 排针后重建" },
    { text: "1", layer: 3, x: 44.6, y: 21.9, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "BAT 2S", layer: 3, x: 6, y: 21, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "5V IN", layer: 3, x: 5, y: 20.5, align: 'LEFT_BOTTOM', note: "J1 右移后重建" },
    { text: "B+", layer: 3, x: 5.2, y: 18.5, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "GND", layer: 3, x: 16, y: 16.5, align: 'LEFT_BOTTOM', note: "J1 换 2P 排针后重建" },
    { text: "SERVO1", layer: 3, x: 55, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO2", layer: 3, x: 64, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO3", layer: 3, x: 73, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO4", layer: 3, x: 82, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "1", layer: 3, x: 27.1, y: 15.4, align: 'LEFT_BOTTOM', note: "J2 已删除" },
    { text: "2", layer: 3, x: 34.9, y: 15.4, align: 'LEFT_BOTTOM', note: "J2 已删除" },
    { text: "1", layer: 3, x: 50.45, y: 12, align: 'LEFT_BOTTOM', note: "板底上移后重建" },
    { text: "1", layer: 3, x: 59.47, y: 12, align: 'LEFT_BOTTOM', note: "板底上移后重建" },
    { text: "1", layer: 3, x: 68.46, y: 12, align: 'LEFT_BOTTOM', note: "板底上移后重建" },
    { text: "1", layer: 3, x: 77.45, y: 12, align: 'LEFT_BOTTOM', note: "板底上移后重建" },
    { text: "B-", layer: 3, x: 5.2, y: 9.5, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "1", layer: 3, x: 87.9, y: 9.4, align: 'LEFT_BOTTOM', note: "功放上移后重建" },
    { text: "GND", layer: 3, x: 5, y: 7.5, align: 'LEFT_BOTTOM', note: "J1 右移后重建" },
    { text: "PWR SW", layer: 3, x: 31, y: 7, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "2S BATTERY BOX", layer: 4, x: 48, y: 30, align: 'CENTER_MIDDLE', note: "改为外部 5V 模块供电后删除" },
    { text: "2x M3 MOUNT", layer: 4, x: 48, y: 26, align: 'CENTER_MIDDLE', note: "改为外部 5V 模块供电后删除" },
];
