# LookHere MCP — AI Knowledge Base & Customer Support

> Manage your LookHere helpbot and query your knowledge base via MCP. Let AI agents act as your support team.

## What It Is

LookHere turns any webpage/document into a Q&A bot. This MCP server exposes the full bot-management API so an AI agent can:

- Create new bots from your docs
- Manage knowledge sources
- Query bots for answers
- Review conversation logs

## Tools (6)

| Tool | What it does |
|---|---|
| `create_bot(name, sources)` | Create a new LookHere bot with document/URL sources |
| `add_source(bot_id, url_or_file)` | Add a document or webpage to existing bot knowledge |
| `ask_bot(bot_id, question)` | Query a bot — returns answer + source citations |
| `list_bots()` | List all your bots with stats |
| `get_bot(bot_id)` | Bot detail: sources, question count, last activity |
| `delete_bot(bot_id)` | Remove a bot |

## Quick Start

```bash
cd dsh-lookhere
node mcp-server.js
```

```json
{
  "mcpServers": {
    "lookhere": {
      "command": "node",
      "args": ["/absolute/path/to/mcp-server.js"],
      "env": {
        "LOOKHERE_API_KEY": "lk_your_key"
      }
    }
  }
}
```

## Use Cases

- **Support agent**: "Create a bot from our product docs and answer this customer question..."
- **Content pipeline**: "Turn our blog RSS into a weekly-updating Q&A bot"
- **Internal wiki**: "Ask our knowledge base: what's the refund policy?"

## Pricing

> **Developer revenue share: 80% on MCPize**

| Plan | Price | Includes |
|---|---|---|
| Free | $0 | 2 bots, 10 sources total |
| Pro | $12.99/mo | 20 bots, 200 sources, 10K queries/month |

---
**Requires**: Node 18+ (zero npm dependencies) | **Region**: Global
