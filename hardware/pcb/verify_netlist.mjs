// verify_netlist.mjs 校验 EasyEDA 生成的网表是否与 schematic_data.mjs 一致
//
// 用法：node hardware/pcb/verify_netlist.mjs

import { execute } from './eda.mjs';
import { NETS } from './schematic_data.mjs';

// 先切到当前 Board 的原理图页，否则在 PCB 页上 getNetlist 会返回空
const pageUuid = await execute(`
    const boards = await eda.dmt_Board.getAllBoardsInfo();
    return boards && boards[0] && boards[0].schematic && boards[0].schematic.page
        ? boards[0].schematic.page[0].uuid
        : null;
`);
if (pageUuid) {
    await execute(`
        await eda.dmt_EditorControl.openDocument(${JSON.stringify(pageUuid)});
        await new Promise((r) => setTimeout(r, 1200));
        return true;
    `);
}

// 刚切换图页时网表可能还没算完，空结果重试几次
const raw = await execute(`
    for (let i = 0; i < 20; i += 1) {
        const raw = await eda.sch_Netlist.getNetlist();
        const n = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (n && n.components && Object.keys(n.components).length) return raw;
        await new Promise((r) => setTimeout(r, 500));
    }
    return await eda.sch_Netlist.getNetlist();
`);
const netlist = typeof raw === 'string' ? JSON.parse(raw) : raw;

const byDesignator = new Map();
for (const comp of Object.values(netlist.components || {})) {
    const designator = comp.props?.Designator;
    if (designator) byDesignator.set(designator, comp);
}

let checked = 0;
const mismatches = [];
const missingPins = [];
const unexpected = [];

for (const [ref, pinNets] of Object.entries(NETS)) {
    const comp = byDesignator.get(ref);
    if (!comp) {
        mismatches.push({ ref, issue: '元件不在网表里' });
        continue;
    }

    const pinMap = comp.pinInfoMap || {};

    for (const [key, expectedNet] of Object.entries(pinNets)) {
        let pin = pinMap[key];
        if (!pin) {
            pin = Object.values(pinMap).find((p) => p.name === key);
        }
        if (!pin) {
            missingPins.push({ ref, key });
            continue;
        }

        checked += 1;
        const actualNet = pin.net || '';

        if (!expectedNet) {
            if (actualNet) unexpected.push({ ref, pin: key, actualNet });
            continue;
        }
        if (actualNet !== expectedNet) {
            mismatches.push({ ref, pin: key, number: pin.number, expectedNet, actualNet });
        }
    }
}

// 统计网络成员数，便于发现意外短接
const netMembers = new Map();
for (const [designator, comp] of byDesignator) {
    for (const pin of Object.values(comp.pinInfoMap || {})) {
        if (!pin.net) continue;
        if (!netMembers.has(pin.net)) netMembers.set(pin.net, []);
        netMembers.get(pin.net).push(`${designator}.${pin.number}`);
    }
}

const summary = {};
for (const [net, members] of [...netMembers].sort()) {
    summary[net] = members.length;
}

console.log(`校验引脚 ${checked} 个`);
console.log(`网络 ${netMembers.size} 个`);
console.log(JSON.stringify(summary, null, 2));

if (missingPins.length) {
    console.log('\n找不到的引脚：');
    console.log(JSON.stringify(missingPins, null, 2));
}
if (mismatches.length) {
    console.log('\n网络不一致：');
    console.log(JSON.stringify(mismatches, null, 2));
}
if (unexpected.length) {
    console.log('\n本应悬空却有网络：');
    console.log(JSON.stringify(unexpected, null, 2));
}
if (!missingPins.length && !mismatches.length && !unexpected.length) {
    console.log('\n全部一致');
}
