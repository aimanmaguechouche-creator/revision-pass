// Empreintes et compression des fichiers de sauvegarde. Rien ici ne touche au réseau.
const hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b instanceof Uint8Array ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer : b)].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(octets: Uint8Array): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', octets as BufferSource));
}

// MD5 (RFC 1321) : repli seulement si Drive ne renvoie pas d'empreinte SHA-256 (section 2.3 bis, point 5).
export function md5Hex(octets: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const n = octets.length;
  const total = ((n + 8) >> 6 << 6) + 64;
  const m = new Uint8Array(total);
  m.set(octets);
  m[n] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, (n * 8) >>> 0, true);
  dv.setUint32(total - 4, Math.floor((n * 8) / 2 ** 32), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const rol = (x: number, c: number): number => (x << c) | (x >>> (32 - c));
  for (let o = 0; o < total; o += 64) {
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i]! + dv.getUint32(o + g * 4, true)) | 0;
      A = D; D = C; C = B;
      B = (B + rol(F, S[(i >> 4) * 4 + (i % 4)]!)) | 0;
    }
    a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
  }
  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => ov.setUint32(i * 4, v >>> 0, true));
  return hex(out);
}

async function passer(octets: Uint8Array, flux: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const lecteur = new Blob([octets as BlobPart]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(lecteur).arrayBuffer());
}
export const compresser = (octets: Uint8Array): Promise<Uint8Array> => passer(octets, new CompressionStream('gzip'));
export const decompresser = (octets: Uint8Array): Promise<Uint8Array> => passer(octets, new DecompressionStream('gzip'));
