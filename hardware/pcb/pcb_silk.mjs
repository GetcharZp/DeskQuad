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
    { text: "DeskQuad ©️ GetcharZp", layer: 3, x: 49.022, y: 69.596, fontFamily: "黑体", fontSize: 50, lineWidth: 5, align: 'CENTER_MIDDLE', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 17.45, y: 57.3, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 11.6, y: 41, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 34.47, y: 40.2, fontFamily: "default", fontSize: 14, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 4.5, y: 35.4, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 27.1, y: 15.4, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "2", layer: 3, x: 34.9, y: 15.4, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 50.45, y: 12, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 59.47, y: 12, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 68.46, y: 12, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 77.45, y: 12, fontFamily: "default", fontSize: 10, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "1", layer: 3, x: 87.9, y: 9.4, fontFamily: "default", fontSize: 12, lineWidth: 2, align: 'LEFT_BOTTOM', rotation: 0, mirror: false },
    { text: "2S BATTERY BOX", layer: 4, x: 48, y: 30, fontFamily: "default", fontSize: 24, lineWidth: 4, align: 'CENTER_MIDDLE', rotation: 0, mirror: true },
    { text: "2x M3 MOUNT", layer: 4, x: 48, y: 26, fontFamily: "default", fontSize: 18, lineWidth: 3, align: 'CENTER_MIDDLE', rotation: 0, mirror: true },
];

export const DESIGNATORS = {
    "C1": { x: 43.5628, y: 29.7946, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C2": { x: 43.5628, y: 33.2998, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C3": { x: 39.7686, y: 28.615, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C4": { x: 46.9382, y: 24.8943, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C5": { x: 48.9634, y: 20.106, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C6": { x: 21.9446, y: 28.8821, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C8": { x: 54.3922, y: 18.458, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C9": { x: 50.926, y: 28.8821, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C10": { x: 62.9012, y: 17.95, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C11": { x: 59.943, y: 28.8821, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C12": { x: 71.8928, y: 17.95, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C13": { x: 70.9598, y: 28.107, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C14": { x: 80.8844, y: 17.95, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C15": { x: 79.3514, y: 28.296, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C16": { x: 13.3622, y: 55.8042, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C17": { x: 17.95, y: 55.6152, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C18": { x: 85.8882, y: 11.9556, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C19": { x: 9.4224, y: 49.8879, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C20": { x: 9.4224, y: 52.3771, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C21": { x: 33.7058, y: 29.7942, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C22": { x: 45.1081, y: 4.444, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C23": { x: 46.4302, y: 16.3853, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "C24": { x: 44.9502, y: 26.1004, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "D1": { x: 40.0304, y: 27.381, rotation: 270, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "ESP32-S3": { x: 61.468, y: 39.624, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "F1": { x: 16.6667, y: 23.5234, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "FB1": { x: 11.7349, y: 42.9365, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "INMP441": { x: 17.78, y: 63.373, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "J1": { x: 6.985, y: 12.192, rotation: 90, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "J2": { x: 29.972, y: 7.747, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "L1": { x: 41.009, y: 22.9033, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "MAX98357": { x: 94.361, y: 13.335, rotation: 450, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "OLED": { x: 1.016, y: 24.511, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "OV2640": { x: 3.429, y: 38.227, rotation: 360, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R1": { x: 30.1667, y: 31.1177, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R2": { x: 29.1507, y: 28.6285, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R3": { x: 16.1713, y: 29.1111, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R4": { x: 14.1647, y: 25.1233, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R7": { x: 12.6661, y: 43.1319, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R8": { x: 16.6539, y: 43.1319, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R9": { x: 32.8694, y: 30.7852, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R10": { x: 35.8666, y: 28.804, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "R11": { x: 33.4694, y: 23.6112, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO1": { x: 53.213, y: 9.144, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO2": { x: 61.849, y: 9.017, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO3": { x: 70.231, y: 9.144, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "SERVO4": { x: 79.2785, y: 9.1135, rotation: 1800, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
    "U2": { x: 39.1735, y: 25.7324, rotation: 0, fontSize: 45, lineWidth: 6, align: 'LEFT_BOTTOM', mirror: false, visible: true },
};

export const REMOVED_SILK = [
    { text: "MIC", layer: 3, x: 15, y: 64.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "2x3", layer: 3, x: 23.5, y: 64.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "CAM", layer: 3, x: 21, y: 45, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "USB", layer: 3, x: 90, y: 37, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "OLED", layer: 3, x: 13, y: 34.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "5V 3A", layer: 3, x: 42, y: 33, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "AMP", layer: 3, x: 84, y: 30.5, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "1", layer: 3, x: 44.6, y: 21.9, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "BAT 2S", layer: 3, x: 6, y: 21, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "B+", layer: 3, x: 5.2, y: 18.5, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO1", layer: 3, x: 55, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO2", layer: 3, x: 64, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO3", layer: 3, x: 73, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "SERVO4", layer: 3, x: 82, y: 16.2, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
    { text: "B-", layer: 3, x: 5.2, y: 9.5, align: 'LEFT_BOTTOM', note: "手工删除，重新生成时不要再加回来" },
    { text: "PWR SW", layer: 3, x: 31, y: 7, align: 'CENTER_MIDDLE', note: "手工删除，重新生成时不要再加回来" },
];
