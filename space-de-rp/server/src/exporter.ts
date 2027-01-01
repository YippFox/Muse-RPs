// Exportador de personagem nos formatos que os sites usam + formato
// próprio do Muse:
// - JSON (.json): Character Card V2 (spec chara_card_v2).
// - CharX (.charx): zip com card.json V3 (chara_card_v3) e a foto em
//   assets/icon/images/main.<ext>, referenciada em data.assets.
// - PNG (.png): foto parada com o card embutido nos chunks tEXt
//   "chara" (V2) e "ccv3" (V3), JSON em base64 — o mesmo padrão que o
//   importador deste Space e os sites leem.
// - Muse Model (.muse): pacote zip próprio com os arquivos usados no
//   Muse (IDENTITY.md, SOUL.md, FICHA.md, MEMORIA.md,
//   FALAS-INICIAIS.md, AVATAR.md quando existirem), foto parada e
//   animada, cor e manifest.json — reimporta aqui sem perda (o
//   contexto clássico vai verbatim em CONTEXTO.md e o pacote importado
//   inteiro em pacote.json).
// Exportar usa o conteúdo atual do personagem, sem inventar nem
// resumir: {char}/{user} vão como estão.
import {
  emptyPackage, parsePackage, type PackageLayers,
} from "./compiler";
import {
  baseReport, crc32, finalizeLayers, readZipEntries, slugify,
  type ImportReport,
} from "./importer";

export type ExportFormat = "charx" | "json" | "png" | "muse";
export const MUSE_FORMAT_NAME = "Muse Model";
export const MUSE_EXTENSION = "muse";

export interface ExportMedia {
  bytes: Uint8Array;
  ext: string; // png/jpg/gif/webp/mp4/webm
  kind: "image" | "video";
  slot: "padrao" | "personalizada";
}

export interface ExportSource {
  name: string;
  slug: string;
  color: string;
  replyStyle: string | null;
  versionId: string;
  versionCreatedAt: Date | null;
  // Contexto clássico (preset) ou montado do núcleo (importado).
  context: string;
  openings: string[];
  // Pacote por camadas quando o personagem veio de importação.
  pkg: PackageLayers | null;
  // Manifesto da última importação (creator/tags/notas), quando houver.
  importManifest: Record<string, unknown> | null;
  // Foto parada efetiva (poster quando a mídia em uso é animação).
  still: ExportMedia | null;
  // Animação efetiva (vídeo/GIF), quando houver.
  animated: ExportMedia | null;
  // Mídia do outro slot que não é nem a parada nem a animada efetiva
  // (ex.: foto padrão atrás de uma foto personalizada) — só o .muse
  // carrega, para a volta ser sem perda.
  extraMedia: ExportMedia[];
  // Foto parada convertida para PNG pelo navegador (canvas) quando a
  // guardada não é PNG ou mora só no cliente (poster embutido).
  clientStillPng: Uint8Array | null;
}

function effectiveStill(source: ExportSource): ExportMedia | null {
  if (source.still?.ext === "png") return source.still;
  if (source.clientStillPng) {
    return {
      bytes: source.clientStillPng, ext: "png", kind: "image",
      slot: source.still?.slot ?? "padrao",
    };
  }
  return source.still;
}

// ---------- zip (escrita, método stored) ----------
const encoder = new TextEncoder();

export function zipStore(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11)
    | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9)
    | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true); // versão mínima
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, entry.data.length, true);
    local.setUint32(22, entry.data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, entry.data);

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, entry.data.length, true);
    cen.setUint32(24, entry.data.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + entry.data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of all) { out.set(chunk, at); at += chunk.length; }
  return out;
}

// ---------- arquivos do Muse a partir do contexto ----------
export interface MuseFiles {
  identity: string; soul: string; ficha: string; memoria: string;
  avatar: string;
  // Seções não reconhecidas, na ordem, sem perder texto.
  extra: { title: string; text: string }[];
  // Texto antes da primeira seção reconhecida.
  preamble: string;
}

const SECTION_FILE: Record<string, keyof Omit<MuseFiles, "extra" | "preamble">> = {
  "IDENTIDADE": "identity", "IDENTITY": "identity",
  "ALMA / PERSONALIDADE": "soul", "ALMA": "soul", "VOZ": "soul",
  "PERSONALIDADE": "soul", "SOUL": "soul",
  "FICHA": "ficha",
  "MEMÓRIA": "memoria", "MEMORIA": "memoria",
  "AVATAR": "avatar",
};

// Contexto clássico é a concatenação dos arquivos com cabeçalhos
// "## SEÇÃO". Quebra de volta nos arquivos sem reescrever o texto.
export function splitContextFiles(context: string): MuseFiles {
  const files: MuseFiles = {
    identity: "", soul: "", ficha: "", memoria: "", avatar: "",
    extra: [], preamble: "",
  };
  const parts = context.split(/^##[ \t]+(.+?)[ \t]*$/m);
  // parts: [preâmbulo, título, corpo, título, corpo, ...]
  files.preamble = (parts[0] ?? "").trim();
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const title = (parts[i] ?? "").trim();
    const body = (parts[i + 1] ?? "").trim();
    if (!body) continue;
    const key = SECTION_FILE[title.toUpperCase()];
    if (key && !files[key]) files[key] = body;
    else files.extra.push({ title, text: body });
  }
  return files;
}

function museFilesOf(source: ExportSource): MuseFiles {
  if (source.pkg) {
    const core = source.pkg.coreFiles;
    return {
      identity: core.identity.trim(), soul: core.voice.trim(),
      ficha: core.ficha.trim(), memoria: core.memoriaBase.trim(),
      avatar: "", extra: [], preamble: "",
    };
  }
  return splitContextFiles(source.context);
}

// ---------- card padrão V2/V3 ----------
const asString = (v: unknown): string => (typeof v === "string" ? v : "");

function loreBookOf(pkg: PackageLayers): Record<string, unknown> | undefined {
  if (pkg.lorebook.length === 0) return undefined;
  const positionOut = (p: string) =>
    p === "before_char" ? "before_char" : "after_char";
  return {
    name: "Lorebook",
    description: "",
    scan_depth: pkg.loreSettings.scanDepth,
    token_budget: pkg.loreSettings.tokenBudget,
    recursive_scanning: pkg.loreSettings.recursiveScanning,
    extensions: {
      max_recursion_passes: pkg.loreSettings.maxRecursionPasses,
    },
    entries: pkg.lorebook.map((e, i) => ({
      keys: e.keys,
      secondary_keys: e.secondaryKeys,
      content: e.content,
      extensions: {
        selective_logic: e.selectiveLogic,
        position: e.position,
        depth: e.depth,
        scan_depth: e.scanDepth,
        probability: e.probability,
        use_probability: e.useProbability,
        recursive: e.recursive,
        exclude_recursion: e.excludeRecursion,
        prevent_recursion: e.preventRecursion,
        delay_until_recursion: e.delayUntilRecursion,
        unsupported: e.unsupported,
      },
      enabled: e.enabled,
      insertion_order: e.order,
      case_sensitive: e.caseSensitive,
      name: e.name,
      priority: e.priority,
      id: i + 1,
      comment: e.name,
      selective: e.selective,
      constant: e.constant,
      position: positionOut(e.position),
      match_whole_words: e.matchWholeWords,
    })),
  };
}

export function buildCard(source: ExportSource, spec: "v2" | "v3",
  assetPath: string | null): Record<string, unknown> {
  const pkg = source.pkg;
  const files = museFilesOf(source);
  const manifest = source.importManifest ?? {};
  // Descrição: a ficha; identidade/memória/avatar e seções extras do
  // preset clássico vão junto, sem resumir, para nada se perder no
  // card. Personagem importado já tem a ficha como description.
  const description = pkg
    ? files.ficha
    : [files.preamble, files.identity, files.ficha, files.memoria,
      files.avatar,
      ...files.extra.map((s) => `## ${s.title}\n\n${s.text}`)]
      .filter((t) => t.trim()).join("\n\n") || source.context.trim();
  const instructions = pkg?.importedInstructions ?? [];
  const bySource = (re: RegExp) =>
    instructions.find((i) => re.test(i.source))?.text ?? "";
  const systemPrompt = bySource(/^system_prompt$/i);
  const postHistory = bySource(/^post_history_instructions$/i);
  const depthPrompt = bySource(/depth_prompt/i);
  const tags = Array.isArray(manifest.tags)
    ? manifest.tags.map(String) : [];
  const extensions: Record<string, unknown> = {
    // Volta exata da cor/slug ao reimportar aqui; sites ignoram.
    muse: { slug: source.slug, color: source.color, app: "space-de-rp" },
  };
  if (depthPrompt) {
    extensions.depth_prompt = { prompt: depthPrompt, depth: 4, role: "system" };
  }
  const data: Record<string, unknown> = {
    name: source.name,
    description,
    personality: files.soul,
    scenario: pkg ? (pkg.scenarios[0] ?? pkg.origin.summary) : "",
    first_mes: source.openings[0] ?? "",
    alternate_greetings: source.openings.slice(1),
    mes_example: pkg?.examples ?? "",
    creator_notes: asString(manifest.creatorNotes),
    system_prompt: systemPrompt,
    post_history_instructions: postHistory,
    tags,
    creator: asString(manifest.creator),
    character_version: asString(manifest.characterVersion)
      || `muse-${source.versionId.slice(0, 8)}`,
    extensions,
  };
  const book = pkg ? loreBookOf(pkg) : undefined;
  if (book) data.character_book = book;
  if (spec === "v3") {
    const nowSecs = Math.floor(Date.now() / 1000);
    data.nickname = asString(manifest.nickname);
    data.group_only_greetings = [];
    data.assets = assetPath && source.still
      ? [{
        type: "icon",
        uri: `embeded://${assetPath}`,
        name: "main",
        ext: source.still.ext === "jpg" ? "jpeg" : source.still.ext,
      }]
      : [];
    data.creation_date = source.versionCreatedAt
      ? Math.floor(source.versionCreatedAt.getTime() / 1000) : nowSecs;
    data.modification_date = nowSecs;
  }
  return spec === "v3"
    ? { spec: "chara_card_v3", spec_version: "3.0", data }
    : { spec: "chara_card_v2", spec_version: "2.0", data };
}

// ---------- PNG com card embutido ----------
function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(encoder.encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

// Troca os chunks chara/ccv3 existentes pelos novos, logo após o
// IHDR, sem tocar nos pixels.
export function embedPngCard(png: Uint8Array, v2: unknown, v3: unknown): Uint8Array {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 8 || signature.some((b, i) => png[i] !== b)) {
    throw new Error("A foto parada não é PNG; não dá para embutir o card nela.");
  }
  const decoder = new TextDecoder("latin1");
  const kept: Uint8Array[] = [png.subarray(0, 8)];
  let offset = 8;
  let inserted = false;
  const textChunk = (keyword: string, card: unknown) => pngChunk("tEXt",
    encoder.encode(`${keyword}\0${bytesToB64(encoder.encode(JSON.stringify(card)))}`));
  while (offset + 8 <= png.length) {
    const length = ((png[offset] ?? 0) << 24) | ((png[offset + 1] ?? 0) << 16)
      | ((png[offset + 2] ?? 0) << 8) | (png[offset + 3] ?? 0);
    const type = decoder.decode(png.subarray(offset + 4, offset + 8));
    const end = Math.min(offset + 12 + length, png.length);
    let drop = false;
    if (type === "tEXt" || type === "iTXt" || type === "zTXt") {
      const chunk = png.subarray(offset + 8, offset + 8 + length);
      const nul = chunk.indexOf(0);
      const keyword = nul > 0 ? decoder.decode(chunk.subarray(0, nul)) : "";
      drop = keyword === "chara" || keyword === "ccv3";
    }
    if (!drop) kept.push(png.subarray(offset, end));
    if (type === "IHDR" && !inserted) {
      kept.push(textChunk("chara", v2), textChunk("ccv3", v3));
      inserted = true;
    }
    offset = end;
    if (type === "IEND") break;
  }
  if (!inserted) throw new Error("PNG sem IHDR válido; não dá para embutir o card.");
  const out = new Uint8Array(kept.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of kept) { out.set(chunk, at); at += chunk.length; }
  return out;
}

// ---------- pacote Muse Model (.muse) ----------
export interface MuseManifest {
  format: "muse-model";
  formatVersion: 1;
  name: string;
  slug: string;
  color: string;
  replyStyle: string | null;
  versionId: string;
  exportedAt: string;
  openings: string[];
  files: string[];
  media: {
    still: { file: string; slot: string; kind: string } | null;
    animated: { file: string; slot: string; kind: string } | null;
    extra: { file: string; slot: string; kind: string }[];
  };
  // "classico" = preset (CONTEXTO.md verbatim); "pacote" = importado
  // (pacote.json com as camadas inteiras).
  kind: "classico" | "pacote";
}

export function buildMusePackage(source: ExportSource): Uint8Array {
  const files = museFilesOf(source);
  const entries: { name: string; data: Uint8Array }[] = [];
  const fileNames: string[] = [];
  const addText = (name: string, text: string) => {
    if (!text.trim()) return;
    entries.push({ name, data: encoder.encode(text.endsWith("\n") ? text : `${text}\n`) });
    fileNames.push(name);
  };
  addText("IDENTITY.md", files.identity);
  addText("SOUL.md", files.soul);
  addText("FICHA.md", files.ficha);
  addText("MEMORIA.md", files.memoria);
  addText("AVATAR.md", files.avatar);
  if (source.openings.length > 0) {
    addText("FALAS-INICIAIS.md", source.openings.join("\n\n---\n\n"));
  }
  // Volta sem perda: contexto clássico verbatim ou pacote inteiro.
  if (source.pkg) {
    entries.push({
      name: "pacote.json",
      data: encoder.encode(JSON.stringify(source.pkg, null, 2)),
    });
    fileNames.push("pacote.json");
  } else {
    entries.push({ name: "CONTEXTO.md", data: encoder.encode(source.context) });
    fileNames.push("CONTEXTO.md");
  }
  const mediaOf = (media: ExportMedia | null, base: string) => {
    if (!media) return null;
    const file = `assets/${base}.${media.ext}`;
    entries.push({ name: file, data: media.bytes });
    return { file, slot: media.slot, kind: media.kind };
  };
  const still = mediaOf(effectiveStill(source), "foto-parada");
  const animated = mediaOf(source.animated, "foto-animada");
  const extra = source.extraMedia
    .map((m) => mediaOf(m, `midia-${m.slot}`))
    .filter((m): m is NonNullable<typeof m> => m !== null);
  const manifest: MuseManifest = {
    format: "muse-model",
    formatVersion: 1,
    name: source.name,
    slug: source.slug,
    color: source.color,
    replyStyle: source.replyStyle,
    versionId: source.versionId,
    exportedAt: new Date().toISOString(),
    openings: source.openings,
    files: fileNames,
    media: { still, animated, extra },
    kind: source.pkg ? "pacote" : "classico",
  };
  entries.unshift({
    name: "manifest.json",
    data: encoder.encode(JSON.stringify(manifest, null, 2)),
  });
  return zipStore(entries);
}

export interface MusePackage {
  manifest: MuseManifest;
  // Contexto clássico verbatim (preset), quando kind=classico.
  classicContext: string | null;
  // Camadas restauradas (pacote.json ou montadas dos arquivos .md).
  layers: PackageLayers | null;
  defaultMedia: { bytes: Uint8Array; ext: string; kind: string } | null;
  customMedia: { bytes: Uint8Array; ext: string; kind: string } | null;
  report: ImportReport;
}

const extOf = (file: string) =>
  (file.split(".").pop() ?? "").toLowerCase();

// É um pacote Muse? (manifest.json com format muse-model na raiz)
export async function peekMuseManifest(bytes: Uint8Array): Promise<boolean> {
  try {
    const { files } = await readZipEntries(bytes, "Muse Model",
      (name) => name === "manifest.json");
    const raw = files.get("manifest.json");
    if (!raw) return false;
    const manifest = JSON.parse(new TextDecoder().decode(raw)) as
      Record<string, unknown>;
    return manifest.format === "muse-model";
  } catch {
    return false;
  }
}

export async function parseMusePackage(bytes: Uint8Array): Promise<MusePackage> {
  const { files, entries } = await readZipEntries(bytes, "Muse Model",
    () => true);
  const decoder = new TextDecoder();
  const manifestRaw = files.get("manifest.json");
  if (!manifestRaw) {
    throw new Error("Pacote Muse inválido: sem manifest.json na raiz.");
  }
  let manifest: MuseManifest;
  try {
    manifest = JSON.parse(decoder.decode(manifestRaw)) as MuseManifest;
  } catch {
    throw new Error("Pacote Muse inválido: manifest.json não é JSON válido.");
  }
  if (manifest.format !== "muse-model" || !manifest.name?.trim()) {
    throw new Error("Pacote Muse inválido: manifest.json sem format muse-model ou sem nome.");
  }
  const report = baseReport("muse-model");
  const textOf = (name: string) => {
    const raw = files.get(name);
    return raw ? decoder.decode(raw) : "";
  };
  const present = ["IDENTITY.md", "SOUL.md", "FICHA.md", "MEMORIA.md",
    "FALAS-INICIAIS.md", "AVATAR.md", "CONTEXTO.md", "pacote.json"]
    .filter((name) => files.has(name));
  report.mapped.push(
    `pacote Muse Model (.muse) → ${present.join(", ") || "sem arquivos"} `
    + `(${entries.length} entrada(s) no zip)`);
  const openings = Array.isArray(manifest.openings)
    ? manifest.openings.map(String).filter((o) => o.trim())
    : textOf("FALAS-INICIAIS.md").split(/\n---\n/)
      .map((o) => o.trim()).filter(Boolean);

  let classicContext: string | null = null;
  let layers: PackageLayers | null = null;
  const pacoteRaw = textOf("pacote.json");
  if (pacoteRaw.trim()) {
    layers = parsePackage(pacoteRaw);
    if (!layers) {
      throw new Error("Pacote Muse inválido: pacote.json não é um pacote de personagem legível.");
    }
    if (openings.length > 0) layers.greetings = openings;
    report.mapped.push("pacote.json → camadas do personagem restauradas inteiras (núcleo, instruções, lorebook, Contra-regra)");
  } else if (files.has("CONTEXTO.md")) {
    classicContext = textOf("CONTEXTO.md");
    if (!classicContext.trim()) {
      throw new Error("Pacote Muse inválido: CONTEXTO.md vazio.");
    }
    report.mapped.push("CONTEXTO.md → contexto do preset restaurado verbatim, sem perda");
  } else {
    // Pacote montado à mão só com os arquivos .md do Muse.
    layers = emptyPackage();
    layers.coreFiles.identity = textOf("IDENTITY.md").trim()
      || `# IDENTIDADE\n\n- **Name:** ${manifest.name}`;
    layers.coreFiles.voice = textOf("SOUL.md").trim();
    layers.coreFiles.ficha = textOf("FICHA.md").trim();
    layers.coreFiles.memoriaBase = textOf("MEMORIA.md").trim();
    layers.greetings = openings;
    finalizeLayers(layers, report);
    report.mapped.push("arquivos .md → núcleo do personagem (IDENTITY/SOUL/FICHA/MEMORIA)");
  }
  if (openings.length > 0) {
    report.mapped.push(`FALAS-INICIAIS.md/manifest → ${openings.length} abertura(s)`);
  }
  if (manifest.color) {
    report.mapped.push(`manifest.json → cor do personagem ${manifest.color}`);
  }

  // Mídia de volta aos slots: foto parada/animada + extras, cada uma
  // no slot de onde saiu (padrão × personalizada).
  let defaultMedia: MusePackage["defaultMedia"] = null;
  let customMedia: MusePackage["customMedia"] = null;
  const slots = [manifest.media?.still, manifest.media?.animated,
    ...(manifest.media?.extra ?? [])]
    .filter((m): m is NonNullable<typeof m> => Boolean(m?.file));
  for (const slot of slots) {
    const raw = files.get(slot.file);
    if (!raw) {
      report.unsupported.push(`mídia do pacote ausente no zip (${slot.file}); não aplicada`);
      continue;
    }
    const media = { bytes: raw, ext: extOf(slot.file), kind: slot.kind };
    if (slot.slot === "personalizada") customMedia = media;
    else defaultMedia = media;
    report.mapped.push(`${slot.file} → mídia ${slot.slot} do personagem`);
  }
  const known = new Set(["manifest.json", ...present,
    ...slots.map((s) => s.file)]);
  const extras = entries.filter((name) => !known.has(name) && !name.endsWith("/"));
  if (extras.length > 0) {
    report.unsupported.push(
      `entradas do pacote preservadas inativas no original (${extras.slice(0, 12).join(", ")})`);
  }
  manifest.openings = openings;
  manifest.slug = manifest.slug?.trim() || slugify(manifest.name);
  return { manifest, classicContext, layers, defaultMedia, customMedia, report };
}

// ---------- montagem final por formato ----------
export interface ExportResult {
  bytes: Uint8Array;
  mimeType: string;
  notes: string[];
}

export function exportCharacterFile(source: ExportSource,
  format: ExportFormat): ExportResult {
  const notes: string[] = [];
  if (format === "json") {
    const card = buildCard(source, "v2", null);
    return {
      bytes: encoder.encode(JSON.stringify(card, null, 2)),
      mimeType: "application/json",
      notes: ["Card padrão Character Card V2, sem foto (JSON não carrega imagem)."],
    };
  }
  if (format === "charx") {
    const still = effectiveStill(source);
    const assetPath = still ? `assets/icon/images/main.${still.ext}` : null;
    const cardSource = { ...source, still };
    const card = buildCard(cardSource, "v3", assetPath);
    const entries = [{
      name: "card.json",
      data: encoder.encode(JSON.stringify(card, null, 2)),
    }];
    if (still && assetPath) {
      entries.push({ name: assetPath, data: still.bytes });
    } else {
      notes.push("Personagem sem foto parada no Space: CharX saiu só com o card.json.");
    }
    return { bytes: zipStore(entries), mimeType: "application/zip", notes };
  }
  if (format === "png") {
    const still = effectiveStill(source);
    if (!still || still.ext !== "png") {
      throw new Error("Este personagem não tem foto parada em PNG no Space para embutir o card. Envie uma foto PNG dele (trocar imagem) ou exporte em CharX/JSON/Muse Model (.muse).");
    }
    const v2 = buildCard(source, "v2", null);
    const v3 = buildCard(source, "v3", null);
    return {
      bytes: embedPngCard(still.bytes, v2, v3),
      mimeType: "image/png",
      notes: ["Foto com card embutido (chara V2 + ccv3 V3) nos metadados PNG."],
    };
  }
  const bytes = buildMusePackage(source);
  if (!effectiveStill(source) && !source.animated) {
    notes.push("Personagem sem mídia guardada no Space: pacote saiu sem foto.");
  }
  return { bytes, mimeType: "application/zip", notes };
}
