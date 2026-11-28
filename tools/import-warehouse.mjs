// Converts an extracted D365FO Data Management package of warehouse setup (XML) into warehouses.json.
//
//   node tools/import-warehouse.mjs <package-folder> <output-folder>
//
// The conversion itself lives in viewer/dmf/warehouse.js, which the browser uses for packages opened on the page.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadPackage } from './dmf.mjs';
import { WAREHOUSE_ENTITIES, buildWarehouses } from '../viewer/dmf/warehouse.js';

const [source, target] = process.argv.slice(2);
if (!source || !target) { console.error('Usage: node tools/import-warehouse.mjs <package-folder> <output-folder>'); process.exit(1); }

const result = buildWarehouses(await loadPackage(source, WAREHOUSE_ENTITIES.map((e) => e.name)));
if (!result) { console.error('The package has no warehouse locations.'); process.exit(1); }
await mkdir(target, { recursive: true });
await writeFile(join(target, 'warehouses.json'), JSON.stringify(result));
console.log(`Wrote ${join(target, 'warehouses.json')}: ${result.warehouses.length} warehouses, ${result.meta.locations} locations`);
for (const w of result.warehouses) console.log(`  ${w.id.padEnd(8)} ${String(w.locations.length).padStart(5)} locations${w.advanced ? '' : '  (no location profiles)'}`);
