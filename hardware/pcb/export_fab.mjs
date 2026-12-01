// export_fab.mjs 导出嘉立创打板所需的生产文件
//
// 输出到 hardware/production/：
//   DeskQuad-Carrier_Gerber.zip   Gerber + 钻孔
//   DeskQuad-Carrier_BOM.csv      BOM（含 LCSC 料号）
//   DeskQuad-Carrier_PnP.csv      坐标文件（mm）
//
// 文件名不带版本号，版本由 git 管理。
//
// File 对象在 EasyEDA 里无法直接序列化，这里读成 base64 传回 Node 再落盘。
//
// 用法：node hardware/pcb/export_fab.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execute } from './eda.mjs';

const OUT_DIR = join(process.cwd(), 'hardware', 'production');
const BASE = 'DeskQuad-Carrier';

async function exportBase64(script) {
    const result = await execute(script);
    if (!result || !result.b64) {
        throw new Error(`导出失败：${result?.error || '未返回文件'}`);
    }
    return { name: result.name, size: result.size, data: Buffer.from(result.b64, 'base64') };
}

function save(file, fallbackName) {
    const name = file.name || fallbackName;
    const path = join(OUT_DIR, name);
    writeFileSync(path, file.data);
    console.log(`  ${name}  ${(file.size / 1024).toFixed(1)} KB`);
}

async function main() {
    mkdirSync(OUT_DIR, { recursive: true });

    const current = await execute(`
        const p = await eda.dmt_Project.getCurrentProjectInfo();
        const boards = await eda.dmt_Board.getAllBoardsInfo();
        const b = boards && boards[0];
        return { project: p && p.friendlyName, pcb: b && b.pcb && b.pcb.uuid };
    `);
    if (!current?.pcb) throw new Error('当前工程没有 PCB');

    await execute(`
        await eda.dmt_EditorControl.openDocument(${JSON.stringify(current.pcb)});
        await new Promise((r) => setTimeout(r, 1200));
        await eda.pcb_Document.save();
        return true;
    `);
    console.log(`工程 ${current.project}，PCB ${current.pcb}`);

    // DRC：返回分组树，这里只统计错误数并打印最外层类别
    const drc = await execute(`
        const r = await eda.pcb_Drc.check(true, false, true);
        const count = (n) => {
            if (Array.isArray(n)) return n.reduce((s, x) => s + count(x), 0);
            if (n && typeof n === 'object') {
                if (n.errorType) return 1;
                let s = 0;
                for (const k of Object.keys(n)) s += count(n[k]);
                return s;
            }
            return 0;
        };
        return {
            categories: Array.isArray(r) ? r.map((c) => ({ name: c.name, count: count(c.list || c) })) : [],
            total: count(r),
        };
    `);
    console.log(`DRC：${drc.total} 个问题`);
    for (const c of drc.categories || []) console.log(`  ${c.name}: ${c.count}`);
    if (drc.total) {
        console.log('  DRC 未通过，先修复再导出 Gerber。');
        process.exitCode = 1;
        return;
    }

    console.log('导出 Gerber ...');
    const gerber = await exportBase64(`
        const f = await eda.pcb_ManufactureData.getGerberFile(${JSON.stringify(`${BASE}_Gerber`)});
        if (!f) return { error: 'getGerberFile 返回空' };
        const buf = new Uint8Array(await f.arrayBuffer());
        let s = '';
        const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) {
            s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        }
        return { name: f.name || ${JSON.stringify(`${BASE}_Gerber.zip`)}, size: buf.length, b64: btoa(s) };
    `);
    // 客户端返回的文件名通常不带扩展名，这里统一补成 .zip
    const gerberName = gerber.name || `${BASE}_Gerber`;
    gerber.name = /\.zip$/i.test(gerberName) ? gerberName : `${gerberName}.zip`;
    save(gerber, `${BASE}_Gerber.zip`);

    console.log('导出 BOM ...');
    const bom = await exportBase64(`
        const f = await eda.pcb_ManufactureData.getBomFile(${JSON.stringify(`${BASE}_BOM`)}, 'csv');
        if (!f) return { error: 'getBomFile 返回空' };
        const buf = new Uint8Array(await f.arrayBuffer());
        let s = '';
        const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) {
            s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        }
        return { name: ${JSON.stringify(`${BASE}_BOM.csv`)}, size: buf.length, b64: btoa(s) };
    `);
    save(bom, `${BASE}_BOM.csv`);

    console.log('导出坐标文件 ...');
    const pnp = await exportBase64(`
        const f = await eda.pcb_ManufactureData.getPickAndPlaceFile(${JSON.stringify(`${BASE}_PnP`)}, 'csv', 'mm');
        if (!f) return { error: 'getPickAndPlaceFile 返回空' };
        const buf = new Uint8Array(await f.arrayBuffer());
        let s = '';
        const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) {
            s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        }
        return { name: ${JSON.stringify(`${BASE}_PnP.csv`)}, size: buf.length, b64: btoa(s) };
    `);
    save(pnp, `${BASE}_PnP.csv`);

    console.log('导出原理图 PNG ...');
    const png = await exportBase64(`
        const boards = await eda.dmt_Board.getAllBoardsInfo();
        const page = boards && boards[0] && boards[0].schematic && boards[0].schematic.page && boards[0].schematic.page[0];
        if (!page) return { error: '找不到原理图图页' };
        await eda.dmt_EditorControl.openDocument(page.uuid);
        await new Promise((r) => setTimeout(r, 1500));
        const f = await eda.sch_ManufactureData.getPngFile(${JSON.stringify(`${BASE}_Schematic`)}, { width: 4096 });
        if (!f) return { error: 'getPngFile 返回空' };
        const buf = new Uint8Array(await f.arrayBuffer());
        let s = '';
        const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) {
            s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        }
        return { name: ${JSON.stringify(`${BASE}_Schematic.png`)}, size: buf.length, b64: btoa(s) };
    `);
    save(png, `${BASE}_Schematic.png`);

    console.log('导出原理图 PDF ...');
    const pdf = await exportBase64(`
        const boards = await eda.dmt_Board.getAllBoardsInfo();
        const page = boards && boards[0] && boards[0].schematic && boards[0].schematic.page && boards[0].schematic.page[0];
        if (!page) return { error: '找不到原理图图页' };
        await eda.dmt_EditorControl.openDocument(page.uuid);
        await new Promise((r) => setTimeout(r, 1500));
        const f = await eda.sch_ManufactureData.getExportDocumentFile(
            ${JSON.stringify(`${BASE}_Schematic`)},
            'PDF',
            { theme: 'Default', size: 'Original Size' },
            'Current Schematic Page',
        );
        if (!f) return { error: 'getExportDocumentFile 返回空' };
        const buf = new Uint8Array(await f.arrayBuffer());
        let s = '';
        const CH = 0x8000;
        for (let i = 0; i < buf.length; i += CH) {
            s += String.fromCharCode.apply(null, buf.subarray(i, i + CH));
        }
        return { name: ${JSON.stringify(`${BASE}_Schematic.pdf`)}, size: buf.length, b64: btoa(s) };
    `);
    save(pdf, `${BASE}_Schematic.pdf`);

    console.log('\n生产文件已写入 hardware/production/');
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
