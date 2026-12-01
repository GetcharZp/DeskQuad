// eda.mjs 是 EasyEDA 桥接服务的命令行封装
//
// 桥接服务由 easyeda-api skill 提供，端口在 49620-49629 之间自动选择。
// 用法：
//   node hardware/pcb/eda.mjs health
//   node hardware/pcb/eda.mjs windows
//   node hardware/pcb/eda.mjs select <windowId>
//   node hardware/pcb/eda.mjs exec --file hardware/pcb/snippets/xxx.js
//   node hardware/pcb/eda.mjs exec "return await eda.dmt_Project.getCurrentProjectInfo();"
//
// 代码片段在 EasyEDA 内以 async 函数体执行，必须用 return 返回结果。

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const PORTS = Array.from({ length: 10 }, (_, i) => 49620 + i);

// 在端口范围内找到正在运行的桥接服务
export async function findBridge() {
    for (const port of PORTS) {
        try {
            const res = await fetch(`http://127.0.0.1:${port}/health`, {
                signal: AbortSignal.timeout(800),
            });
            if (!res.ok) continue;
            const data = await res.json();
            if (data?.service === 'easyeda-bridge') return { port, health: data };
        } catch {
            // 端口没人监听，继续下一个
        }
    }
    return null;
}

// 调用桥接服务的 HTTP 接口，返回解析后的 JSON
export async function bridgeFetch(path, init = {}) {
    const hit = await findBridge();
    if (!hit) {
        throw new Error(
            '未找到 EasyEDA 桥接服务（已扫描 49620-49629）。' +
                '请在 C:/Users/zhaopan/.claude/skills/easyeda-api 下执行 node scripts/bridge-server.mjs，' +
                '并确认 EasyEDA 客户端已加载 run-api-gateway.eext 扩展。',
        );
    }

    const res = await fetch(`http://127.0.0.1:${hit.port}${path}`, init);
    const text = await res.text();
    let body;
    try {
        body = JSON.parse(text);
    } catch {
        body = { raw: text };
    }
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return body;
}

// 在 EasyEDA 里执行一段 JS，code 是 async 函数体
export async function execute(code, windowId) {
    const hit = await findBridge();
    if (!hit) {
        throw new Error('未找到 EasyEDA 桥接服务（已扫描 49620-49629）');
    }
    if (!hit.health.edaConnected) {
        throw new Error('桥接服务在运行，但没有 EDA 窗口连接，请检查 run-api-gateway.eext 扩展是否加载');
    }

    const payload = { code };
    if (windowId) payload.windowId = windowId;

    const body = await bridgeFetch('/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    if (body?.type === 'error' || body?.error) {
        throw new Error(body.error || 'EDA 执行返回错误');
    }
    return body?.result ?? body;
}

function print(value) {
    console.log(JSON.stringify(value, null, 2));
}

async function main(argv) {
    const [command, ...rest] = argv;

    switch (command) {
        case 'health': {
            const hit = await findBridge();
            if (!hit) {
                console.log('未找到桥接服务');
                process.exitCode = 1;
                return;
            }
            print({ port: hit.port, ...hit.health });
            return;
        }

        case 'windows':
            print(await bridgeFetch('/eda-windows'));
            return;

        case 'select': {
            const windowId = rest[0];
            if (!windowId) throw new Error('用法: eda.mjs select <windowId>');
            print(
                await bridgeFetch('/eda-windows/select', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ windowId }),
                }),
            );
            return;
        }

        case 'exec': {
            let code;
            if (rest[0] === '--file') {
                code = readFileSync(rest[1], 'utf8');
            } else if (rest[0]) {
                code = rest.join(' ');
            } else {
                throw new Error('用法: eda.mjs exec --file <path> | eda.mjs exec "<code>"');
            }
            print(await execute(code));
            return;
        }

        default:
            console.log(
                '用法:\n' +
                    '  node hardware/pcb/eda.mjs health\n' +
                    '  node hardware/pcb/eda.mjs windows\n' +
                    '  node hardware/pcb/eda.mjs select <windowId>\n' +
                    '  node hardware/pcb/eda.mjs exec --file <path>\n' +
                    '  node hardware/pcb/eda.mjs exec "<code>"',
            );
            if (command) process.exitCode = 1;
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main(process.argv.slice(2)).catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    });
}
