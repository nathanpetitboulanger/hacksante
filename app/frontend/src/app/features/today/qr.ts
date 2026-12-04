/**
 * Tiny QR Code encoder, computed on the device (no external service): byte mode, error
 * correction level L, versions 1 to 4 (up to 78 bytes, one Reed-Solomon block, no version
 * information). Enough for a short link. Follows ISO/IEC 18004 (structure after Nayuki's
 * reference implementation, MIT).
 */

/** Data and EC codewords per version at level L (v1–v4 have a single block). */
const L_BLOCKS: Record<number, { data: number; ec: number }> = {
  1: { data: 19, ec: 7 },
  2: { data: 34, ec: 10 },
  3: { data: 55, ec: 15 },
  4: { data: 80, ec: 20 },
};
/** Alignment pattern centre (v2–v4 have one, bottom-right). */
const ALIGN: Record<number, number | null> = { 1: null, 2: 18, 3: 22, 4: 26 };

export interface QrMatrix {
  size: number;
  /** modules[y][x], true = dark. */
  modules: boolean[][];
}

export function encodeQr(text: string): QrMatrix {
  const bytes = Array.from(new TextEncoder().encode(text));
  const version = [1, 2, 3, 4].find((v) => bytes.length <= L_BLOCKS[v].data - 2);
  if (!version) throw new Error('QR: text too long for versions 1-4');
  const { data: dataLen, ec: ecLen } = L_BLOCKS[version];

  // Bit stream: mode 0100 (byte), 8-bit count, data, terminator, pad bytes.
  const bits: number[] = [];
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4);
  push(bytes.length, 8);
  bytes.forEach((b) => push(b, 8));
  push(0, Math.min(4, dataLen * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) codewords.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; codewords.length < dataLen; pad ^= 0xec ^ 0x11) codewords.push(pad);
  const all = [...codewords, ...rsRemainder(codewords, rsDivisor(ecLen))];

  // Function patterns.
  const size = version * 4 + 17;
  const modules = grid(size, false);
  const fn = grid(size, false);
  const set = (x: number, y: number, dark: boolean) => {
    modules[y][x] = dark;
    fn[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ]) {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
  }
  const a = ALIGN[version];
  if (a !== null) {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) set(a + dx, a + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  drawFormat(0, size, set); // reserves the format areas (redrawn with the chosen mask)

  // Data, zigzag from the bottom-right corner, two columns at a time.
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fn[y][x] && i < all.length * 8) {
          modules[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }

  // Lowest-penalty mask.
  let best: boolean[][] = modules;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = modules.map((row) => row.slice());
    const setM = (x: number, y: number, dark: boolean) => (m[y][x] = dark);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) if (!fn[y][x] && maskBit(mask, x, y)) m[y][x] = !m[y][x];
    drawFormat(mask, size, setM);
    const score = penalty(m);
    if (score < bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return { size, modules: best };
}

/** SVG path ("M x y h1 v1 h-1 z" per dark module), quiet zone of `margin` modules. */
export function qrPath(qr: QrMatrix, margin = 4): string {
  let d = '';
  qr.modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x + margin} ${y + margin}h1v1h-1z`;
    }),
  );
  return d;
}

// ---------------------------------------------------------------------------

function grid(size: number, value: boolean): boolean[][] {
  return Array.from({ length: size }, () => new Array<boolean>(size).fill(value));
}

function drawFormat(mask: number, size: number, set: (x: number, y: number, dark: boolean) => void): void {
  const data = (0b01 << 3) | mask; // level L = 01
  let rem = data;
  for (let k = 0; k < 10; k++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (k: number) => ((bits >>> k) & 1) === 1;
  for (let k = 0; k <= 5; k++) set(8, k, bit(k));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let k = 9; k < 15; k++) set(14 - k, 8, bit(k));
  for (let k = 0; k < 8; k++) set(size - 1 - k, 8, bit(k));
  for (let k = 8; k < 15; k++) set(8, size - 15 + k, bit(k));
  set(8, size - 8, true); // dark module
}

function maskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

/** ISO penalty rules N1–N4 (runs, 2×2 blocks, finder-like patterns, dark balance). */
function penalty(m: boolean[][]): number {
  const size = m.length;
  let score = 0;
  const lines: boolean[][] = [...m, ...m[0].map((_, x) => m.map((row) => row[x]))];
  for (const line of lines) {
    let run = 1;
    for (let k = 1; k <= size; k++) {
      if (k < size && line[k] === line[k - 1]) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    const s = line.map((v) => (v ? '1' : '0')).join('');
    for (const p of ['10111010000', '00001011101']) {
      for (let at = s.indexOf(p); at !== -1; at = s.indexOf(p, at + 1)) score += 40;
    }
  }
  for (let y = 0; y < size - 1; y++)
    for (let x = 0; x < size - 1; x++) {
      const c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3;
    }
  const dark = m.reduce((n, row) => n + row.filter(Boolean).length, 0);
  const total = size * size;
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return score;
}

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let k = 7; k >= 0; k--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> k) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let k = 0; k < degree; k++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((coef, k) => (result[k] ^= gfMul(coef, factor)));
  }
  return result;
}
