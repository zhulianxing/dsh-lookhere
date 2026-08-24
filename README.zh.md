# dsh-lookhere

[DSH](https://github.com/deepseek-ai/deepseek-harness) 插件：把 [lookhere.help](https://lookhere.help)（AI 知识库客服）封装为 MCP 工具。零依赖。

接口已对照 lookhere.help 源码核实：站长端点用 `Authorization: Bearer <JWT>` 鉴权；问答是异步任务——`POST /api/chat/:shareId`（body `{ message }`）立即返回 `{ job_id }`，再轮询 `GET /api/chat/result/:jobId`。`ask_bot` 已帮你做完这两步并最多等待 60 秒。

## 工具列表

| 工具 | 说明 |
| --- | --- |
| `list_bots()` | 列出自己创建的机器人（需鉴权） |
| `get_bot(shareId)` | 按分享 ID 公开查询机器人信息（免鉴权） |
| `ask_bot(shareId, question, history?)` | 向机器人提问；自动提交任务并轮询直到拿到回答 |
| `chat_result(jobId)` | 手动按 job_id 轮询一次任务结果 |
| `bot_chats(botId)` | 查看自己某个机器人的最近 100 条问答记录（需鉴权） |

## 安装

```bash
npx @deepseek-ai/dsh plugin --profile web add github:zhulianxing/dsh-lookhere
```

## 配置环境变量

- `LOOKHERE_TOKEN` — 站长端点（`list_bots`、`bot_chats`）**必填**；账号 JWT
- `LOOKHERE_BASE_URL` — 可选，覆盖默认 API 地址（默认 `https://lookhere.help`）

注意：服务端任务是内存态，TTL 约 10 分钟——过期 job_id 需重新提交问题。

## 许可证

MIT
