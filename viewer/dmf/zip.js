// Minimal ZIP reader for Data management packages, using the browser's own DecompressionStream.
// Reads the central directory, then inflates only the entries asked for. Nothing leaves the page.

export const LIMIT = 200 * 1024 * 1024;   // refuse to inflate more than 200 MB in total

/** Lists the entries of a ZIP archive held in an ArrayBuffer: name → { method, size, compressedSize, offset }. */
export function listZip(buffer) {
  const v = new DataView(buffer);
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 22 - 65535); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('This file is not a ZIP package.');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const entries = new Map(), names = new TextDecoder('utf-8');
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('The ZIP directory is damaged.');
    const method = v.getUint16(p + 10, true), compressedSize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true);
    const nameLength = v.getUint16(p + 28, true), extraLength = v.getUint16(p + 30, true), commentLength = v.getUint16(p + 32, true), offset = v.getUint32(p + 42, true);
    const name = names.decode(new Uint8Array(buffer, p + 46, nameLength));
    // Entries are read by their file name only: no folders, no paths outside the package.
    if (!name.endsWith('/')) entries.set(name.split(/[\\/]/).pop(), { method, size, compressedSize, offset });
    p += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/**
 * Inflates one entry to bytes. Supports stored and deflated entries, as DMF writes them.
 * Never produces more than the size the ZIP directory states, so a crafted package cannot inflate without bound;
 * `head` stops after that many bytes, enough to see which entity a file holds.
 */
export async function readEntry(buffer, entry, head = Infinity) {
  const v = new DataView(buffer);
  if (entry.size > LIMIT) throw new Error('The package is too large to open in the browser (over 200 MB of XML).');
  if (v.getUint32(entry.offset, true) !== 0x04034b50) throw new Error('The ZIP entry is damaged.');
  const start = entry.offset + 30 + v.getUint16(entry.offset + 26, true) + v.getUint16(entry.offset + 28, true);
  const raw = new Uint8Array(buffer, start, entry.compressedSize);
  if (entry.method === 0) return raw.subarray(0, Math.min(raw.length, head));
  if (entry.method !== 8) throw new Error(`Unsupported ZIP compression method ${entry.method}.`);
  const want = Math.min(entry.size, head), out = new Uint8Array(want);
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > want) {
      await reader.cancel().catch(() => {});
      if (want === entry.size) throw new Error('A ZIP entry holds more than its directory states: the package is damaged.');
      out.set(value.subarray(0, want - n), n); n = want; break;
    }
    out.set(value, n); n += value.length;
  }
  return n === want ? out : out.subarray(0, n);
}

/** Reads the named files (without the .xml extension) from a package; returns name → bytes, skipping absent ones. */
export async function readPackageFiles(buffer, names) {
  const entries = listZip(buffer), out = {};
  let total = 0;
  for (const name of names) {
    const entry = entries.get(`${name}.xml`);
    if (!entry) continue;
    total += entry.size;
    if (total > LIMIT) throw new Error('The package is too large to open in the browser (over 200 MB of XML).');
    out[name] = await readEntry(buffer, entry);
  }
  return { files: out, entries: [...entries.keys()] };
}
