/**
 * Tiny MD5 (hex) — page-local, dependency-free.
 * Used to mirror the seeded trust-badge chain scheme client-side:
 * hash = md5(entity_id + badge_type + status + row_number).
 * Demo-grade only — production anchors to SHA-256 Merkle inclusion proofs.
 */

function rotl(x: number, c: number): number {
  return (x << c) | (x >>> (32 - c));
}

function md5cycle(state: number[], block: number[]): void {
  let [a, b, c, d] = state;
  const F = (x: number, y: number, z: number) => (x & y) | (~x & z);
  const G = (x: number, y: number, z: number) => (x & z) | (y & ~z);
  const H = (x: number, y: number, z: number) => x ^ y ^ z;
  const I = (x: number, y: number, z: number) => y ^ (x | ~z);
  const round = (fn: (x: number, y: number, z: number) => number, k: number, s: number, t: number, w: number) =>
    rotl(w + fn(b, c, d) + block[k] + t, s) + b;
  const K: [number, number, number, number][] = [
    [7, 0xd76aa478, 0, 0], [12, 0xe8c7b756, 1, 0], [17, 0x242070db, 2, 0], [22, 0xc1bdceee, 3, 0],
    [7, 0xf57c0faf, 4, 0], [12, 0x4787c62a, 5, 0], [17, 0xa8304613, 6, 0], [22, 0xfd469501, 7, 0],
    [7, 0x698098d8, 8, 0], [12, 0x8b44f7af, 9, 0], [17, 0xffff5bb1, 10, 0], [22, 0x895cd7be, 11, 0],
    [7, 0x6b901122, 12, 0], [12, 0xfd987193, 13, 0], [17, 0xa679438e, 14, 0], [22, 0x49b40821, 15, 0],
  ];
  for (let i = 0; i < 16; i++) { const [s, t, k] = K[i]; [a, b, c, d] = [d, round(F, k, s, t, a) | 0, b, c]; }
  const K2: [number, number][] = [
    [5, 0xf61e2562], [9, 0xc040b340], [14, 0x265e5a51], [20, 0xe9b6c7aa],
    [5, 0xd62f105d], [9, 0x02441453], [14, 0xd8a1e681], [20, 0xe7d3fbc8],
    [5, 0x21e1cde6], [9, 0xc33707d6], [14, 0xf4d50d87], [20, 0x455a14ed],
    [5, 0xa9e3e905], [9, 0xfcefa3f8], [14, 0x676f02d9], [20, 0x8d2a4c8a],
  ];
  for (let i = 0; i < 16; i++) { const [s, t] = K2[i]; const k = (5 * i + 1) % 16; [a, b, c, d] = [d, round(G, k, s, t, a) | 0, b, c]; }
  const K3: [number, number][] = [
    [4, 0xfffa3942], [11, 0x8771f681], [16, 0x6d9d6122], [23, 0xfde5380c],
    [4, 0xa4beea44], [11, 0x4bdecfa9], [16, 0xf6bb4b60], [23, 0xbebfbc70],
    [4, 0x289b7ec6], [11, 0xeaa127fa], [16, 0xd4ef3085], [23, 0x04881d05],
    [4, 0xd9d4d039], [11, 0xe6db99e5], [16, 0x1fa27cf8], [23, 0xc4ac5665],
  ];
  for (let i = 0; i < 16; i++) { const [s, t] = K3[i]; const k = (3 * i + 5) % 16; [a, b, c, d] = [d, round(H, k, s, t, a) | 0, b, c]; }
  const K4: [number, number][] = [
    [6, 0xf4292244], [10, 0x432aff97], [15, 0xab9423a7], [21, 0xfc93a039],
    [6, 0x655b59c3], [10, 0x8f0ccc92], [15, 0xffeff47d], [21, 0x85845dd1],
    [6, 0x6fa87e4f], [10, 0xfe2ce6e0], [15, 0xa3014314], [21, 0x4e0811a1],
    [6, 0xf7537e82], [10, 0xbd3af235], [15, 0x2ad7d2bb], [21, 0xeb86d391],
  ];
  for (let i = 0; i < 16; i++) { const [s, t] = K4[i]; const k = (7 * i) % 16; [a, b, c, d] = [d, round(I, k, s, t, a) | 0, b, c]; }
  state[0] = (state[0] + a) | 0;
  state[1] = (state[1] + b) | 0;
  state[2] = (state[2] + c) | 0;
  state[3] = (state[3] + d) | 0;
}

function utf8Bytes(str: string): number[] {
  return Array.from(new TextEncoder().encode(str));
}

/** MD5 hex digest of a UTF-8 string. Deterministic, demo-grade. */
export function md5Hex(input: string): string {
  const bytes = utf8Bytes(input);
  const n = bytes.length;
  // pad to 56 mod 64, then 8-byte little-endian bit length
  const padded = bytes.slice();
  padded.push(0x80);
  while (padded.length % 64 !== 56) padded.push(0);
  const bitLen = n * 8;
  for (let i = 0; i < 8; i++) padded.push((bitLen / 2 ** (8 * i)) & 0xff);

  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  const block = new Array<number>(16);
  for (let off = 0; off < padded.length; off += 64) {
    for (let j = 0; j < 16; j++) {
      block[j] =
        padded[off + j * 4] |
        (padded[off + j * 4 + 1] << 8) |
        (padded[off + j * 4 + 2] << 16) |
        (padded[off + j * 4 + 3] << 24);
    }
    md5cycle(state, block);
  }
  return state
    .map((w) => [0, 8, 16, 24].map((s) => ((w >>> s) & 0xff).toString(16).padStart(2, "0")).join(""))
    .join("");
}
