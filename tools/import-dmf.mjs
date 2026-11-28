// Converts an extracted D365FO Data Management package (XML) into a viewer snapshot.
//
//   node tools/import-dmf.mjs <package-folder> <output-folder> [--site 1] [--company USMF] [--date 2026-11-13]
//
// The conversion itself lives in viewer/dmf/factory.js, which the browser uses for packages opened on the page.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadPackage } from './dmf.mjs';
import { FACTORY_ENTITIES, buildSnapshot } from '../viewer/dmf/factory.js';

const args = process.argv.slice(2);
const flag = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const site = flag('site', '1');
const company = flag('company', 'USMF');
const date = flag('date', new Date().toISOString().slice(0, 10));
const [source, target] = args;
if (!source || !target) { console.error('Usage: node tools/import-dmf.mjs <package-folder> <output-folder> [--site 1] [--company USMF] [--date YYYY-MM-DD]'); process.exit(1); }

const P = await loadPackage(source, FACTORY_ENTITIES.map((e) => e.name));
const snapshot = buildSnapshot(P, { site, company, date });
// Orders come from a separate OData read; re-importing the structure keeps the ones already merged.
try {
  const previous = JSON.parse(await readFile(join(target, 'snapshot.json'), 'utf8'));
  if (previous.meta?.company === company && previous.meta?.site === site && previous.productionOrders?.length) { snapshot.productionOrders = previous.productionOrders; snapshot.meta.orders = previous.meta.orders; }
} catch { /* no earlier snapshot */ }
await mkdir(target, { recursive: true });
await writeFile(join(target, 'snapshot.json'), JSON.stringify(snapshot, null, 2));
console.log(`Wrote ${join(target, 'snapshot.json')}`);
console.log(snapshot.meta.counts, `| resources without a group at any site: ${snapshot.meta.resourcesWithoutGroup}`);
const { warnings } = snapshot.meta;
if (warnings.length) console.log(`${warnings.length} warning(s):\n  ` + warnings.join('\n  '));
