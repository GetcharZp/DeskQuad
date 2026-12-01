// build.mjs 通过 EasyEDA 桥接服务创建 DeskQuad 底板工程
//
// 第一阶段只做「建工程 + 建板子」，不放置元件：
// 元件库的器件 UUID 需要联机搜索确认，硬编码会失效。
//
// 用法：
//   node hardware/pcb/build.mjs
//   node hardware/pcb/build.mjs --force-new   已有同名工程时再建一个新的

import { execute } from './eda.mjs';

const PROJECT_NAME = 'DeskQuad-Carrier-RevC';
const PROJECT_SLUG = 'deskquad-carrier-revc';
const forceNew = process.argv.includes('--force-new');

const script = `
const target = ${JSON.stringify(PROJECT_NAME)};
const forceNew = ${forceNew};
const current = await eda.dmt_Project.getCurrentProjectInfo();
if (current && current.friendlyName === target && !forceNew) {
    const boards = await eda.dmt_Board.getAllBoardsInfo();
    return {
        status: 'existing',
        project: current.uuid,
        friendlyName: current.friendlyName,
        boards: (boards || []).map((b) => ({
            name: b.name,
            schematic: b.schematic && b.schematic.uuid,
            pcb: b.pcb && b.pcb.uuid,
        })),
    };
}

const teams = await eda.dmt_Team.getAllTeamsInfo();
const team = (teams || []).find((t) => !String(t.name).includes('example-projects')) || (teams || [])[0];
if (!team) return { status: 'create-failed', message: '没有可用的团队/工作区' };

const uuid = await eda.dmt_Project.createProject(
    target,
    ${JSON.stringify(PROJECT_SLUG)},
    team.uuid,
    undefined,
    'ESP32-S3-N16R8 DeskQuad 四足机器人主控底板',
);
if (!uuid) return { status: 'create-failed', message: 'createProject 返回 undefined，检查当前登录环境是否允许新建工程' };

if (eda.dmt_Project.waitForReady) {
    try {
        await eda.dmt_Project.waitForReady(uuid, 60000);
    } catch (err) {
        // 旧版本没有 waitForReady，退化成固定等待
    }
}

const opened = await eda.dmt_Project.openProject(uuid);
await new Promise((r) => setTimeout(r, 1500));

const before = await eda.dmt_Board.getAllBoardsInfo();
let createdBoard = null;
if (!before || before.length === 0) {
    createdBoard = await eda.dmt_Board.createBoard();
}

const after = await eda.dmt_Board.getAllBoardsInfo();
return {
    status: 'created',
    project: uuid,
    opened: !!opened,
    createdBoard,
    boards: (after || []).map((b) => ({
        name: b.name,
        schematic: b.schematic && b.schematic.uuid,
        pcb: b.pcb && b.pcb.uuid,
    })),
};
`;

try {
    const result = await execute(script);
    console.log(JSON.stringify(result, null, 2));

    if (result?.status === 'created' || result?.status === 'existing') {
        console.log('\n工程已就绪。下一步：在 EasyEDA 里打开原理图，按 netlist.csv 放置元件。');
    }
} catch (err) {
    console.error(err.message);
    process.exitCode = 1;
}
