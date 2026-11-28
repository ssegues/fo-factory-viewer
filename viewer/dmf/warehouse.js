// Builds warehouses.json from the warehouse setup entities of a D365FO Data Management package, in the browser or in Node.
//
// Only structure is read: locations with their zone, profile and type, and fixed product locations.
// Aisle, rack, shelf and bin are taken from the location when it states them; otherwise they are parsed
// from the location ID where it follows a recognised format, and `positionFrom` says which it was.
// Stock and warehouse work are not part of this package.
import { yes } from './core.js';

export const WAREHOUSE_ENTITIES = [
  { name: 'Warehouse locations', element: 'WMSWAREHOUSELOCATIONENTITY', needed: false, for: 'locations, for the warehouse page' },
  { name: 'Warehouse location profiles', element: 'WHSWAREHOUSELOCATIONPROFILEENTITY', needed: false, for: 'location types and licence plates' },
  { name: 'Warehouse zones', element: 'WHSWAREHOUSEZONEENTITY', needed: false, for: 'zones' },
  { name: 'Fixed product locations V2', element: 'WHSFIXEDPRODUCTWAREHOUSELOCATIONV2ENTITY', needed: false, for: 'fixed product locations' },
];

const FORMATS = [/^(\w{2})A(\d{2})R(\d+)S(\d+)B$/, /^(\d{2})-(\d{2})-(\d+)-(\d+)$/];
function position(l) {
  const stated = [l.WAREHOUSEAISLEID || l.WHSAISLEID, l.RACKID, l.SHELFID, l.BINID];
  for (const format of FORMATS) {
    const m = format.exec(l.WAREHOUSELOCATIONID);
    if (!m) continue;
    // Format "aisle A rack R shelf S bin B" numbers the bin after the shelf; "aisle-rack-shelf-bin" states it last.
    return { aisle: m[1], rack: Number(m[2]), shelf: Number(m[3]), bin: Number(m[4]), positionFrom: 'location-id' };
  }
  if (stated[0] && Number(stated[1]) > 0) return { aisle: stated[0], rack: Number(stated[1]), shelf: Number(stated[2]) || 1, bin: Number(stated[3]) || 1, positionFrom: 'location-fields' };
  return { positionFrom: null };
}
const ROLES = { ISDEFAULTRECEIPTWAREHOUSELOCATION: 'receipt', ISDEFAULTISSUEWAREHOUSELOCATION: 'issue', ISDEFAULTPRODUCTIONINPUTWAREHOUSELOCATION: 'productionInput',
  ISDEFAULTPRODUCTIONFINISHEDGOODSWAREHOUSELOCATION: 'productionOutput', ISDEFAULTFINALSHIPMENTWAREHOUSELOCATION: 'finalShipment', ISDEFAULTSORTINGWAREHOUSELOCATION: 'sorting' };

/** Returns null when the package has no warehouse locations. */
export function buildWarehouses(P, { source = 'dmf-package' } = {}) {
  const rows = (name) => P[name] ?? [];
  if (!rows('Warehouse locations').length) return null;
  const profiles = Object.fromEntries(rows('Warehouse location profiles').map((p) => [p.PROFILEID, { name: p.PROFILENAME, type: p.WAREHOUSELOCATIONTYPEID || null, licensePlates: yes(p.USELICENSEPLATETRACKING), mixedItems: yes(p.ISLOCATIONALLOWINGMIXEDITEMS) }]));
  const zones = Object.fromEntries(rows('Warehouse zones').map((z) => [z.ZONEID, { name: z.ZONENAME, group: z.WAREHOUSEZONEGROUPID || null }]));
  const fixed = {};
  for (const f of rows('Fixed product locations V2')) (fixed[`${f.WAREHOUSEID}/${f.WAREHOUSELOCATIONID}`] ??= []).push(f.ITEMNUMBER);
  const byWarehouse = {};
  for (const l of rows('Warehouse locations')) {
    const profile = profiles[l.WAREHOUSELOCATIONPROFILEID];
    (byWarehouse[l.WAREHOUSEID] ??= []).push({
      id: l.WAREHOUSELOCATIONID, zoneId: l.WAREHOUSEZONEID || null, profileId: l.WAREHOUSELOCATIONPROFILEID || null, type: profile?.type ?? null,
      ...position(l), defaultFor: Object.entries(ROLES).filter(([field]) => yes(l[field])).map(([, role]) => role),
      fixedItems: fixed[`${l.WAREHOUSEID}/${l.WAREHOUSELOCATIONID}`] ?? [],
    });
  }
  const warehouses = Object.entries(byWarehouse).map(([id, locations]) => ({ id, advanced: locations.some((l) => l.profileId), locations }))
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  return { meta: { source, extractedAt: new Date().toISOString(), warehouses: warehouses.length, locations: rows('Warehouse locations').length,
    note: 'Structure only. Warehouse names, stock by location and warehouse work are not in this package.' }, zones, profiles, warehouses };
}
