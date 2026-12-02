// Open Badges baking: the credential JWT goes in an iTXt chunk with keyword "openbadgecredential", before IEND.
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const KEYWORD = 'openbadgecredential';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Buffer): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

interface Chunk {
  type: string;
  start: number; // offset of the length field
  data: Buffer;
}

function* chunks(png: Buffer): Generator<Chunk> {
  if (png.length < 8 || !png.subarray(0, 8).equals(SIGNATURE)) throw new Error('Not a PNG');
  let at = 8;
  while (at + 12 <= png.length) {
    const length = png.readUInt32BE(at);
    const end = at + 12 + length;
    if (end > png.length) throw new Error('Truncated PNG chunk');
    yield { type: png.subarray(at + 4, at + 8).toString('latin1'), start: at, data: png.subarray(at + 8, at + 8 + length) };
    at = end;
  }
}

function chunk(type: string, data: Buffer): Buffer {
  const typed = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  typed.copy(out, 4);
  out.writeUInt32BE(crc32(typed), 8 + data.length);
  return out;
}

// iTXt: keyword \0, compression flag 0, method 0, empty language tag \0, empty translated keyword \0, UTF-8 text.
export function bakePng(png: Buffer, jwt: string): Buffer {
  const iend = [...chunks(png)].find((c) => c.type === 'IEND');
  if (!iend) throw new Error('PNG has no IEND chunk');
  const data = Buffer.concat([Buffer.from(`${KEYWORD}\0\0\0\0\0`, 'latin1'), Buffer.from(jwt, 'utf8')]);
  return Buffer.concat([png.subarray(0, iend.start), chunk('iTXt', data), png.subarray(iend.start)]);
}

// The baked credential, or null when the PNG has none.
export function readBakedPng(png: Buffer): string | null {
  const prefix = Buffer.from(`${KEYWORD}\0`, 'latin1');
  for (const c of chunks(png)) {
    if (c.type !== 'iTXt' || !c.data.subarray(0, prefix.length).equals(prefix)) continue;
    // Skip the compression flag and method, then the language tag and translated keyword (each \0-terminated).
    if (c.data[prefix.length] !== 0) return null; // a compressed credential isn't something bakePng writes
    let at = prefix.length + 2;
    for (let i = 0; i < 2; i++) {
      const zero = c.data.indexOf(0, at);
      if (zero < 0) return null;
      at = zero + 1;
    }
    return c.data.subarray(at).toString('utf8');
  }
  return null;
}
