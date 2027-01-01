// Cor do personagem pelo Contra-regra: só organização, nunca alteração
// da ficha. Primeiro a cor favorita DECLARADA (description/personality/
// creator_notes/tags, EN/PT); favorito preto/branco/cinza não aplica
// direto. Sem favorito utilizável, a cor predominante saturada da foto,
// ignorando preto, branco e cinzas, com luminosidade ajustada para
// leitura no tema escuro mantendo o matiz. Cor manual do dono nunca é
// sobrescrita (a decisão mora na action de importação).

export interface FavoriteColor {
  name: string;
  hex: string | null; // null = declarado, mas não utilizável direto
  usable: boolean;
  source: string;
  evidence: string;
}

const NAMED: Record<string, string> = {
  red: "#e5484d", vermelho: "#e5484d", vermelha: "#e5484d",
  crimson: "#dc143c", carmesim: "#dc143c", scarlet: "#ff2400",
  escarlate: "#ff2400", burgundy: "#800020", bordo: "#800020",
  maroon: "#800000", wine: "#722f37", vinho: "#722f37",
  orange: "#f76b15", laranja: "#f76b15", amber: "#ffb224",
  ambar: "#ffb224", coral: "#ff7f50", peach: "#ffb59e", pessego: "#ffb59e",
  yellow: "#ffd60a", amarelo: "#ffd60a", amarela: "#ffd60a",
  gold: "#d4af37", dourado: "#d4af37", dourada: "#d4af37",
  green: "#30a46c", verde: "#30a46c", emerald: "#10b981",
  esmeralda: "#10b981", lime: "#a3e635", lima: "#a3e635",
  mint: "#6ee7b7", menta: "#6ee7b7", olive: "#808000", oliva: "#808000",
  teal: "#14b8a6", turquoise: "#2dd4bf", turquesa: "#2dd4bf",
  cyan: "#22d3ee", ciano: "#22d3ee", aqua: "#00d5d5",
  blue: "#3e8ef7", azul: "#3e8ef7", navy: "#1e3a8a",
  "azul marinho": "#1e3a8a", sky: "#38bdf8", "azul ceu": "#38bdf8",
  indigo: "#6366f1", anil: "#6366f1",
  purple: "#9d6bff", roxo: "#9d6bff", roxa: "#9d6bff",
  violet: "#8b5cf6", violeta: "#8b5cf6", lilac: "#c4a7e7",
  lilas: "#c4a7e7", lavender: "#b7a6e8", lavanda: "#b7a6e8",
  magenta: "#e93d82", pink: "#f472b6", rosa: "#f472b6",
  "hot pink": "#ff4fa3", "rosa choque": "#ff4fa3",
  brown: "#a16207", marrom: "#a16207", beige: "#d6c7a8", bege: "#d6c7a8",
  black: "#000000", preto: "#000000", preta: "#000000",
  white: "#ffffff", branco: "#ffffff", branca: "#ffffff",
  gray: "#808080", grey: "#808080", cinza: "#808080",
  silver: "#c0c0c0", prata: "#c0c0c0",
};
const UNUSABLE = new Set([
  "black", "preto", "preta", "white", "branco", "branca",
  "gray", "grey", "cinza", "silver", "prata",
]);

const normalize = (s: string) => s.toLowerCase()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const COLOR_NAMES = Object.keys(NAMED).sort((a, b) => b.length - a.length);
const COLOR_RE = COLOR_NAMES
  .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
// Cor de cabelo/olhos/roupa não é cor favorita.
const BODY_AFTER = /^\s+(hair|eyes?|fur|skin|shirt|dress|clothes|clothing|outfit|jacket|coat|hat|cabelo|olhos?|pelagem|pele|camisa|vestido|roupa|jaqueta|casaco|chapeu)\b/;

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0]
    : h < 180 ? [0, c, x] : h < 240 ? [0, x, c]
    : h < 300 ? [x, 0, c] : [c, 0, x];
  const part = (v: number) => Math.round((v + m) * 255)
    .toString(16).padStart(2, "0");
  return `#${part(r)}${part(g)}${part(b)}`;
}
function rgbToHsl(r: number, g: number, b: number):
  { h: number; s: number; l: number } {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === rn ? ((gn - bn) / d + (gn < bn ? 6 : 0))
    : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  h *= 60;
  return { h, s, l };
}
// Luminosidade legível no fundo escuro, mantendo o matiz.
export function adjustReadable(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const { h, s, l } = rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return hslToHex(h, Math.min(0.88, Math.max(s, 0.45)), Math.min(0.72, Math.max(0.58, l)));
}

export function findFavoriteColor(
  fields: { source: string; text: string }[],
  tags: string[] = [],
): FavoriteColor | null {
  const candidates: { source: string; text: string }[] = [
    ...fields,
    ...tags.map((t) => ({ source: "tags", text: t })),
  ];
  const patterns: RegExp[] = [
    // favorite/favourite color is X · cor favorita/preferida é X
    new RegExp(
      `(?:favou?rite|preferred)\\s+(?:colou?r)\\s*(?:is|:|=)?\\s*(${COLOR_RE})\\b`, "i"),
    new RegExp(
      `(?:cor\\s+)?(?:favorita|preferida)(?:\\s+cor)?(?:\\s+(?:dele|dela|do personagem|da personagem))?\\s*(?:e|:|=)?\\s*(${COLOR_RE})\\b`, "i"),
    new RegExp(
      `(?:favou?rite|preferred)\\s*[:=]\\s*(${COLOR_RE})\\b`, "i"),
    // tags: favorite-color:purple · cor-favorita-roxo
    new RegExp(
      `(?:favou?rite[-_ ]?colou?r|cor[-_ ]?(?:favorita|preferida))[-_ :=]+(${COLOR_RE})\\b`, "i"),
    // likes/loves purple · ama/adora/gosta de roxo · prefere roxo
    new RegExp(
      `(?:likes?|loves?|adores?|prefers?|ama|adora|gosta\\s+de|prefere)\\s+(?:the\\s+colou?r\\s+|a\\s+cor\\s+)?(${COLOR_RE})\\b`, "i"),
  ];
  for (const field of candidates) {
    if (!field.text.trim()) continue;
    const hay = normalize(field.text);
    for (const pattern of patterns) {
      for (const match of hay.matchAll(new RegExp(pattern.source, "gi"))) {
        const name = (match[1] ?? "").trim();
        const after = hay.slice((match.index ?? 0) + match[0].length);
        if (BODY_AFTER.test(after)) continue;
        // "favorite hair color" não conta.
        const before = hay.slice(Math.max(0, (match.index ?? 0) - 24),
          match.index ?? 0);
        if (/(hair|eye|cabelo|olhos?)\s*$/.test(before)) continue;
        const base = NAMED[name];
        if (!base) continue;
        const usable = !UNUSABLE.has(name);
        return {
          name,
          hex: usable ? adjustReadable(base) : null,
          usable,
          source: field.source,
          evidence: match[0].slice(0, 120),
        };
      }
    }
  }
  return null;
}

// ---------- cor predominante da foto (PNG) ----------
// Decodificador PNG mínimo (sem dependência): color types 0/2/3/4/6,
// 8/16 bits, sem interlace. Outro formato devolve null e o relatório
// diz que caiu no padrão — nunca chuta cor.
async function inflate(data: Uint8Array): Promise<Uint8Array | null> {
  try {
    const DS = (globalThis as unknown as {
      DecompressionStream?: typeof DecompressionStream;
    }).DecompressionStream;
    if (!DS) return null;
    const stream = new Blob([data as unknown as ArrayBuffer]).stream()
      .pipeThrough(new DS("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

export async function dominantColorFromImage(
  bytes: Uint8Array,
): Promise<string | null> {
  if (bytes.length < 8
    || bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e
    || bytes[3] !== 0x47) return null;
  let width = 0, height = 0, bitDepth = 8, colorType = 6, interlace = 0;
  let palette: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  let offset = 8;
  while (offset + 8 <= bytes.length) {
    const length = ((bytes[offset] ?? 0) << 24) | ((bytes[offset + 1] ?? 0) << 16)
      | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = ((data[0] ?? 0) << 24) | ((data[1] ?? 0) << 16)
        | ((data[2] ?? 0) << 8) | (data[3] ?? 0);
      height = ((data[4] ?? 0) << 24) | ((data[5] ?? 0) << 16)
        | ((data[6] ?? 0) << 8) | (data[7] ?? 0);
      bitDepth = data[8] ?? 8;
      colorType = data[9] ?? 6;
      interlace = data[12] ?? 0;
    } else if (type === "PLTE") palette = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    offset += 12 + length;
  }
  if (!width || !height || interlace !== 0
    || (bitDepth !== 8 && bitDepth !== 16)) return null;
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3
    : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (!channels) return null;
  const compressed = new Uint8Array(idat.reduce((n, c) => n + c.length, 0));
  let pos = 0;
  for (const chunk of idat) { compressed.set(chunk, pos); pos += chunk.length; }
  const raw = await inflate(compressed);
  if (!raw) return null;
  const bytesPerPixel = channels * (bitDepth / 8);
  const rowBytes = width * bytesPerPixel;
  if (raw.length < height * (rowBytes + 1)) return null;
  // Desfaz os filtros PNG linha a linha.
  const pixels = new Uint8Array(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (rowBytes + 1)] ?? 0;
    const rowStart = y * (rowBytes + 1) + 1;
    const outStart = y * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const value = raw[rowStart + x] ?? 0;
      const left = x >= bytesPerPixel ? (pixels[outStart + x - bytesPerPixel] ?? 0) : 0;
      const up = y > 0 ? (pixels[outStart - rowBytes + x] ?? 0) : 0;
      const upLeft = y > 0 && x >= bytesPerPixel
        ? (pixels[outStart - rowBytes + x - bytesPerPixel] ?? 0) : 0;
      let recon = value;
      if (filter === 1) recon = value + left;
      else if (filter === 2) recon = value + up;
      else if (filter === 3) recon = value + Math.floor((left + up) / 2);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left), pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        recon = value + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft);
      }
      pixels[outStart + x] = recon & 255;
    }
  }
  const sample = (index: number): number => {
    const at = index * (bitDepth / 8);
    return pixels[at] ?? 0; // 16 bits: byte alto basta para a cor
  };
  const totalPixels = width * height;
  const stride = Math.max(1, Math.floor(totalPixels / 120_000));
  // Agrupa por matiz (24 faixas), ignorando preto/branco/cinza.
  const bins = new Map<number, { score: number; r: number; g: number; b: number; w: number }>();
  for (let i = 0; i < totalPixels; i += stride) {
    const base = i * channels;
    let r = 0, g = 0, b = 0, a = 255;
    if (colorType === 3) {
      const idx = sample(base) * 3;
      if (!palette || idx + 2 >= palette.length) continue;
      r = palette[idx] ?? 0; g = palette[idx + 1] ?? 0; b = palette[idx + 2] ?? 0;
    } else if (colorType === 0) {
      r = g = b = sample(base);
    } else {
      r = sample(base); g = sample(base + 1); b = sample(base + 2);
      if (colorType === 6) a = sample(base + 3);
      if (colorType === 4) { r = g = b = sample(base); a = sample(base + 1); }
    }
    if (a < 128) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    if (max < 36 || min > 232) continue; // preto/branco fora
    const { h, s } = rgbToHsl(r, g, b);
    if (s < 0.18 || max - min < 28) continue; // cinza sem saturação fora
    const bin = Math.floor(h / 15) % 24;
    const weight = 0.35 + s;
    const acc = bins.get(bin) ?? { score: 0, r: 0, g: 0, b: 0, w: 0 };
    acc.score += weight;
    acc.r += r * weight; acc.g += g * weight; acc.b += b * weight;
    acc.w += weight;
    bins.set(bin, acc);
  }
  let best: { score: number; r: number; g: number; b: number; w: number } | null = null;
  for (const acc of bins.values()) {
    if (!best || acc.score > best.score) best = acc;
  }
  if (!best || best.w === 0) return null;
  const hex = `#${[best.r / best.w, best.g / best.w, best.b / best.w]
    .map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
  return adjustReadable(hex);
}
