// Builds a factory snapshot from the entities of a D365FO Data Management package, in the browser or in Node.
//
// Nothing is inferred beyond what the package states. Where an operation names a capability or a
// resource type instead of a resource, the eligible resources are resolved the way the ERP relates them:
// effective group membership at the site, plus effective capability assignments.
import { effective, number, yes } from './core.js';

/** The entities the factory floor is built from: the file name DMF gives them in an English package, and the XML element that identifies them in any language. */
export const FACTORY_ENTITIES = [
  { name: 'Production units', element: 'PRODPRODUCTIONUNITENTITY', needed: true, for: 'production units (halls on the floor)' },
  { name: 'Resource groups', element: 'OPRESOPERATIONSRESOURCEGROUPENTITY', needed: true, for: 'resource groups and their site' },
  { name: 'Resource group membership', element: 'OPRESOPERATIONSRESOURCEGROUPASSIGNMENTENTITY', needed: true, for: 'which resource belongs to which group' },
  { name: 'Operations resource', element: 'OPRESOPERATIONSRESOURCEENTITY', needed: true, for: 'resources: machines, people, vendors' },
  { name: 'Operations resource capability assignment', element: 'OPRESOPERATIONSRESOURCECAPABILITYASSIGNMENTENTITY', needed: false, for: 'capabilities, to resolve route requirements' },
  { name: 'Resource calendar assignments', element: 'OPRESOPERATIONSRESOURCEWORKCALENDARASSIGNMENTENTITY', needed: false, for: 'resource calendars' },
  { name: 'Resource group calendar assignments', element: 'OPRESOPERATIONSRESOURCEGROUPWORKCALENDARASSIGNMENTENTITY', needed: false, for: 'group calendars' },
  { name: 'Operations', element: 'ROUTEOPERATIONENTITY', needed: false, for: 'operation names' },
  { name: 'Route headers', element: 'ROUTEHEADERENTITY', needed: false, for: 'route names' },
  { name: 'Route versions V2', element: 'ROUTEVERSIONV2ENTITY', needed: false, for: 'active, approved routes per product' },
  { name: 'Route operations V2', element: 'ROUTEROUTEOPERATIONENTITYV2', needed: false, for: 'the operation sequence of each route' },
  { name: 'Route operation properties V2', element: 'ROUTEOPERATIONPROPERTIESV2ENTITY', needed: false, for: 'setup and run times' },
  { name: 'Resource requirements for route operation properties', element: 'ROUTEOPERATIONPROPERTIESRESOURCEREQUIREMENTENTITY', needed: false, for: 'which resources can run each operation' },
  { name: 'Bill of materials versions V4', element: 'BOMBILLOFMATERIALSVERSIONV4ENTITY', needed: false, for: 'active BOMs of routed products' },
  { name: 'Bill of materials lines V3', element: 'BOMBILLOFMATERIALSLINEV3ENTITY', needed: false, for: 'materials and where they are consumed' },
];

/** Sites that have resource groups in the package, the busiest first. */
export function sitesOf(P) {
  const count = {};
  for (const g of P['Resource groups'] ?? []) if (g.OPERATIONALSITEID) count[g.OPERATIONALSITEID] = (count[g.OPERATIONALSITEID] ?? 0) + 1;
  return Object.entries(count).map(([id, groups]) => ({ id, groups })).sort((a, b) => b.groups - a.groups || a.id.localeCompare(b.id));
}

export function buildSnapshot(P, { site, company = null, date, source = 'dmf-package' }) {
  const rows = (name) => P[name] ?? [];
  /** Rows of an entity grouped by a key, in package order, so large packages are not scanned once per operation. */
  const grouped = (name, key) => { const m = new Map(); for (const r of rows(name)) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
  const warnings = [];
  const place = (warehouseId, locationId) => (warehouseId || locationId ? { warehouseId: warehouseId || null, locationId: locationId || null } : null);

  // ---- structure
  const productionUnits = rows('Production units').filter((u) => u.OPERATIONALSITEID === site).map((u) => ({ id: u.PRODUCTIONUNITID, name: u.NAME }));
  const groupRows = rows('Resource groups').filter((g) => g.OPERATIONALSITEID === site);
  const groupCalendar = Object.fromEntries(rows('Resource group calendar assignments').filter((c) => effective(c, date)).map((c) => [c.OPERATIONSRESOURCEGROUPID ?? c.GROUPID, c.WORKCALENDARID]));
  const resourceGroups = groupRows.map((g) => ({
    id: g.GROUPID, name: g.GROUPNAME, productionUnitId: g.PRODUCTIONUNITID || null, isWorkCell: yes(g.ISWORKCELL), calendarId: groupCalendar[g.GROUPID] ?? null,
    // Where the group receives components and where it leaves its output, as set on the resource group.
    input: place(g.INPUTWAREHOUSEID, g.INPUTWAREHOUSELOCATIONID), output: place(g.OUTPUTWAREHOUSEID, g.OUTPUTWAREHOUSELOCATIONID),
  }));
  if (resourceGroups.some((g) => !g.productionUnitId)) { productionUnits.push({ id: '(none)', name: 'No production unit' }); resourceGroups.forEach((g) => { g.productionUnitId ??= '(none)'; }); }

  const siteGroups = new Set(resourceGroups.map((g) => g.id));
  const membership = {};
  for (const m of rows('Resource group membership')) {
    if (!effective(m, date) || !siteGroups.has(m.OPERATIONSRESOURCEGROUPID)) continue;
    if (membership[m.OPERATIONSRESOURCEID]) warnings.push(`Resource ${m.OPERATIONSRESOURCEID} has more than one effective group at site ${site}; kept ${membership[m.OPERATIONSRESOURCEID]}.`);
    else membership[m.OPERATIONSRESOURCEID] = m.OPERATIONSRESOURCEGROUPID;
  }
  const capabilitiesOf = {};
  for (const c of rows('Operations resource capability assignment').filter((c) => effective(c, date))) (capabilitiesOf[c.OPERATIONSRESOURCEID] ??= []).push({ name: c.OPERATIONSRESOURCECAPABILITYNAME, level: number(c.LEVEL) ?? 0, priority: number(c.PRIORITY) ?? 0 });
  const calendarOf = Object.fromEntries(rows('Resource calendar assignments').filter((c) => effective(c, date)).map((c) => [c.OPERATIONSRESOURCEID, c.WORKCALENDARID]));

  const resources = rows('Operations resource').filter((r) => membership[r.RESOURCEID]).map((r) => ({
    id: r.RESOURCEID, name: r.RESOURCENAME, type: r.OPERATIONSRESOURCETYPE, groupId: membership[r.RESOURCEID],
    efficiency: number(r.EFFICIENCYPERCENTAGE), capacity: number(r.CAPACITY), capacityUnit: r.CAPACITYUNIT,
    finiteCapacity: yes(r.HASFINITESCHEDULINGCAPACITY), bottleneck: yes(r.ISBOTTLENECKRESOURCE), exclusive: yes(r.ISEXCLUSIVERESOURCE),
    capabilities: (capabilitiesOf[r.RESOURCEID] ?? []).map((c) => c.name), calendarId: calendarOf[r.RESOURCEID] ?? null,
    vendorAccount: r.VENDORACCOUNTNUMBER || null,
  }));
  const unassigned = rows('Operations resource').filter((r) => !membership[r.RESOURCEID]);

  // ---- routes
  const operationName = Object.fromEntries(rows('Operations').map((o) => [o.OPERATIONID, o.OPERATIONNAME || o.OPERATIONID]));
  const routeName = Object.fromEntries(rows('Route headers').map((r) => [r.ROUTEID, r.ROUTENAME]));
  // Operation relations by operation and route; rows without a route apply to every route.
  const relationKey = (r) => `${r.OPERATIONID ?? r.ROUTEOPERATIONID}\u0000${r.ROUTEID || ''}`;
  const propertiesByOperation = grouped('Route operation properties V2', relationKey);
  const requirementsByOperation = grouped('Resource requirements for route operation properties', relationKey);
  const operationsByRoute = grouped('Route operations V2', (r) => r.ROUTEID);
  const linesByBom = grouped('Bill of materials lines V3', (l) => l.BOMID);
  /** Most specific rows for an operation relation: route + item + site beats partial matches, which beat the general row. */
  function mostSpecific(byOperation, operationId, routeId, item) {
    let best = -1, picked = [];
    // Route rows always outrank general rows, so reading them first keeps the package order among equals.
    for (const row of [...(byOperation.get(`${operationId}\u0000${routeId}`) ?? []), ...(byOperation.get(`${operationId}\u0000`) ?? [])]) {
      if ((row.OPERATIONID ?? row.ROUTEOPERATIONID) !== operationId) continue;
      if ((row.ROUTEID && row.ROUTEID !== routeId) || (row.ITEMNUMBER && row.ITEMNUMBER !== item) || (row.PRODUCTIONSITEID && row.PRODUCTIONSITEID !== site)) continue;
      const score = (row.ROUTEID ? 4 : 0) + (row.ITEMNUMBER ? 2 : 0) + (row.PRODUCTIONSITEID ? 1 : 0);
      if (score > best) { best = score; picked = [row]; } else if (score === best) picked.push(row);
    }
    return picked;
  }
  function requirementOf(list) {
    const req = { resourceId: null, groupId: null, resourceType: null, capabilities: [] };
    for (const r of list) {
      if (r.REQUIREDOPERATIONSRESOURCEID) req.resourceId = r.REQUIREDOPERATIONSRESOURCEID;
      if (r.REQUIREDOPERATIONSRESOURCEGROUPID) req.groupId = r.REQUIREDOPERATIONSRESOURCEGROUPID;
      if (r.REQUIREDOPERATIONSRESOURCETYPE) req.resourceType = r.REQUIREDOPERATIONSRESOURCETYPE;
      if (r.REQUIREDCAPABILITYNAME) req.capabilities.push({ name: r.REQUIREDCAPABILITYNAME, minimumLevel: number(r.MINIMUMREQUIREDCAPABILITYLEVEL) ?? 0 });
      for (const other of ['REQUIREDSKILLID', 'REQUIREDCOURSEID', 'REQUIREDCERTIFICATETYPE', 'REQUIREDTITLEID']) if (r[other]) (req.other ??= []).push(`${other}=${r[other]}`);
    }
    return req;
  }
  function eligible(req) {
    return resources.filter((r) => {
      if (req.resourceId && r.id !== req.resourceId) return false;
      if (req.groupId && r.groupId !== req.groupId) return false;
      if (req.resourceType && r.type !== req.resourceType) return false;
      const owned = capabilitiesOf[r.id] ?? [];
      return req.capabilities.every((need) => owned.some((c) => c.name === need.name && c.level >= need.minimumLevel));
    }).map((r) => r.id);
  }
  function operationOf(row, routeId, item) {
    const props = mostSpecific(propertiesByOperation, row.OPERATIONID, routeId, item)[0] ?? {};
    const requirement = requirementOf(mostSpecific(requirementsByOperation, row.OPERATIONID, routeId, item));
    const toHours = number(props.OPERATIONSTIMETOHOURCONVERSIONFACTOR) || 1, quantity = number(props.PROCESSQUANTITY) || 1;
    return {
      operationId: row.OPERATIONID, name: operationName[row.OPERATIONID] ?? row.OPERATIONID,
      setupHours: (number(props.SETUPTIME) ?? 0) * toHours, runHoursPerUnit: ((number(props.PROCESSTIME) ?? 0) * toHours) / quantity,
      resourceQuantity: number(props.RESOURCEQUANTITY) ?? 1, costingResourceId: props.COSTINGOPERATIONRESOURCEID || null,
      requirement, eligibleResourceIds: eligible(requirement),
    };
  }
  const routes = [];
  for (const version of rows('Route versions V2')) {
    if (version.PRODUCTIONSITEID !== site || !yes(version.ISACTIVE) || !yes(version.ISAPPROVED)) continue;
    const ops = operationsByRoute.get(version.ROUTEID) ?? [];
    const operations = ops.filter((o) => o.OPERATIONPRIORITY === 'Primary').sort((a, b) => Number(a.OPERATIONNUMBER) - Number(b.OPERATIONNUMBER)).map((row) => ({
      number: Number(row.OPERATIONNUMBER), next: Number(row.NEXTROUTEOPERATIONNUMBER) || null, ...operationOf(row, version.ROUTEID, version.ITEMNUMBER),
      secondary: ops.filter((o) => o.OPERATIONNUMBER === row.OPERATIONNUMBER && o.OPERATIONPRIORITY !== 'Primary').map((s) => ({ priority: s.OPERATIONPRIORITY, ...operationOf(s, version.ROUTEID, version.ITEMNUMBER) })),
    }));
    for (const op of operations) if (!op.eligibleResourceIds.length) warnings.push(`Route ${version.ROUTEID} op ${op.number} (${op.operationId}): no eligible resource at site ${site}.`);
    routes.push({ id: version.ROUTEID, name: routeName[version.ROUTEID] || version.VERSIONNAME, productId: version.ITEMNUMBER, versionName: version.VERSIONNAME, operations });
  }

  // ---- bills of materials for the routed products
  const products = new Set(routes.map((r) => r.productId));
  const boms = [];
  for (const version of rows('Bill of materials versions V4')) {
    const item = version.MANUFACTUREDITEMNUMBER ?? version.ITEMNUMBER;
    if (!products.has(item) || !yes(version.ISACTIVE) || (version.PRODUCTIONSITEID && version.PRODUCTIONSITEID !== site)) continue;
    boms.push({ id: version.BOMID, productId: item, siteSpecific: Boolean(version.PRODUCTIONSITEID), lines: (linesByBom.get(version.BOMID) ?? []).map((l) => ({
      itemNumber: l.ITEMNUMBER, quantity: number(l.QUANTITY), per: number(l.QUANTITYDENOMINATOR) || 1, unit: l.PRODUCTUNITSYMBOL, operationNumber: Number(l.ROUTEOPERATIONNUMBER) || null, lineType: l.LINETYPE,
      warehouseId: l.CONSUMPTIONWAREHOUSEID || null, resourceConsumption: yes(l.ISRESOURCECONSUMPTIONUSED),
    })) });
  }

  return {
    meta: { source, company, site, effectiveDate: date, extractedAt: new Date().toISOString(),
      counts: { productionUnits: productionUnits.length, resourceGroups: resourceGroups.length, resources: resources.length, routes: routes.length, boms: boms.length },
      resourcesWithoutGroup: unassigned.length, warnings },
    productionUnits, resourceGroups, resources, routes, boms, productionOrders: [],
  };
}
