import type { FetchText } from './types.js';

export const REPO = 'cloudflare-network-status-mcp';
export const BASE_URL = 'https://www.cloudflarestatus.com/api/v2';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface CfComponent {
  id: string;
  name: string;
  status: string;
  description?: string | null;
  group?: boolean;
  group_id?: string | null;
  updated_at?: string;
}

interface IncidentUpdate {
  id: string;
  status: string;
  body: string;
  created_at: string;
}

interface CfIncident {
  id: string;
  name: string;
  status: string;
  impact: string;
  created_at: string;
  updated_at?: string;
  started_at?: string;
  resolved_at?: string | null;
  shortlink?: string;
  components?: Array<{ id: string; name: string; status: string }>;
  incident_updates?: IncidentUpdate[];
}

interface CfMaintenance {
  id: string;
  name: string;
  status: string;
  impact: string;
  scheduled_for?: string;
  scheduled_until?: string;
  created_at: string;
  shortlink?: string;
  components?: Array<{ id: string; name: string; status: string }>;
}

interface SummaryPayload {
  page: { id: string; name: string; url: string; updated_at: string };
  status: { indicator: string; description: string };
  components?: CfComponent[];
  incidents?: CfIncident[];
  scheduled_maintenances?: CfMaintenance[];
}

async function fetchJson<T>(fetchText: FetchText, path: string, cacheTtl = 60): Promise<T> {
  const raw = await fetchText(`${BASE_URL}${path}`, { cacheTtl });
  return JSON.parse(raw) as T;
}

function summarizeIncident(inc: CfIncident) {
  const latest = inc.incident_updates?.[0];
  return {
    id: inc.id,
    name: inc.name,
    status: inc.status,
    impact: inc.impact,
    created_at: inc.created_at,
    updated_at: inc.updated_at ?? inc.created_at,
    resolved_at: inc.resolved_at ?? null,
    shortlink: inc.shortlink ?? null,
    affected_components: (inc.components ?? []).map((c) => c.name),
    latest_update: latest ? { status: latest.status, created_at: latest.created_at, body: latest.body } : null,
  };
}

export async function getCloudflareStatusSummary(fetchText: FetchText) {
  const data = await fetchJson<SummaryPayload>(fetchText, '/summary.json', 60);
  const comps = (data.components ?? []).filter((c) => !c.group);
  const statusCounts: Record<string, number> = {};
  const nonOperational: Array<{ name: string; status: string }> = [];

  for (const c of comps) {
    statusCounts[c.status] = (statusCounts[c.status] ?? 0) + 1;
    if (c.status !== 'operational') nonOperational.push({ name: c.name, status: c.status });
  }

  const activeIncidents = (data.incidents ?? []).map(summarizeIncident);
  const activeMaintenances = (data.scheduled_maintenances ?? []).length;

  return {
    summary: `Cloudflare status: ${data.status.description} (indicator: ${data.status.indicator}). ${comps.length - nonOperational.length}/${comps.length} components operational, ${nonOperational.length} non-operational, ${activeIncidents.length} active incidents, ${activeMaintenances} active/upcoming maintenances.`,
    page_name: data.page.name,
    page_url: data.page.url,
    updated_at: data.page.updated_at,
    indicator: data.status.indicator,
    description: data.status.description,
    total_components: comps.length,
    operational_components: comps.length - nonOperational.length,
    non_operational_count: nonOperational.length,
    non_operational_sample: nonOperational.slice(0, 30),
    component_status_counts: statusCounts,
    active_incident_count: activeIncidents.length,
    active_incidents: activeIncidents,
    scheduled_maintenance_count: activeMaintenances,
  };
}

export async function searchCloudflareComponents(
  fetchText: FetchText,
  args: { search?: string; status?: string; include_groups?: boolean; limit?: number }
) {
  const data = await fetchJson<{ components: CfComponent[]; page: { updated_at: string } }>(fetchText, '/components.json', 60);
  const searchFilter = args.search?.trim().toLowerCase();
  const statusFilter = args.status?.trim().toLowerCase();
  const limit = Math.min(Math.max(args.limit ?? 50, 1), 200);

  let comps = data.components ?? [];
  if (!args.include_groups) comps = comps.filter((c) => !c.group);
  if (statusFilter) comps = comps.filter((c) => c.status.toLowerCase() === statusFilter);
  if (searchFilter) {
    comps = comps.filter(
      (c) => c.name.toLowerCase().includes(searchFilter) || (c.description ?? '').toLowerCase().includes(searchFilter)
    );
  }

  const totalMatched = comps.length;
  const results = comps.slice(0, limit).map((c) => ({
    id: c.id,
    name: c.name,
    status: c.status,
    is_group: Boolean(c.group),
    description: c.description ?? null,
    updated_at: c.updated_at ?? null,
  }));

  return {
    summary: `Found ${totalMatched} Cloudflare components${statusFilter ? ` with status ${statusFilter}` : ''}${searchFilter ? ` matching "${searchFilter}"` : ''}. Returning ${results.length}.`,
    updated_at: data.page?.updated_at ?? null,
    total_matched: totalMatched,
    returned_count: results.length,
    components: results,
  };
}

export async function listCloudflareIncidents(
  fetchText: FetchText,
  args: { active_only?: boolean; impact?: string; limit?: number }
) {
  const path = args.active_only ? '/incidents/unresolved.json' : '/incidents.json';
  const data = await fetchJson<{ incidents: CfIncident[] }>(fetchText, path, 60);
  const impactFilter = args.impact?.trim().toLowerCase();
  const limit = Math.min(Math.max(args.limit ?? 15, 1), 50);

  let incs = data.incidents ?? [];
  if (impactFilter) incs = incs.filter((i) => i.impact.toLowerCase() === impactFilter);

  const sliced = incs.slice(0, limit).map(summarizeIncident);
  return {
    summary: `Found ${incs.length} ${args.active_only ? 'active' : 'recent'} Cloudflare incidents${impactFilter ? ` with impact ${impactFilter}` : ''}. Returning ${sliced.length}.`,
    active_only: Boolean(args.active_only),
    impact_filter: impactFilter ?? null,
    total_matched: incs.length,
    returned_count: sliced.length,
    incidents: sliced,
  };
}

export async function getCloudflareIncidentDetails(fetchText: FetchText, args: { incident_id: string }) {
  const id = args.incident_id.trim();
  if (!id || !/^[a-z0-9_-]{4,64}$/i.test(id)) {
    throw new InputError(`Invalid Cloudflare incident_id "${args.incident_id}". Use an ID from list_cloudflare_incidents.`);
  }
  const data = await fetchJson<{ incidents: CfIncident[] }>(fetchText, '/incidents.json', 60);
  const inc = (data.incidents ?? []).find((i) => i.id === id);
  if (!inc) {
    throw new InputError(`Cloudflare incident "${id}" not found in recent incidents history.`);
  }
  const updates = (inc.incident_updates ?? []).map((u) => ({
    id: u.id,
    status: u.status,
    created_at: u.created_at,
    body: u.body,
  }));

  return {
    summary: `Cloudflare incident "${inc.name}" (${inc.status}, impact: ${inc.impact}) has ${updates.length} timeline updates.`,
    id: inc.id,
    name: inc.name,
    status: inc.status,
    impact: inc.impact,
    created_at: inc.created_at,
    started_at: inc.started_at ?? inc.created_at,
    resolved_at: inc.resolved_at ?? null,
    shortlink: inc.shortlink ?? null,
    affected_components: (inc.components ?? []).map((c) => ({ id: c.id, name: c.name, status: c.status })),
    update_count: updates.length,
    updates,
  };
}

export async function listCloudflareMaintenances(
  fetchText: FetchText,
  args: { scope?: 'upcoming' | 'active' | 'all'; search?: string; limit?: number }
) {
  const scope = args.scope ?? 'upcoming';
  const path =
    scope === 'upcoming'
      ? '/scheduled-maintenances/upcoming.json'
      : scope === 'active'
        ? '/scheduled-maintenances/active.json'
        : '/scheduled-maintenances.json';
  const searchFilter = args.search?.trim().toLowerCase();
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 50);

  const data = await fetchJson<{ scheduled_maintenances: CfMaintenance[] }>(fetchText, path, 60);
  let items = data.scheduled_maintenances ?? [];
  if (searchFilter) {
    items = items.filter(
      (m) =>
        m.name.toLowerCase().includes(searchFilter) ||
        (m.components ?? []).some((c) => c.name.toLowerCase().includes(searchFilter))
    );
  }

  const sliced = items.slice(0, limit).map((m) => ({
    id: m.id,
    name: m.name,
    status: m.status,
    impact: m.impact,
    scheduled_for: m.scheduled_for ?? null,
    scheduled_until: m.scheduled_until ?? null,
    shortlink: m.shortlink ?? null,
    affected_components: (m.components ?? []).map((c) => c.name),
  }));

  return {
    summary: `Found ${items.length} Cloudflare scheduled maintenances (scope: ${scope}${searchFilter ? `, filter: "${searchFilter}"` : ''}). Returning ${sliced.length}.`,
    scope,
    search_filter: searchFilter ?? null,
    total_matched: items.length,
    returned_count: sliced.length,
    maintenances: sliced,
  };
}
