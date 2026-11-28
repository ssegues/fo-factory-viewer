// Reader for D365FO Data Management (DMF) export packages in XML format, shared by the browser and the Node tools.
// Each file is <Document><ENTITYNAME><FIELD>value</FIELD>…</ENTITYNAME>…</Document> with flat records.

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' };
const decode = (text) => text.replace(/&(?:lt|gt|quot|apos|amp);/g, (m) => ENTITIES[m]).replace(/&#(x?)([0-9a-fA-F]+);/g, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)));

/** Parses one DMF XML file into an array of flat records keyed by the upper-case field names. */
export function parseRecords(xml) {
  const body = xml.slice(xml.indexOf('<Document>') + 10);
  const records = [];
  const record = /<([A-Z0-9_]+)>([\s\S]*?)<\/\1>/g;
  const field = /<([A-Z0-9_]+)(?:\s*\/>|>([\s\S]*?)<\/\1>)/g;
  for (const match of body.matchAll(record)) {
    const row = {};
    for (const f of match[2].matchAll(field)) row[f[1]] = decode(f[2] ?? '');
    records.push(row);
  }
  return records;
}

/** Text of a package file: DMF writes entity files in UTF-8 and some header files in UTF-16 with a byte order mark. */
export function textOf(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  return new TextDecoder('utf-8').decode(bytes);   // strips a UTF-8 byte order mark
}

export const yes = (value) => value === 'Yes';
export const number = (value) => (value === '' || value == null ? null : Number(value));
/** DMF dates are local timestamps without offset; an all-1900 "to" date means open-ended. */
export function effective(row, on, from = 'VALIDFROM', to = 'VALIDTO') {
  const start = row[from]?.slice(0, 10) ?? '', end = row[to]?.slice(0, 10) ?? '';
  return (!start || start <= on) && (!end || end.startsWith('1900') || end >= on);
}
