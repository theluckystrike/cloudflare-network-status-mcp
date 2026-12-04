import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCloudflareIncidentDetails,
  getCloudflareStatusSummary,
  InputError,
  listCloudflareIncidents,
  listCloudflareMaintenances,
  searchCloudflareComponents,
} from '../dist/core.js';

const mockSummary = {
  page: { id: 'yh6f0r4529hb', name: 'Cloudflare', url: 'https://www.cloudflarestatus.com', updated_at: '2026-12-04T08:00:00Z' },
  status: { indicator: 'minor', description: 'Partially Degraded Service' },
  components: [
    { id: 'c1', name: 'Cloudflare Workers', status: 'operational', group: false },
    { id: 'c2', name: 'Frankfurt, Germany - (FRA)', status: 'under_maintenance', group: false },
    { id: 'g1', name: 'Europe', status: 'operational', group: true },
  ],
  incidents: [
    {
      id: 'cfinc01',
      name: 'Elevated latency in Central Europe',
      status: 'monitoring',
      impact: 'minor',
      created_at: '2026-12-04T07:00:00Z',
      components: [{ id: 'c2', name: 'Frankfurt, Germany - (FRA)', status: 'under_maintenance' }],
      incident_updates: [{ id: 'u1', status: 'monitoring', created_at: '2026-12-04T07:30:00Z', body: 'Traffic rerouted.' }],
    },
  ],
  scheduled_maintenances: [
    {
      id: 'cfm01',
      name: 'FRA (Frankfurt) scheduled maintenance',
      status: 'scheduled',
      impact: 'maintenance',
      created_at: '2026-12-04T05:00:00Z',
      components: [{ id: 'c2', name: 'Frankfurt, Germany - (FRA)', status: 'under_maintenance' }],
    },
  ],
};

const mockFetch = async (url) => {
  if (url.endsWith('/summary.json')) return JSON.stringify(mockSummary);
  if (url.endsWith('/components.json')) return JSON.stringify({ page: mockSummary.page, components: mockSummary.components });
  if (url.includes('/incidents')) return JSON.stringify({ incidents: mockSummary.incidents });
  if (url.includes('/scheduled-maintenances')) return JSON.stringify({ scheduled_maintenances: mockSummary.scheduled_maintenances });
  throw new Error('Unexpected URL: ' + url);
};

test('getCloudflareStatusSummary summarizes edge health', async () => {
  const res = await getCloudflareStatusSummary(mockFetch);
  assert.equal(res.total_components, 2);
  assert.equal(res.non_operational_count, 1);
  assert.equal(res.active_incident_count, 1);
});

test('searchCloudflareComponents filters PoPs and services', async () => {
  const res = await searchCloudflareComponents(mockFetch, { search: 'FRA' });
  assert.equal(res.total_matched, 1);
  assert.equal(res.components[0].status, 'under_maintenance');
});

test('listCloudflareIncidents and getCloudflareIncidentDetails work', async () => {
  const list = await listCloudflareIncidents(mockFetch, { active_only: true });
  assert.equal(list.returned_count, 1);
  const det = await getCloudflareIncidentDetails(mockFetch, { incident_id: 'cfinc01' });
  assert.equal(det.update_count, 1);
  await assert.rejects(() => getCloudflareIncidentDetails(mockFetch, { incident_id: 'notfound99' }), InputError);
});

test('listCloudflareMaintenances filters by IATA code', async () => {
  const res = await listCloudflareMaintenances(mockFetch, { scope: 'upcoming', search: 'FRA' });
  assert.equal(res.returned_count, 1);
});
