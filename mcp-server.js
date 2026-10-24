#!/usr/bin/env node
/**
 * dsh-lookhere — MCP stdio server for lookhere.help (AI 知识库客服).
 * Zero-dependency, NDJSON JSON-RPC 2.0 over stdin/stdout.
 *
 * API facts verified against the lookhere.help source:
 *   - Auth (owner endpoints): `Authorization: Bearer <JWT>`
 *   - POST /api/chat/:shareId  body { message, history? } → { job_id }  (async job)
 *   - GET  /api/chat/result/:jobId → { status: 'pending' } | { status: 'done', reply }
 *     (jobs are in-memory, TTL ~10 min)
 *   - GET  /api/bots            → owner's bots (auth)
 *   - GET  /api/bot/:shareId    → public bot info by share id
 *   - GET  /api/bots/:id/chats  → owner's chat logs for a bot (auth), latest 100
 */
import { createInterface } from 'node:readline';

const VERSION = '0.1.0';
const BASE = (process.env.LOOKHERE_BASE_URL || 'https://lookhere.help').replace(/\/+$/, '');
const TOKEN = process.env.LOOKHERE_TOKEN || '';

function authHeaders() {
  if (!TOKEN) throw new Error('LOOKHERE_TOKEN env var is required for owner endpoints (Authorization: Bearer <JWT>)');
  return { Authorization: `Bearer ${TOKEN}` };
}

async function api(method, path, body, headers = {}) {
  const h = { Accept: 'application/json', ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(BASE + path, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = (data && (data.error?.message || data.error)) || `HTTP ${res.status}`;
    throw new Error(`lookhere.help ${method} ${path} failed: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return data;
}

/**
 * Ask a bot and wait for the async job to finish (bounded polling).
 * Returns { job_id, status, reply }.
 */
async function askBot(shareId, question, history) {
  const submitted = await api('POST', `/api/chat/${encodeURIComponent(shareId)}`, {
    message: question,
    ...(history && Array.isArray(history) && history.length ? { history } : {}),
  });
  const jobId = submitted?.job_id ?? submitted?.jobId;
  if (!jobId) return submitted;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    const st = await api('GET', `/api/chat/result/${encodeURIComponent(jobId)}`);
    if (st?.status === 'done') return { job_id: jobId, status: 'done', reply: st.reply };
    if (st?.status !== 'pending') return { job_id: jobId, ...st };
  }
  return { job_id: jobId, status: 'timeout', hint: 'Job still pending after 60s — call chat_result with this job_id later.' };
}

const TOOLS = [
  {
    name: 'list_bots',
    description: '列出自己创建的所有知识库客服机器人（需要 LOOKHERE_TOKEN）',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_bot',
    description: '按分享 ID 公开查询一个机器人的信息（无需鉴权）',
    inputSchema: {
      type: 'object',
      properties: {
        shareId: { type: 'string', description: '机器人分享 ID（收银台/二维码链接里的那段）' },
      },
      required: ['shareId'],
    },
  },
  {
    name: 'ask_bot',
    description: '向某个知识库客服机器人提问，自动提交并轮询异步任务直到拿到回答（最长等 60 秒）',
    inputSchema: {
      type: 'object',
      properties: {
        shareId: { type: 'string', description: '机器人分享 ID' },
        question: { type: 'string', description: '访客问题（≤1000 字符）' },
        history: {
          type: 'array',
          description: '可选的对话历史 [{role, content}, ...]',
          items: {
            type: 'object',
            properties: {
              role: { type: 'string' },
              content: { type: 'string' },
            },
          },
        },
      },
      required: ['shareId', 'question'],
    },
  },
  {
    name: 'chat_result',
    description: '按 job_id 轮询一次问答任务结果（ask_bot 已内置等待，一般无需手动调用）',
    inputSchema: {
      type: 'object',
      properties: {
        jobId: { type: 'string', description: 'ask 提交后返回的任务 ID' },
      },
      required: ['jobId'],
    },
  },
  {
    name: 'bot_chats',
    description: '查看自己某个机器人的最近 100 条问答记录（需要 LOOKHERE_TOKEN）',
    inputSchema: {
      type: 'object',
      properties: {
        botId: { type: 'string', description: '机器人数字 ID（list_bots 返回中的 id）' },
      },
      required: ['botId'],
    },
  },
];

async function callTool(name, args) {
  switch (name) {
    case 'list_bots':
      return await api('GET', '/api/bots', undefined, authHeaders());
    case 'get_bot':
      return await api('GET', `/api/bot/${encodeURIComponent(args.shareId)}`);
    case 'ask_bot':
      return await askBot(args.shareId, args.question, args.history);
    case 'chat_result':
      return await api('GET', `/api/chat/result/${encodeURIComponent(args.jobId)}`);
    case 'bot_chats':
      return await api('GET', `/api/bots/${encodeURIComponent(args.botId)}/chats`, undefined, authHeaders());
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ---- MCP JSON-RPC over stdio (newline-delimited JSON) ----

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handleMessage(msg) {
  const { method, id, params } = msg;
  if (id === undefined || id === null) return null;

  const result = (r) => ({ jsonrpc: '2.0', id, result: r });
  const error = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

  try {
    switch (method) {
      case 'initialize':
        return result({
          protocolVersion: params?.protocolVersion ?? '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'dsh-lookhere', version: VERSION },
        });
      case 'ping':
        return result({});
      case 'tools/list':
        return result({ tools: TOOLS });
      case 'tools/call': {
        const name = params?.name;
        const toolArgs = params?.arguments ?? {};
        try {
          const out = await callTool(name, toolArgs);
          const text = typeof out === 'string' ? out : JSON.stringify(out, null, 2);
          return result({ content: [{ type: 'text', text }], isError: false });
        } catch (e) {
          return result({ content: [{ type: 'text', text: String(e.message || e) }], isError: true });
        }
      }
      default:
        return error(-32601, `Method not found: ${method}`);
    }
  } catch (e) {
    return error(-32603, String(e.message || e));
  }
}

let inFlight = 0;
let stdinClosed = false;
function maybeExit() {
  if (stdinClosed && inFlight === 0) process.exit(0);
}

const rl = createInterface({ input: process.stdin, terminal: false });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try { msg = JSON.parse(trimmed); } catch { return; }
  inFlight++;
  handleMessage(msg)
    .then((out) => { if (out) send(out); })
    .catch(() => {})
    .finally(() => { inFlight--; maybeExit(); });
});
rl.on('close', () => { stdinClosed = true; maybeExit(); });
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
