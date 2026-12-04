import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getCloudflareIncidentDetails,
  getCloudflareStatusSummary,
  InputError,
  listCloudflareIncidents,
  listCloudflareMaintenances,
  REPO,
  searchCloudflareComponents,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.1';

export const META = {
  alias: 'cloudflare-network-status',
  metaDescription:
    'Live Cloudflare global edge network status, PoP and core service health, incident timelines, and scheduled maintenances over MCP.',
  intro:
    'Live Cloudflare statuspage monitoring covering 300+ global edge datacenters, Workers, DNS, R2, WAF, incidents, and maintenances.',
};

export const TOOL_INFO = [
  {
    name: 'get_cloudflare_status_summary',
    blurb: 'Get live Cloudflare overall operational indicator, non-operational component counts, and active incidents.',
  },
  {
    name: 'search_cloudflare_components',
    blurb: 'Search Cloudflare edge PoPs and core services (Workers, DNS, R2, CDN) by name or status.',
  },
  {
    name: 'list_cloudflare_incidents',
    blurb: 'List active or recent Cloudflare network incidents filtered by status or impact severity.',
  },
  {
    name: 'get_cloudflare_incident_details',
    blurb: 'Retrieve the full incident update timeline and affected components for a Cloudflare incident ID.',
  },
  {
    name: 'list_cloudflare_maintenances',
    blurb: 'List upcoming, active, or recent Cloudflare edge datacenter and platform scheduled maintenances.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream Cloudflare status API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'get_cloudflare_status_summary',
    {
      title: 'Get Cloudflare status summary',
      description: 'Fetch live Cloudflare overall status indicator, operational vs degraded component counts, active incidents, and maintenance totals.',
      inputSchema: {},
      annotations: { title: 'Get Cloudflare status summary', ...RO },
    },
    wrap(() => getCloudflareStatusSummary(fetchText))
  );

  server.registerTool(
    'search_cloudflare_components',
    {
      title: 'Search Cloudflare components and PoPs',
      description: 'Search Cloudflare edge datacenters (e.g. FRA, SJC, LHR) and core services (Workers, DNS, R2, WAF) by keyword or status.',
      inputSchema: {
        search: z.string().optional().describe('Keyword or IATA code filter (e.g. "Workers", "DNS", "FRA", "Frankfurt").'),
        status: z.string().optional().describe('Status filter (e.g. "operational", "degraded_performance", "partial_outage", "under_maintenance").'),
        include_groups: z.boolean().optional().describe('Include regional parent groups in results (default false).'),
        limit: z.number().int().min(1).max(200).optional().describe('Maximum components to return (default 50, max 200).'),
      },
      annotations: { title: 'Search Cloudflare components and PoPs', ...RO },
    },
    wrap((a: any) => searchCloudflareComponents(fetchText, a))
  );

  server.registerTool(
    'list_cloudflare_incidents',
    {
      title: 'List Cloudflare incidents',
      description: 'List active or recent Cloudflare incidents with impact severity, affected components, and latest status update.',
      inputSchema: {
        active_only: z.boolean().optional().describe('Set true to return only unresolved active incidents (default false).'),
        impact: z.string().optional().describe('Filter by impact severity: "none", "minor", "major", or "critical".'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum incidents to return (default 15, max 50).'),
      },
      annotations: { title: 'List Cloudflare incidents', ...RO },
    },
    wrap((a: any) => listCloudflareIncidents(fetchText, a))
  );

  server.registerTool(
    'get_cloudflare_incident_details',
    {
      title: 'Get Cloudflare incident details',
      description: 'Retrieve full timeline updates and impacted components for a specific Cloudflare incident ID.',
      inputSchema: {
        incident_id: z.string().min(4).describe('Cloudflare incident ID returned by list_cloudflare_incidents.'),
      },
      annotations: { title: 'Get Cloudflare incident details', ...RO },
    },
    wrap((a: any) => getCloudflareIncidentDetails(fetchText, a))
  );

  server.registerTool(
    'list_cloudflare_maintenances',
    {
      title: 'List Cloudflare scheduled maintenances',
      description: 'List upcoming, active, or recent Cloudflare edge datacenter and platform scheduled maintenances.',
      inputSchema: {
        scope: z.enum(['upcoming', 'active', 'all']).optional().describe('Maintenance scope: "upcoming" (default), "active", or "all".'),
        search: z.string().optional().describe('Optional filter by city, IATA code, or component name (e.g. "LHR", "SIN").'),
        limit: z.number().int().min(1).max(50).optional().describe('Maximum maintenances to return (default 20, max 50).'),
      },
      annotations: { title: 'List Cloudflare scheduled maintenances', ...RO },
    },
    wrap((a: any) => listCloudflareMaintenances(fetchText, a))
  );

  return server;
}
