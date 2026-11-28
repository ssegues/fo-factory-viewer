// Node side of the DMF package reader: loads entity files from an extracted package folder.
// Parsing lives in viewer/dmf/core.js so the browser reads packages the same way.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { parseRecords, textOf } from '../viewer/dmf/core.js';
export { parseRecords, textOf, yes, number, effective } from '../viewer/dmf/core.js';

/** Loads the named entity files from an extracted package folder. Missing files yield empty arrays. */
export async function loadPackage(folder, names) {
  const present = new Set(await readdir(folder));
  const out = {};
  for (const name of names) {
    const file = `${name}.xml`;
    out[name] = present.has(file) ? parseRecords(textOf(await readFile(join(folder, file)))) : [];
  }
  return out;
}
