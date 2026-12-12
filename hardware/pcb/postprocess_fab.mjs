// postprocess_fab.mjs 把 EasyEDA 导出的 UTF-16 TSV 转成嘉立创下单用的 UTF-8 CSV
//
// 输入：hardware/production/DeskQuad-Carrier_BOM.csv / _PnP.csv（UTF-16，Tab 分隔）
// 输出：
//   BOM_JLCPCB.csv           Comment,Designator,Footprint,LCSC Part #
//   CPL_JLCPCB.csv           Designator,Mid X,Mid Y,Layer,Rotation（仅 SMD）
//   PickAndPlace_All.csv    全部器件坐标，手工焊接时参考
//
// 用法：node hardware/pcb/postprocess_fab.mjs

import { mkdirSync, readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(process.cwd(), 'hardware', 'production');
const BASE = 'DeskQuad-Carrier';

// 解析带引号的 TSV：单元格里可以有逗号、引号和 Tab
function parseTsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;

    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i += 1;
                } else {
                    quoted = false;
                }
            } else {
                field += ch;
            }
            continue;
        }
        if (ch === '"') quoted = true;
        else if (ch === '\t') {
            row.push(field);
            field = '';
        } else if (ch === '\n') {
            row.push(field);
            field = '';
            rows.push(row);
            row = [];
        } else if (ch !== '\r') field += ch;
    }
    if (field.length || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

function readUtf16(name) {
    return readFileSync(join(DIR, name), 'utf16le').replace(/^﻿/, '');
}

function csvCell(value) {
    const s = String(value ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function writeCsv(name, header, rows) {
    const lines = [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))];
    writeFileSync(join(DIR, name), `${lines.join('\n')}\n`, 'utf8');
    console.log(`  ${name}  ${rows.length} 行`);
}

function main() {
    mkdirSync(DIR, { recursive: true });

    const bomRows = parseTsv(readUtf16(`${BASE}_BOM.csv`));
    const bomHeader = bomRows.shift();
    const col = (name) => bomHeader.indexOf(name);
    const cQty = col('Quantity');
    const cComment = col('Comment');
    const cDesignator = col('Designator');
    const cFootprint = col('Footprint');
    const cLcsc = col('Supplier Part');

    if (cComment < 0 || cDesignator < 0 || cFootprint < 0 || cLcsc < 0) {
        throw new Error('BOM 列名和预期不一致');
    }

    // 相同 LCSC 料号合并成一行；连接器用简短的功能名，避免原理图里的
    // SERVO1..4 被拆成四行、或者 J8/J12 出现重复料号。
    const COMMENT_OVERRIDE = {
        // 电源与无源件用短参数，避免 JLC BOM 里出现整段器件名
        C54157512: '22uF 25V X7R',
        C105213: '22uF 25V X5R',
        C9900007298: '10uF 25V',
        C141772: '1uF 50V',
        C6049864: '100nF 100V X7R',
        C20626: '100uF 10V',
        C9900023244: '1N4148W',
        C325815: '40.2k 1%',
        C325783: '7.5k 1%',
        C269740: '100k 1%',
        C269533: '20Ω 1%',
        C245270: '20k 1%',
        C20541519: 'ESP32-S3-N16R8 DEVKITC',
        C45889: 'MP2315 5V/3A',
        C2844238: '5A FUSE',
        C9900022857: 'FERRITE',
        C53373572: '4.7uH 6.5A',
        C9900222726: 'XT30 2S',
        C9900089420: '5.08 2P TERMINAL',
        C9900010938: '1x3 HEADER',
        C9900020142: '1x9 HEADER',
        C7423131: '1x4 HEADER',
        C54876671: '1x6 HEADER',
        C6688782: '2x9 HEADER',
    };

    // MAX98357 的 1×7 通孔焊盘直接装母座，BOM 料号覆盖成 C5907841。
    // PCB 库里的封装外形仍是公头示意，焊盘间距/孔径一致，不影响装配。
    const PART_OVERRIDE = {
        // ESP32 的 2×22 焊盘排距按鹿小班 25.4mm 重画，BOM 里用新封装名
        C20541519: { footprint: 'COMM-TH_ESP32-S3-N16R8_25.4' },
        C9900034497: {
            lcsc: 'C5907841',
            comment: '1x7 FEMALE HEADER',
            footprint: 'HDR-TH_7P-P2.54-V-F_1',
        },
    };

    const merged = new Map();
    for (const r of bomRows) {
        const lcsc = r[cLcsc];
        if (!lcsc || !r[cDesignator]) continue;
        if (!merged.has(lcsc)) {
            const ov = PART_OVERRIDE[lcsc];
            merged.set(lcsc, {
                comment: ov?.comment || COMMENT_OVERRIDE[lcsc] || r[cComment],
                footprint: ov?.footprint || r[cFootprint],
                designators: [],
                lcsc: ov?.lcsc || lcsc,
            });
        }
        merged.get(lcsc).designators.push(r[cDesignator]);
    }

    console.log('生成嘉立创 BOM ...');
    writeCsv(
        'BOM_JLCPCB.csv',
        ['Comment', 'Designator', 'Footprint', 'LCSC Part #'],
        [...merged.values()].map((m) => [
            m.comment,
            m.designators.join(','),
            m.footprint,
            m.lcsc,
        ]),
    );

    const pnpRows = parseTsv(readUtf16(`${BASE}_PnP.csv`));
    const pnpHeader = pnpRows.shift();
    const p = (name) => pnpHeader.indexOf(name);
    const cRef = p('Designator');
    const cMidX = p('Mid X');
    const cMidY = p('Mid Y');
    const cLayer = p('Layer');
    const cRot = p('Rotation');
    const cSmd = p('SMD');

    const mm = (v) => String(v ?? '').replace(/mm$/i, '').trim();
    const layer = (v) => (String(v).toUpperCase() === 'T' ? 'Top' : 'Bottom');

    console.log('生成嘉立创坐标文件 ...');
    writeCsv(
        'CPL_JLCPCB.csv',
        ['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation'],
        pnpRows
            .filter((r) => r[cRef] && String(r[cSmd]).toLowerCase() === 'yes')
            .map((r) => [r[cRef], mm(r[cMidX]), mm(r[cMidY]), layer(r[cLayer]), r[cRot]]),
    );

    console.log('生成全器件坐标（手工焊接参考）...');
    writeCsv(
        'PickAndPlace_All.csv',
        ['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation', 'SMD', 'Comment'],
        pnpRows
            .filter((r) => r[cRef])
            .map((r) => [
                r[cRef],
                mm(r[cMidX]),
                mm(r[cMidY]),
                layer(r[cLayer]),
                r[cRot],
                r[cSmd],
                r[p('Comment')],
            ]),
    );

    for (const f of [`${BASE}_BOM.csv`, `${BASE}_PnP.csv`]) {
        const path = join(DIR, f);
        if (existsSync(path)) unlinkSync(path);
    }
    console.log('\n完成。');
}

main();
