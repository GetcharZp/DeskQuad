// clean_netlabels.mjs 删除当前原理图页上的全部网络标签
//
// EasyEDA API 没有提供枚举网络标签的接口，但原理图源文件里每个网络标签
// 都是一条 type=ATTR、key=NET 的记录。这里从源文件里取出 id，再调用
// sch_PrimitiveAttribute.delete 删除，避免重新生成原理图时残留旧标签。
//
// 用法：
//   node hardware/pcb/clean_netlabels.mjs <P1.esch2 路径>

import { readFileSync } from 'node:fs';
import { execute } from './eda.mjs';

const src = process.argv[2];
if (!src) {
    console.error('用法: node hardware/pcb/clean_netlabels.mjs <P1.esch2>');
    process.exit(1);
}

// 源文件用 "|\n" 分隔记录，记录内部用 "||" 分隔元数据与数据
const records = readFileSync(src, 'utf8').split('|\n');
const ids = [];

for (const record of records) {
    const parts = record.split('||');
    if (parts.length < 2) continue;
    let meta;
    let data;
    try {
        meta = JSON.parse(parts[0]);
        data = JSON.parse(parts[1]);
    } catch {
        continue;
    }
    if (meta?.type === 'ATTR' && meta.id && data?.key === 'NET') ids.push(meta.id);
}

console.log(`源文件里找到 ${ids.length} 个网络标签`);

const CHUNK = 100;
let done = 0;
for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    // 该接口删除成功也会返回 false，返回值不可靠，按批次数量计进度
    await execute(`
        await eda.sch_PrimitiveAttribute.delete(${JSON.stringify(chunk)});
        return true;
    `);
    done += chunk.length;
    process.stdout.write(`\r  已处理 ${done}/${ids.length}`);
}
console.log('');
