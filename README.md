# cloudflare-network-status-mcp

Live Cloudflare global edge network status, PoP and core service health, incident timelines, and scheduled datacenter maintenances over Model Context Protocol (MCP). Network engineers, SREs, and platform operators can query `www.cloudflarestatus.com/api/v2` with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://cloudflare-network-status-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `get_cloudflare_status_summary` | Get live Cloudflare overall operational indicator, non-operational component counts, and active incidents |
| `search_cloudflare_components` | Search Cloudflare edge PoPs and core services (Workers, DNS, R2, WAF) by keyword or status |
| `list_cloudflare_incidents` | List active or recent Cloudflare network incidents filtered by status or impact severity |
| `get_cloudflare_incident_details` | Retrieve the full incident update timeline and affected components for a Cloudflare incident ID |
| `list_cloudflare_maintenances` | List upcoming, active, or recent Cloudflare edge datacenter and platform scheduled maintenances |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "cloudflare-network-status": {
      "url": "https://cloudflare-network-status-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `www.cloudflarestatus.com/api/v2` with a polite `User-Agent` header (`mcpstamp-cloudflare-status/1.0 (hello@mcpstamp.com)`), a hard 12-second timeout, and automatic retry on transient 5xx or 429 errors. Cloudflare edge caching applies only to HTTP 2xx responses for 60 seconds, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates newer MCP protocol headers cleanly.

## More MCP servers and readiness check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.cloudflare-network-status-mcp) with hosted commercial servers and priority endpoints.
