// schematic_data.mjs 定义底板的元件与网络
//
// ref   位号
// lcsc  LCSC 料号，脚本运行时按料号精确匹配器件库，不依赖器件 UUID
// value 丝印值，会写进 BOM
//
// 网络表按「位号 + 引脚号或引脚名」登记，脚本会先按引脚号匹配，
// 再按引脚名匹配，两者都不中才视为未连接。

export const PARTS = [
    // 鹿小班 ESP32-S3-N16R8 DevKitC-1 模块：57.15 × 27.94 mm 板身，
    // 含 USB/天线总长 63.611 mm、总高 27.94 mm；2×22 排针间距和官方 DevKitC-1 一致
    { ref: 'ESP32-S3', lcsc: 'C20541519', value: 'ESP32-S3-DEVKITC-1-N16R8' },

    // 电源只保留一个 5V 输入排针：2.54mm 1x2 公排针，用杜邦线接外部模块的 5V/GND；
    // 模块自带保险丝和开关，底板不再放保险丝、总开关、分压和输入电容。
    { ref: 'J1', lcsc: 'C32713268', value: '5V IN' },

    { ref: 'SERVO1', lcsc: 'C9900010938', value: 'Servo1' },
    { ref: 'SERVO2', lcsc: 'C9900010938', value: 'Servo2' },
    { ref: 'SERVO3', lcsc: 'C9900010938', value: 'Servo3' },
    { ref: 'SERVO4', lcsc: 'C9900010938', value: 'Servo4' },
    { ref: 'OLED', lcsc: 'C7423131', value: 'OLED' },
    // INMP441 圆形模块（丝印 SCK/WS/L/R 与 SD/VDD/GND）是两组 1x3 排母，
    // 中心距 7.62mm；底板上用两组 1x3 排针，模块旋转 180° 直插
    { ref: 'INMP441_A', lcsc: 'C9900010938', value: 'MIC A' },
    { ref: 'INMP441_B', lcsc: 'C9900010938', value: 'MIC B' },
    { ref: 'MAX98357', lcsc: 'C9900034497', value: 'MAX98357' },
    // OV2640/OV5640 成品模块是两组 1x9 排母（18 脚），底板上对应两组 1x9 排针
    { ref: 'OV2640_A', lcsc: 'C9900020142', value: 'CAM A' },
    { ref: 'OV2640_B', lcsc: 'C9900020142', value: 'CAM B' },

    // 只保留 3 颗本地储能，按位置从电源到功放编号：C1 100µF、C2 100nF、C3 10µF
    { ref: 'C1', lcsc: 'C20626', value: '100uF 10V' },
    { ref: 'C2', lcsc: 'C6049864', value: '100nF' },
    { ref: 'C3', lcsc: 'C9900007298', value: '10uF 25V' },
];

// ESP32-S3 的引脚号来自开发板符号，和 DevKitC-1 的物理排针一一对应
const DEVKIT = {
    1: '3V3',
    2: '3V3',
    3: null,
    4: 'OLED_SDA',
    5: 'OLED_SCL',
    6: 'CAM_HREF',
    7: 'CAM_PCLK',
    8: 'CAM_SDA',
    9: 'SERVO2',
    10: 'CAM_VSYNC',
    11: 'MIC_SD',
    12: 'CAM_D0',
    13: null,
    14: 'CAM_D7',
    15: 'CAM_D1',
    16: 'CAM_D2',
    17: 'MIC_BCLK',
    18: 'SERVO3',
    19: 'SERVO4',
    20: 'SERVO1',
    21: '5V',
    22: 'GND',
    23: 'GND',
    24: 'GND',
    25: 'CAM_D3',
    26: 'CAM_D4',
    27: null,
    28: 'MIC_WS',
    29: null,
    30: null,
    31: null,
    32: null,
    33: null,
    34: null,
    35: 'CAM_D5',
    36: 'AMP_BCLK',
    37: 'AMP_LRC',
    38: 'AMP_DIN',
    39: 'CAM_D6',
    40: 'CAM_SCL',
    41: null,
    42: null,
    43: null,
    44: 'GND',
};

const pwr = (net) => ({ 1: net, 2: 'GND' });

export const NETS = {
    'ESP32-S3': DEVKIT,

    // 模块 5V/GND 经 J1 2P 排针进入底板，不再经过底板保险丝和总开关
    J1: { 1: '5V', 2: 'GND' },

    SERVO1: { 1: 'GND', 2: '5V', 3: 'SERVO1' },
    SERVO2: { 1: 'GND', 2: '5V', 3: 'SERVO2' },
    SERVO3: { 1: 'GND', 2: '5V', 3: 'SERVO3' },
    SERVO4: { 1: 'GND', 2: '5V', 3: 'SERVO4' },
    OLED: { 1: 'GND', 2: '3V3', 3: 'OLED_SCL', 4: 'OLED_SDA' },
    // INMP441 圆形模块按实物丝印接线，模块相对底板旋转 180° 插装：
    //   下排 A（左→右）L/R=GND、WS、SCK=BCLK
    //   上排 B（左→右）GND、VDD=3V3、SD
    // 模块麦克风图标朝右（ESP32 一侧），与底板丝印图标对齐
    INMP441_A: { 1: 'GND', 2: 'MIC_WS', 3: 'MIC_BCLK' },
    INMP441_B: { 1: 'GND', 2: '3V3', 3: 'MIC_SD' },
    // 按实物 MAX98357 模块确认：1=VIN，2=GND，5=DIN，6=BCLK，7=LRC；3/4 悬空
    MAX98357: { 1: '5V', 2: 'GND', 3: null, 4: null, 5: 'AMP_DIN', 6: 'AMP_BCLK', 7: 'AMP_LRC' },
    // OV2640 18 脚模块的两组 1x9：
    // A 组（上排）GND/SCL/SDA/D0/D2/D4/D6/PCLK/PWDN
    // B 组（下排）3V3/VSYNC/HREF/RST/D1/D3/D5/D7/FLASH
    // PWDN 接地、RST 接 3V3，FLASH 悬空
    OV2640_A: {
        1: 'GND',
        2: 'CAM_SCL',
        3: 'CAM_SDA',
        4: 'CAM_D0',
        5: 'CAM_D2',
        6: 'CAM_D4',
        7: 'CAM_D6',
        8: 'CAM_PCLK',
        9: 'GND',
    },
    OV2640_B: {
        1: '3V3',
        2: 'CAM_VSYNC',
        3: 'CAM_HREF',
        4: '3V3',
        5: 'CAM_D1',
        6: 'CAM_D3',
        7: 'CAM_D5',
        8: 'CAM_D7',
        9: null,
    },

    // 本地储能：C1 100µF、C2 100nF、C3 10µF 都挂在 5V 轨
    C1: pwr('5V'),
    C2: pwr('5V'),
    C3: pwr('5V'),
};
