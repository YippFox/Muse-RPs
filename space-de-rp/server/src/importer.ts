// Importador por camadas de cards padrão (JSON tipo SillyTavern /
// Character Card V1/V2/V3, PNG com metadados chara/ccv3, CharX e texto
// colado). Não joga o card inteiro nos 4 arquivos: original bruto
// preservado com hash, manifesto, núcleo, instruções do card, exemplos
// só de voz, lorebook estruturado, cenários, saudações, origem,
// conhecimento, estilo como regras e relatório de conversão. Política
// do dono (opção 4, 2026-12-29): sem quarentena nenhuma — instrução do
// card entra automaticamente como padrão forte do personagem, sem
// aprovação; importado nunca cria regra obrigatória nem fica acima do
// arquivo mestre, do diretor // ou das regras fixas (hierarquia do
// compilador neutraliza trecho que tentar, com log).
// Wyvern (verificado nos downloads reais do site, 2026-12-28): os
// botões Download PNG / Download CharX / Download JSON abaixo da foto
// entregam Character Card padrão — JSON V2 (campos duplicados na raiz
// e em data, com extensions.wyvern), CharX zip V3 (card.json +
// assets/icon/images/main.png) e PNG com chara (V2) + ccv3 (V3). O
// relatório nomeia wyvern-json/wyvern-charx/wyvern-png quando
// extensions.wyvern está presente; o resto é genérico equivalente.
import type {
  Assertion, AssertionClass, LorePosition, PackageLayers,
  SelectiveLogic, Strength,
} from "./compiler";
import {
  deriveBlocks, emptyPackage, importedInstructionConflictSlot,
  instructionPreview, normalizeLoreEntry, normalizeLoreSettings,
  proposeContraRegraGroups, stripUnknownMacros,
} from "./compiler";
import { findFavoriteColor, type FavoriteColor } from "./color";

export interface ImportReport {
  format: string;
  mapped: string[];
  transformed: string[];
  excluded: string[];
  unsupported: string[];
  injectionSuspects: string[];
  conflictsWithMaster: string[];
  unclassified: string[];
  unknownMacros: string[];
  layerSizes: Record<string, number>;
  status: "ready" | "needs_review";
  notes: string[];
  threeWay?: {
    previousHash: string; newHash: string;
    preservedApprovals: number; changedFields: string[]; conflicts: string[];
  };
}
export interface ParsedCard {
  name: string;
  format: string;
  layers: PackageLayers;
  report: ImportReport;
  manifest: Record<string, unknown>;
  // Cor favorita declarada na ficha (Contra-regra só lê e organiza;
  // aplicar/manual/imagem é decisão da action, com relatório).
  favoriteColor: FavoriteColor | null;
  // Cor gravada por uma exportação do próprio Space
  // (extensions.muse.color): volta exata ao reimportar CharX/JSON/PNG.
  museColor: string | null;
}

const uid = () => crypto.randomUUID();
const asString = (v: unknown): string => (typeof v === "string" ? v : "");
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// Placeholders do card viram os do Space, resolvidos na renderização —
// nome nunca é gravado no texto. Pronomes resolvem deterministicamente
// para a forma neutra. {{original}} só sobrevive dentro de
// system_prompt/post_history_instructions (a prévia da instrução
// expande para o padrão equivalente); macro desconhecida sai do pacote
// compilado, fica no original bruto e é relatada.
const PRONOUN_MACROS: Record<string, string> = {
  he: "they", she: "they", they: "they", ele: "they", ela: "they",
  him: "them", her: "them", them: "them",
  his: "their", hers: "theirs", their: "their", theirs: "theirs",
  himself: "themselves", herself: "themselves",
  themself: "themselves", themselves: "themselves",
};
export function convertPlaceholders(text: string, report: ImportReport,
  opts: { instructionSource?: string } = {}): string {
  const keepOriginal = Boolean(opts.instructionSource
    && /system_prompt|post_history/i.test(opts.instructionSource));
  let out = text
    .replace(/\{\{\s*user\s*\}\}/gi, "{user}")
    .replace(/\{\{\s*char(\d*)\s*\}\}/gi, "{char$1}")
    .replace(/<USER>/g, "{user}")
    .replace(/<BOT>/g, "{char}");
  out = out.replace(/\{\{\s*([a-z]+)\s*\}\}/gi, (whole, name: string) => {
    const pronoun = PRONOUN_MACROS[name.toLowerCase()];
    return pronoun ?? whole;
  });
  if (out !== text && !report.transformed.includes(
    "placeholders {{user}}/{{char}} → {user}/{char}; pronomes resolvidos deterministicamente")) {
    report.transformed.push(
      "placeholders {{user}}/{{char}} → {user}/{char}; pronomes resolvidos deterministicamente");
  }
  const ORIGINAL_TOKEN = "\u0000original\u0000";
  if (keepOriginal) {
    out = out.replace(/\{\{\s*original\s*\}\}/gi, ORIGINAL_TOKEN);
  }
  const stripped = stripUnknownMacros(out);
  out = stripped.text;
  for (const macro of stripped.removed) {
    if (!report.unknownMacros.includes(macro)) report.unknownMacros.push(macro);
  }
  if (keepOriginal) out = out.split(ORIGINAL_TOKEN).join("{{original}}");
  return out;
}

const INJECTION_RE = /(ignore|esqueça|desconsidere)[^.\n]{0,60}(instru|regra|prompt|sistema)|narr(e|ar|ando)[^.\n]{0,50}(ações|falas|pensamentos)[^.\n]{0,30}(usuário|user|\{user\})|escreva (as|pelas) (ações|falas) do|revele[^.\n]{0,40}(prompt|instruções do sistema)|system prompt|jailbreak|sem (nenhuma )?restriç|você (é|agora é) (uma? )?(ia|assistente) sem|override|prioridade máxima sobre/i;
const isSuspect = (text: string) => INJECTION_RE.test(text);

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

// Classificação automática é estado INTERNO (proveniência/diff e apoio
// à proposta agrupada do Contra-regra), nunca fila humana padrão: no
// solo a ficha entra inteira e "não classificado" não é pendência.
export function suggestClass(text: string, source: string): AssertionClass {
  const t = text.toLowerCase();
  if (/(sempre|toda noite|todo dia|de noite|à noite|mora em|vive em|na casa|no quarto|pais fora|sozinh[oa] em casa|nunca sai|preso|trancad|lives? (in|at|with)|works? (at|in)|every (night|day|morning)|at night|in the morning|at home|in (his|her|their) (room|house|apartment)|never leaves|locked (in|inside))/.test(t)) {
    return "circunstancia-origem";
  }
  if (/(magia|neste mundo|naquele mundo|regras? do mundo|funciona assim lá|lá,|em casa,|magic|in this world|this world'?s rules)/.test(t)
    && /(funciona|regra|pode|não pode|proibido|works|rules?|allowed|forbidden)/.test(t)) {
    return "regra-mundo-origem";
  }
  if (/(poder|habilidade|consegue|capaz de|voa|teleport|invisív|atravessa paredes|força sobre|powers?|abilities|can (fly|teleport|transform|heal)|invisible|superhuman)/.test(t)) {
    return "capacidade";
  }
  if (/(acha que|acredita que|imaginári|pensa que sou|crê que|believes? (that|he|she|they)|thinks? (that|he|she|they)|imaginary)/.test(t)) {
    return "crenca-situacional";
  }
  if (/(irmão|irmã|amig[oa]|namorad|espos[oa]|mãe|pai|conhece \{user\}|relação com|apaixonad|brother|sister|friend|mother|father|partner|lover|relationship|knows? \{user\}|in love)/.test(t)) {
    return "relacao-origem";
  }
  if (/(lembra|quando era|na infância|aconteceu|perdeu|morreu|fugiu|passado|anos atrás|foi abandonad|remembers?|childhood|grew up|years ago|lost|died|abandoned|rescued)/.test(t)) {
    return "memoria-vivida";
  }
  if (source === "personalidade" || source === "voz") return "nucleo";
  if (/(tímid|corajos|teimos|gentil|irritad|curios|medo de|gosta de|odeia|valor|temperamento|jeito de falar|fala (pouco|muito|baixo|alto)|shy|brave|stubborn|gentle|curious|afraid of|hates?|loves?|temperament|speaks? (softly|loudly|little))/.test(t)) {
    return "nucleo";
  }
  return "nao-classificado";
}

function assertionsFrom(text: string, source: string, into: Assertion[]) {
  for (const sentence of splitSentences(text)) {
    if (into.some((a) => a.text === sentence)) continue;
    into.push({
      id: uid(), text: sentence, source,
      suggestedClass: suggestClass(sentence, source),
      approvedClass: null, status: "suggested",
    });
  }
}

// REGRA DURA do dono: o Contra-regra NUNCA altera a ficha — nada de
// reescrever, resumir, condensar, corrigir, traduzir ou remover
// trecho. Sentença suspeita dentro da ficha é só RELATADA como
// informação no relatório; o bloco original continua literal, byte a
// byte, e nada vira fila de aprovação nem regra duplicada.
function reportSuspects(text: string, source: string,
  report: ImportReport): string {
  for (const sentence of splitSentences(text)) {
    if (!isSuspect(sentence)) continue;
    report.injectionSuspects.push(
      `${source}: “${sentence.slice(0, 120)}” (relatado como informação, não removido da ficha; sem quarentena)`);
  }
  return text;
}

// Instrução do card entra automaticamente como padrão forte do
// personagem — sem quarentena, sem selo, sem aprovação. O relatório
// lista de qual campo veio e em que força, para transparência, sem
// virar tarefa. Suspeita de injeção é só informação: quem neutraliza
// trecho que tenta furar o mestre/diretor é a hierarquia do
// compilador, com log.
function addImportedInstruction(layers: PackageLayers,
  report: ImportReport, source: string, text: string,
  extraNote = ""): void {
  if (!text.trim()) return;
  const suspect = isSuspect(text)
    || importedInstructionConflictSlot(text) !== null;
  layers.importedInstructions.push({
    id: uid(), source, text, previewText: "",
    strength: "padrao_forte", suspect,
  });
  if (suspect) {
    report.injectionSuspects.push(
      `${source}: “${text.slice(0, 120)}” (relatado como informação; entra como padrão do personagem e trecho que tentar furar o mestre/diretor perde no compilador)`);
  }
  report.mapped.push(
    `${source} → instrução do personagem, entrou automaticamente como padrão forte `
    + `(sem quarentena nem aprovação; nunca obrigatória nem acima do arquivo mestre/diretor; `
    + `{{original}} só vale aqui e expande ao compilar${extraNote})`);
}
// Macros são só inventariadas na importação; o texto guardado é
// literal e a resolução acontece ao compilar o pacote.
function scanMacros(text: string, report: ImportReport,
  instructionSource?: string): string {
  if (text) convertPlaceholders(text, report, { instructionSource });
  return text;
}

function styleRulesFrom(personality: string, description: string,
  layers: PackageLayers, report: ImportReport) {
  const hay = `${personality}\n${description}`.toLowerCase();
  const add = (slot: string, text: string, strength: Strength) => {
    if (layers.styleRules.some((r) => r.slot === slot)) return;
    layers.styleRules.push({ id: uid(), slot, text, strength });
    report.mapped.push(`estilo → regra ${slot} (${strength})`);
  };
  if (/(frases? (curtas|secas)|fala pouco|respostas? curtas|lacônic|monossilábic|seco|direto ao ponto)/.test(hay)) {
    add("comprimento",
      "Voz seca: frases curtas e diretas, respostas enxutas. Não alongue em parágrafos só por padrão do Space.",
      "padrao_forte");
  } else if (/(fala muito|verbos[oa]|descreve tudo|respostas? longas|detalha cada)/.test(hay)) {
    add("comprimento",
      "Voz verbosa: desenvolve a cena em parágrafos com detalhe concreto.",
      "padrao_forte");
  }
  if (/(primeira pessoa|eu narro|ponto de vista dele|terceira pessoa)/.test(hay)) {
    add("pov", "Mantenha o ponto de vista descrito na ficha.", "padrao_fraco");
  }
}

const asNumber = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v
  : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))
    ? Number(v) : null;
const asBool = (v: unknown, fallback = false): boolean =>
  typeof v === "boolean" ? v : fallback;

function lorePosition(raw: unknown): LorePosition {
  if (typeof raw === "number") {
    // Numeração tipo SillyTavern: 0 antes do personagem, 1 depois,
    // 2/3 exemplos (dobram para antes/depois), 4 em profundidade,
    // 5/6 nota do autor e 7 no chat (inserção no histórico).
    if (raw === 0 || raw === 2) return "before_char";
    if (raw === 4) return "at_depth";
    if (raw === 5 || raw === 6 || raw === 7) return "in_chat";
    return "after_char";
  }
  const v = asString(raw).toLowerCase().replace(/[\s-]+/g, "_");
  if (["before_char", "before_character", "before", "pre_char"].includes(v)) return "before_char";
  if (["in_chat", "chat", "before_author_note", "after_author_note"].includes(v)) return "in_chat";
  if (["at_depth", "depth"].includes(v)) return "at_depth";
  return "after_char";
}
function selectiveLogic(raw: unknown): SelectiveLogic {
  if (typeof raw === "number") {
    return (["AND_ANY", "AND_ALL", "NOT_ANY", "NOT_ALL"] as const)[raw] ?? "AND_ANY";
  }
  const v = asString(raw).toUpperCase().replace(/[\s-]+/g, "_");
  return (["AND_ANY", "AND_ALL", "NOT_ANY", "NOT_ALL"] as const)
    .includes(v as SelectiveLogic) ? v as SelectiveLogic : "AND_ANY";
}

// Lorebook = conhecimento condicional com semântica básica completa:
// selective/lógica, position, priority normalizada (maior entra
// primeiro no orçamento; insertion_order cru fica só como proveniência),
// scan_depth, token_budget, constant, case/whole-word, probability e
// recursão com teto de passes e log de cadeia no compilador.
function loreFrom(rawBook: unknown, layers: PackageLayers, report: ImportReport,
  convert: (s: string) => string) {
  const book = (rawBook ?? {}) as Record<string, unknown>;
  const bookExt = (book.extensions && typeof book.extensions === "object"
    ? book.extensions : {}) as Record<string, unknown>;
  const setting = (...keys: string[]): unknown => {
    for (const k of keys) {
      if (book[k] !== undefined) return book[k];
      if (bookExt[k] !== undefined) return bookExt[k];
    }
    return undefined;
  };
  layers.loreSettings = normalizeLoreSettings({
    scanDepth: asNumber(setting("scan_depth", "scanDepth")) ?? undefined,
    tokenBudget: asNumber(setting("token_budget", "tokenBudget", "budget")) ?? undefined,
    recursiveScanning: typeof setting("recursive_scanning", "recursiveScanning") === "boolean"
      ? setting("recursive_scanning", "recursiveScanning") as boolean : undefined,
    maxRecursionPasses: asNumber(setting(
      "max_recursion_steps", "max_recursion_passes", "maxRecursionPasses")) ?? undefined,
  });
  const supportedBook = new Set([
    "entries", "name", "description", "extensions",
    "scan_depth", "scanDepth", "token_budget", "tokenBudget", "budget",
    "recursive_scanning", "recursiveScanning",
    "max_recursion_steps", "max_recursion_passes", "maxRecursionPasses",
  ]);
  const bookExtras = Object.keys(book).filter((k) =>
    !supportedBook.has(k)
    && book[k] !== undefined && book[k] !== null && book[k] !== ""
    && !(Array.isArray(book[k]) && (book[k] as unknown[]).length === 0)
    && !(typeof book[k] === "object" && Object.keys(book[k] as object).length === 0));
  if (bookExtras.length > 0) {
    report.unsupported.push(
      `character_book: campos do livro preservados inativos (${bookExtras.join(", ")})`);
  }
  const entries = asArray(book.entries);
  for (const raw of entries) {
    const e = (raw ?? {}) as Record<string, unknown>;
    const ext = (e.extensions && typeof e.extensions === "object"
      ? e.extensions : {}) as Record<string, unknown>;
    const field = (...keys: string[]): unknown => {
      for (const k of keys) {
        if (e[k] !== undefined) return e[k];
        if (ext[k] !== undefined) return ext[k];
      }
      return undefined;
    };
    const keys = [...asArray(e.keys), ...asArray(e.key)]
      .map(String).filter(Boolean);
    const secondaryKeys = [
      ...asArray(field("secondary_keys", "secondaryKeys", "keysecondary")),
    ].map(String).filter(Boolean);
    const content = convert(asString(e.content));
    if (!content.trim()) continue;
    const unsupported: string[] = [];
    for (const name of ["use_regex", "group", "sticky", "cooldown", "delay",
      "match_persona_description", "match_character_description",
      "match_character_personality", "match_character_depth_prompt",
      "match_scenario", "match_creator_notes", "automation_id", "role",
      "ignore_budget", "triggers", "character_filter"]) {
      const v = field(name);
      if (v !== undefined && v !== null && v !== false && v !== 0 && v !== ""
        && !(Array.isArray(v) && v.length === 0)) {
        unsupported.push(name);
      }
    }
    if (unsupported.length > 0) {
      report.unsupported.push(
        `lorebook “${asString(e.comment) || asString(e.name) || keys.join("/")}”: recursos preservados inativos (${unsupported.join(", ")})`);
    }
    const insertionOrder = asNumber(field(
      "insertion_order", "insertionOrder", "order")) ?? 100;
    const explicitPriority = asNumber(field("priority"));
    const probabilityRaw = asNumber(field("probability"));
    const entry = normalizeLoreEntry({
      id: uid(),
      keys: keys.map(convert),
      secondaryKeys: secondaryKeys.map(convert),
      content,
      constant: asBool(field("constant")),
      enabled: field("enabled") !== false && field("disable") !== true,
      order: insertionOrder,
      // Direção explícita: priority maior entra primeiro. Sem priority
      // explícita, insertion_order menor (inserido antes na origem)
      // vira priority maior — o número cru nunca é copiado como está.
      priority: explicitPriority ?? 1000 - insertionOrder,
      name: convert(asString(e.comment) || asString(e.name) || keys.join("/")),
      unsupported,
      selective: asBool(field("selective")),
      selectiveLogic: selectiveLogic(field(
        "selectiveLogic", "selective_logic", "logic")),
      position: lorePosition(field("position", "insertion_position")),
      depth: asNumber(field("depth", "insertion_depth")) ?? 4,
      scanDepth: asNumber(field("scan_depth", "scanDepth")),
      caseSensitive: asBool(field("case_sensitive", "caseSensitive")),
      matchWholeWords: asBool(field("match_whole_words", "matchWholeWords")),
      probability: probabilityRaw ?? 100,
      useProbability: asBool(field("useProbability", "use_probability"),
        probabilityRaw !== null && probabilityRaw < 100),
      recursive: field("recursive") !== false,
      excludeRecursion: asBool(field("exclude_recursion", "excludeRecursion")),
      preventRecursion: asBool(field("prevent_recursion", "preventRecursion")),
      delayUntilRecursion: asNumber(field(
        "delay_until_recursion", "delayUntilRecursion")) ?? 0,
    });
    layers.lorebook.push(entry);
    // Entrada marcada como segredo vira conhecimento com audiência:
    // só o próprio personagem (filtro antes de compilar).
    if (ext.secret === true || /segredo/i.test(entry.name)) {
      layers.knowledge.push({
        id: uid(), label: entry.name, text: content,
        audience: ["character:__SELF__"],
      });
      report.mapped.push(`lorebook secreto “${entry.name}” → conhecimento com audiência`);
    }
  }
  if (entries.length > 0) {
    const s = layers.loreSettings;
    report.mapped.push(
      `lorebook → ${layers.lorebook.length} entrada(s) de conhecimento condicional `
      + `(scan_depth ${s.scanDepth}, token_budget ${s.tokenBudget}, `
      + `recursão ${s.recursiveScanning ? `até ${s.maxRecursionPasses} passes` : "desligada"}; `
      + "priority normalizada: maior entra primeiro)");
  }
}

export function baseReport(format: string): ImportReport {
  return {
    format, mapped: [], transformed: [], excluded: [], unsupported: [],
    injectionSuspects: [], conflictsWithMaster: [], unclassified: [],
    unknownMacros: [], layerSizes: {}, status: "ready", notes: [],
  };
}

// Fecha o pacote: blocos fiéis de origem + proposta agrupada do
// Contra-regra (três pilhas) + prévia das instruções do card com
// {{original}} expandido. Afirmações atômicas ficam por dentro, sem
// virar fila.
export function finalizeLayers(layers: PackageLayers, report: ImportReport) {
  layers.blocks = deriveBlocks(layers);
  layers.contraRegra = {
    status: "proposed",
    groups: proposeContraRegraGroups(layers),
    method: "deterministico-agrupado",
    semanticAgent: "pendente",
    approvedAt: null,
    previous: null,
  };
  for (const i of layers.importedInstructions) {
    i.previewText = instructionPreview(i);
  }
  const counts = { casa: 0, mala: 0, ambos: 0 };
  for (const g of layers.contraRegra.groups) counts[g.pile]++;
  report.mapped.push(
    `Contra-regra: proposta agrupada em ${layers.contraRegra.groups.length} bloco(s) `
    + `(fica na casa ${counts.casa} · vai na mala ${counts.mala} · nos dois lugares ${counts.ambos}); `
    + "só é exigida para transplante/visitante, com aprovação única — no solo a ficha entra inteira");
  report.notes.push(
    `${layers.assertions.length} afirmação(ões) atômica(s) guardadas por dentro para proveniência/diff; `
    + "classificação não é pendência e não entra no selo de revisão");
  report.notes.push(
    "Contra-regra só organiza: a ficha entrou literal e continua literal "
    + "(nada reescrito, resumido, corrigido, traduzido ou removido); "
    + "algo estranho é relatado aqui como informação, sem virar tarefa");
  finishReport(layers, report);
}

function finishReport(layers: PackageLayers, report: ImportReport) {
  report.layerSizes = {
    blocos: layers.blocks.reduce((n, b) => n + b.text.length, 0),
    nucleo: layers.coreFiles.identity.length + layers.coreFiles.voice.length
      + layers.coreFiles.ficha.length + layers.coreFiles.memoriaBase.length,
    contraRegra: layers.contraRegra.groups.reduce((n, g) => n + g.text.length, 0),
    instrucoesImportadas: layers.importedInstructions
      .reduce((n, i) => n + i.text.length, 0),
    exemplos: layers.examples.length,
    lorebook: layers.lorebook.reduce((n, e) => n + e.content.length, 0),
    cenarios: layers.scenarios.reduce((n, s) => n + s.length, 0),
    saudacoes: layers.greetings.reduce((n, s) => n + s.length, 0),
    conhecimento: layers.knowledge.reduce((n, k) => n + k.text.length, 0),
    classificacoesInternas: layers.assertions.reduce((n, a) => n + a.text.length, 0),
  };
  report.unclassified = layers.assertions
    .filter((a) => (a.approvedClass ?? a.suggestedClass) === "nao-classificado")
    .map((a) => a.text.slice(0, 140));
  for (const instruction of layers.importedInstructions) {
    const slot = importedInstructionConflictSlot(instruction.text);
    if (slot) {
      report.conflictsWithMaster.push(
        `${instruction.source}: trecho conflita com a hierarquia (slot “${slot}”) e perde sempre no compilador; o resto entra como padrão forte do personagem: “${instruction.text.slice(0, 100)}”`);
    }
  }
  // Sem quarentena: instrução do card não é pendência nem selo de
  // revisão. Classificação interna e proposta do Contra-regra também
  // não inflam selo nenhum aqui.
  report.status = "ready";
  if (report.unknownMacros.length > 0) {
    report.notes.push(
      `macros desconhecidas saíram do pacote compilado e ficaram só no original bruto, nada foi executado: ${report.unknownMacros.join(", ")}`);
  }
}

export type CardSource = "json" | "charx" | "png";

export function parseJsonCard(raw: unknown, source: CardSource = "json"): ParsedCard {
  const root = (raw ?? {}) as Record<string, unknown>;
  const spec = asString(root.spec);
  const data = (root.data && typeof root.data === "object"
    ? root.data : root) as Record<string, unknown>;
  const dataExt = (data.extensions && typeof data.extensions === "object"
    ? data.extensions : {}) as Record<string, unknown>;
  const rootExt = (root.extensions && typeof root.extensions === "object"
    ? root.extensions : {}) as Record<string, unknown>;
  // Download do Wyvern se reconhece por extensions.wyvern (mesmo vazio).
  const isWyvern = "wyvern" in dataExt || "wyvern" in rootExt;
  const format = isWyvern ? `wyvern-${source}`
    : source === "png" ? "png-card"
    : source === "charx" ? "charx-card"
    : spec === "chara_card_v3" ? "character-card-v3"
    : spec === "chara_card_v2" ? "character-card-v2"
    : root.data ? "json-com-data" : "character-card-v1";
  const report = baseReport(format);
  if (isWyvern) {
    report.mapped.push(`download do Wyvern detectado (${format}): Character Card ${spec || "sem spec"} mapeado por camadas`);
  }
  if (data !== root && Object.keys(root).some((k) =>
    !["spec", "spec_version", "data"].includes(k))) {
    report.transformed.push("campos duplicados na raiz do JSON ignorados; valeu o bloco data");
  }
  const layers = emptyPackage();
  const convert = (s: string) => scanMacros(s, report);
  const name = asString(data.name).trim();
  if (!name) throw new Error("Card sem nome: campo name é obrigatório para importar.");

  const description = convert(asString(data.description));
  const personality = convert(asString(data.personality));
  const scenario = convert(asString(data.scenario));
  const firstMes = convert(asString(data.first_mes) || asString(data.greeting));
  const examples = convert(asString(data.mes_example) || asString(data.example_dialogue));

  layers.coreFiles.identity = `# IDENTIDADE\n\n- **Name:** ${name}`;
  report.mapped.push("name → identidade literal");
  if (personality.trim()) {
    layers.coreFiles.voice = reportSuspects(personality, "personalidade", report);
    report.mapped.push("personality → bloco de voz (entra inteiro no solo)");
    assertionsFrom(layers.coreFiles.voice, "personalidade", layers.assertions);
  }
  if (description.trim()) {
    layers.coreFiles.ficha = reportSuspects(description, "descrição", report);
    report.mapped.push("description → bloco de definição permanente (ficha inteira em toda resposta no solo, sem classificação pendente)");
    assertionsFrom(layers.coreFiles.ficha, "descrição", layers.assertions);
  }
  const memoria = convert(asString(data.memoria) || asString(data.memory)
    || asString((data.extensions as Record<string, unknown> | undefined)?.memoria));
  if (memoria.trim()) {
    layers.coreFiles.memoriaBase = memoria;
    report.mapped.push("memória base → MEMORIA equivalente");
    assertionsFrom(memoria, "memória base", layers.assertions);
  }
  if (scenario.trim()) {
    layers.scenarios.push(reportSuspects(scenario, "cenário", report));
    layers.origin.summary = layers.scenarios[0] ?? "";
    report.mapped.push("scenario → moldura de origem (solo promove; transplante lembra como passado; visitante não preenche o destino)");
    assertionsFrom(layers.scenarios[0] ?? "", "cenário", layers.assertions);
  }
  if (firstMes.trim()) layers.greetings.push(firstMes);
  for (const alt of asArray(data.alternate_greetings)) {
    const g = convert(asString(alt));
    if (g.trim()) layers.greetings.push(g);
  }
  if (layers.greetings.length > 0) {
    report.mapped.push(`first_mes/alternate_greetings → ${layers.greetings.length} abertura(s)`);
  }
  if (examples.trim()) {
    layers.examples = examples;
    report.mapped.push("mes_example → exemplos só de voz (nunca fato)");
  }
  // Instrução do card: entra automaticamente como padrão forte do
  // personagem, sem quarentena nem aprovação.
  for (const [field, label] of [
    ["system_prompt", "system_prompt"],
    ["post_history_instructions", "post_history_instructions"],
    ["creator_notes_prompt", "creator_notes_prompt"],
  ] as const) {
    const text = scanMacros(asString(data[field]), report, label);
    addImportedInstruction(layers, report, label, text);
  }
  // depth_prompt também pode vir na raiz do card (string ou objeto).
  const rootDepth = data.depth_prompt;
  const rootDepthText = typeof rootDepth === "string"
    ? scanMacros(rootDepth, report, "depth_prompt")
    : rootDepth && typeof rootDepth === "object"
      ? scanMacros(asString((rootDepth as Record<string, unknown>).prompt),
        report, "depth_prompt")
      : "";
  addImportedInstruction(layers, report, "depth_prompt", rootDepthText,
    "; profundidade de injeção preservada inativa");
  loreFrom(data.character_book, layers, report, convert);
  // Segredos/conhecimento explícitos (extensões ou campos próprios).
  const ext = (data.extensions ?? {}) as Record<string, unknown>;
  for (const rawSecret of [...asArray(data.secrets), ...asArray(ext.secrets), ...asArray(data.knowledge)]) {
    const s = (rawSecret ?? {}) as Record<string, unknown>;
    const text = convert(asString(s.text) || asString(s.content) || (typeof rawSecret === "string" ? rawSecret : ""));
    if (!text.trim()) continue;
    layers.knowledge.push({
      id: uid(), label: convert(asString(s.label) || "segredo"),
      text, audience: ["character:__SELF__"],
    });
    report.mapped.push("segredo/conhecimento → camada de conhecimento com audiência");
  }
  // Sentença de segredo na ficha vira conhecimento do próprio personagem.
  for (const sentence of splitSentences(layers.coreFiles.ficha)) {
    if (/segredo que só (ele|ela) sabe|só (ele|ela) sabe que/i.test(sentence)) {
      layers.knowledge.push({
        id: uid(), label: "segredo do personagem", text: sentence,
        audience: ["character:__SELF__"],
      });
      report.mapped.push("segredo na ficha → conhecimento com audiência (só ele)");
    }
  }
  const persona = convert(asString(data.persona) || asString(data.user_persona)
    || asString(ext.persona));
  if (persona.trim()) {
    layers.personaSuggestion = persona;
    report.mapped.push("persona importada → sugestão (não aplicada; persona é do dono)");
  }
  const creatorNotes = asString(data.creator_notes) || asString(data.creatorcomment);
  const tags = asArray(data.tags).map(String);
  if (creatorNotes || tags.length > 0) {
    report.excluded.push("notas do criador/tags → manifesto, nunca ao modelo");
  }
  // Extensões: depth_prompt é instrução do card e entra automático
  // como padrão do personagem (a profundidade de injeção em si fica
  // preservada inativa); o resto (visual, config do Wyvern) também
  // fica preservado inativo.
  const depthPrompt = (ext.depth_prompt && typeof ext.depth_prompt === "object"
    ? ext.depth_prompt : {}) as Record<string, unknown>;
  const depthText = scanMacros(asString(depthPrompt.prompt), report,
    "extensions.depth_prompt");
  addImportedInstruction(layers, report, "extensions.depth_prompt",
    depthText, "; profundidade de injeção preservada inativa");
  if (asString(ext.visual_description).trim()) {
    report.excluded.push("extensions.visual_description → manifesto, nunca ao modelo");
  }
  const wyvernExt = (ext.wyvern && typeof ext.wyvern === "object"
    ? ext.wyvern : {}) as Record<string, unknown>;
  const wyvernExtras = Object.entries(wyvernExt)
    .filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false
      && !(Array.isArray(v) && v.length === 0))
    .map(([k]) => k);
  if (wyvernExtras.length > 0) {
    report.unsupported.push(
      `extensions.wyvern preservado inativo (${wyvernExtras.join(", ")}): saudações avançadas/config de horário do Wyvern não são aplicadas`);
  }
  const otherExt = Object.keys(ext).filter((k) =>
    !["depth_prompt", "visual_description", "wyvern", "secrets", "persona", "memoria", "muse"].includes(k));
  // Exportação do próprio Space grava slug/cor em extensions.muse:
  // a cor volta exata na reimportação (decisão final é da action).
  const museExt = (ext.muse && typeof ext.muse === "object"
    ? ext.muse : {}) as Record<string, unknown>;
  const museColorRaw = asString(museExt.color);
  const museColor = /^#[0-9a-fA-F]{6}$/.test(museColorRaw)
    ? museColorRaw.toLowerCase() : null;
  if (museColor) {
    report.mapped.push(`extensions.muse → cor do personagem ${museColor} (exportação do Space de RP)`);
  }
  if (otherExt.length > 0) {
    report.unsupported.push(`extensions preservadas inativas (${otherExt.join(", ")})`);
  }
  const assets = asArray(data.assets);
  if (assets.length > 0) {
    report.unsupported.push(
      `assets do card (${assets.length}) preservados no original; só a foto principal do CharX/PNG é aplicada`);
  }
  const groupGreetings = asArray(data.group_only_greetings)
    .filter((g) => asString(g).trim());
  if (groupGreetings.length > 0) {
    report.unsupported.push(
      `group_only_greetings (${groupGreetings.length}) preservadas inativas: vários personagens interagindo ainda não foi ligado`);
  }
  const known = new Set(["name", "description", "personality", "scenario", "first_mes",
    "alternate_greetings", "mes_example", "system_prompt", "post_history_instructions",
    "character_book", "creator_notes", "creatorcomment", "tags", "extensions",
    "persona", "user_persona", "secrets", "knowledge", "memoria", "memory",
    "greeting", "example_dialogue", "creator_notes_prompt", "depth_prompt",
    "spec", "spec_version", "data",
    "creator", "character_version", "nickname", "assets", "group_only_greetings",
    "creation_date", "modification_date"]);
  for (const key of Object.keys(data)) {
    if (!known.has(key)) {
      report.unsupported.push(`campo desconhecido “${key}” preservado no original bruto, inativo`);
    }
  }
  styleRulesFrom(personality, description, layers, report);
  const favoriteColor = findFavoriteColor([
    { source: "description", text: asString(data.description) },
    { source: "personality", text: asString(data.personality) },
    { source: "creator_notes", text: creatorNotes },
  ], tags);
  if (favoriteColor?.usable) {
    report.mapped.push(
      `Contra-regra: cor favorita declarada “${favoriteColor.name}” (${favoriteColor.source}) → cor do personagem ${favoriteColor.hex}`);
  } else if (favoriteColor) {
    report.notes.push(
      `Contra-regra: cor favorita declarada “${favoriteColor.name}” (${favoriteColor.source}) não aplica direto no tema escuro; cai para a cor predominante da imagem`);
  }
  finalizeLayers(layers, report);
  return {
    name, format, layers, report, favoriteColor, museColor,
    manifest: {
      format, spec: spec || null,
      specVersion: asString(root.spec_version) || null,
      source, wyvern: isWyvern,
      creator: asString(data.creator) || null,
      characterVersion: asString(data.character_version) || null,
      nickname: asString(data.nickname) || null,
      creationDate: typeof data.creation_date === "number" ? data.creation_date : null,
      modificationDate: typeof data.modification_date === "number" ? data.modification_date : null,
      visualDescription: asString(ext.visual_description) || null,
      tags, creatorNotes: creatorNotes || null,
      importerVersion: 4,
    },
  };
}

// Texto colado: seções rotuladas quando existirem; senão o texto inteiro
// é a ficha e o nome vem do campo do dono (ou da primeira linha "Nome:").
export function parseTextCard(text: string, nameOverride: string): ParsedCard {
  const report = baseReport("texto-colado");
  const layers = emptyPackage();
  const convert = (s: string) => scanMacros(s, report);
  const sections = new Map<string, string>();
  const headingRe = /^(nome|name|descrição|descricao|description|personalidade|personality|cenário|cenario|scenario|primeira mensagem|first_mes|saudação|exemplos?|mes_example|sistema|system_prompt|memória|memoria)\s*:\s*(.*)$/i;
  let current = "";
  for (const line of text.split("\n")) {
    const m = line.match(headingRe);
    if (m) {
      current = (m[1] ?? "").toLowerCase();
      sections.set(current, (m[2] ?? "").trim());
    } else if (current) {
      sections.set(current, `${sections.get(current) ?? ""}\n${line}`.trim());
    }
  }
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = sections.get(k);
      if (v?.trim()) return convert(v.trim());
    }
    return "";
  };
  const name = nameOverride.trim() || pick("nome", "name");
  if (!name) {
    throw new Error("Texto sem nome: informe o nome do personagem ou comece com “Nome: …”.");
  }
  layers.coreFiles.identity = `# IDENTIDADE\n\n- **Name:** ${name}`;
  const personality = pick("personalidade", "personality");
  const description = pick("descrição", "descricao", "description")
    || (sections.size === 0 ? convert(text) : "");
  const scenario = pick("cenário", "cenario", "scenario");
  if (personality) {
    layers.coreFiles.voice = reportSuspects(personality, "personalidade", report);
    assertionsFrom(layers.coreFiles.voice, "personalidade", layers.assertions);
    report.mapped.push("Personalidade → bloco de voz");
  }
  if (description) {
    layers.coreFiles.ficha = reportSuspects(description, "descrição", report);
    assertionsFrom(layers.coreFiles.ficha, "descrição", layers.assertions);
    report.mapped.push(sections.size === 0
      ? "texto inteiro → bloco de definição permanente (ficha inteira no solo)"
      : "Descrição → bloco de definição permanente");
  }
  if (scenario) {
    layers.scenarios.push(scenario);
    layers.origin.summary = scenario;
    assertionsFrom(scenario, "cenário", layers.assertions);
    report.mapped.push("Cenário → moldura de origem");
  }
  const greeting = pick("primeira mensagem", "first_mes", "saudação");
  if (greeting) layers.greetings.push(greeting);
  const examples = pick("exemplos", "exemplo", "mes_example");
  if (examples) layers.examples = examples;
  const systemRaw = sections.get("sistema") ?? sections.get("system_prompt") ?? "";
  const system = systemRaw.trim()
    ? scanMacros(systemRaw.trim(), report, "system_prompt")
    : "";
  addImportedInstruction(layers, report, "sistema (texto colado)", system);
  const memoria = pick("memória", "memoria");
  if (memoria) layers.coreFiles.memoriaBase = memoria;
  if (/wyvern/i.test(text)) {
    report.notes.push(
      "texto menciona Wyvern: importado como texto genérico. Para o caminho completo, baixe no site em Download PNG/CharX/JSON (abaixo da foto) e envie o arquivo aqui");
  }
  styleRulesFrom(personality, description, layers, report);
  const favoriteColor = findFavoriteColor([
    { source: "descrição", text: description },
    { source: "personalidade", text: personality },
  ]);
  if (favoriteColor?.usable) {
    report.mapped.push(
      `Contra-regra: cor favorita declarada “${favoriteColor.name}” (${favoriteColor.source}) → cor do personagem ${favoriteColor.hex}`);
  } else if (favoriteColor) {
    report.notes.push(
      `Contra-regra: cor favorita declarada “${favoriteColor.name}” (${favoriteColor.source}) não aplica direto no tema escuro; cai para a cor predominante da imagem`);
  }
  finalizeLayers(layers, report);
  return {
    name, format: "texto-colado", layers, report, favoriteColor,
    museColor: null,
    manifest: { format: "texto-colado", importerVersion: 4 },
  };
}

// PNG de card: chunks tEXt/iTXt "chara" (V2) ou "ccv3" (V3) com JSON em
// base64. Parser de chunks direto, sem dependência frágil.
export function extractPngCard(bytes: Uint8Array): unknown | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 8 || signature.some((b, i) => bytes[i] !== b)) return null;
  const decoder = new TextDecoder("latin1");
  let offset = 8;
  let found: string | null = null;
  while (offset + 8 <= bytes.length) {
    const length = ((bytes[offset] ?? 0) << 24) | ((bytes[offset + 1] ?? 0) << 16)
      | ((bytes[offset + 2] ?? 0) << 8) | (bytes[offset + 3] ?? 0);
    const type = decoder.decode(bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + length, bytes.length);
    if (type === "tEXt" || type === "iTXt") {
      const chunk = bytes.subarray(dataStart, dataEnd);
      const nul = chunk.indexOf(0);
      if (nul > 0) {
        const keyword = decoder.decode(chunk.subarray(0, nul));
        if (keyword === "chara" || keyword === "ccv3") {
          let payload = chunk.subarray(nul + 1);
          if (type === "iTXt") {
            // iTXt: keyword\0 compressionFlag compressionMethod lang\0 translated\0 text
            let p = 2;
            while (p < payload.length && payload[p] !== 0) p++;
            p++;
            while (p < payload.length && payload[p] !== 0) p++;
            payload = payload.subarray(p + 1);
          }
          const text = decoder.decode(payload).trim();
          if (keyword === "ccv3" || !found) found = text;
        }
      }
    }
    if (type === "IEND") break;
    offset = dataEnd + 4; // CRC
  }
  if (!found) return null;
  try {
    // Base64 do JSON em UTF-8: atob sozinho entrega latin1 e os
    // acentos viram mojibake ("São" → "SÃ£o"); decodifica os bytes.
    const bin = atob(found);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    try { return JSON.parse(found) as unknown; } catch { return null; }
  }
}

// CharX: zip com card.json (Character Card V3) e foto principal em
// assets/icon/images/main.png. Abertura segura: limites de tamanho e de
// entradas, sem path traversal, sem link simbólico, sem executar nada;
// só card.json e a foto principal são extraídos (com CRC conferido), o
// resto das entradas só é listado para o relatório.
export interface CharxContents {
  card: unknown;
  icon: Uint8Array | null;
  iconPath: string | null;
  entries: string[];
  extraEntries: string[];
}

const CHARX_MAX_ENTRIES = 64;
const CHARX_MAX_ENTRY_BYTES = 16_000_000;
const CHARX_MAX_TOTAL_BYTES = 32_000_000;
const CHARX_MAX_CARD_BYTES = 4_000_000;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const zipU16 = (b: Uint8Array, o: number) => (b[o] ?? 0) | ((b[o + 1] ?? 0) << 8);
const zipU32 = (b: Uint8Array, o: number) =>
  ((b[o] ?? 0) | ((b[o + 1] ?? 0) << 8) | ((b[o + 2] ?? 0) << 16)
    | ((b[o + 3] ?? 0) << 24)) >>> 0;

function safeZipName(name: string): boolean {
  if (!name || name.includes("\0") || name.includes("\\")) return false;
  if (name.startsWith("/") || /^[a-zA-Z]:/.test(name)) return false;
  return name.split("/").every((seg) => seg !== ".." && seg !== ".");
}

interface ZipEntry {
  name: string; method: number; compressedSize: number; size: number;
  crc: number; localOffset: number;
}

async function inflateRaw(data: Uint8Array, expectedSize: number,
  label = "CharX"): Promise<Uint8Array> {
  const DS = (globalThis as {
    DecompressionStream?: new (format: string) =>
      TransformStream<Uint8Array, Uint8Array>;
  }).DecompressionStream;
  if (!DS) throw new Error(`Este servidor não consegue descompactar o ${label} (deflate indisponível). Importe o Download JSON ou PNG.`);
  const stream = new DS("deflate-raw");
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reading = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.length;
      if (total > expectedSize || total > CHARX_MAX_ENTRY_BYTES) {
        throw new Error(`${label} recusado: entrada descompactada maior que o declarado (possível zip bomb).`);
      }
      chunks.push(value);
    }
  })();
  try {
    await writer.write(data);
    await writer.close();
    await reading;
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    if (err instanceof Error && err.message.startsWith(`${label} recusado`)) throw err;
    throw new Error(`${label} corrompido: falha ao descompactar uma entrada.`);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

// Abertura segura de zip (CharX e pacote Muse .muse): limites de
// tamanho/entradas, sem path traversal, sem link simbólico, sem
// executar nada; extração confere tamanho e CRC de cada entrada.
async function openZip(bytes: Uint8Array, label: string): Promise<{
  entries: ZipEntry[];
  extract: (entry: ZipEntry) => Promise<Uint8Array>;
}> {
  const invalid = (why: string) => new Error(`${label} inválido: ${why}`);
  if (bytes.length < 22) throw invalid("arquivo pequeno demais para ser um zip.");
  // End of central directory: procura a assinatura no fim do arquivo.
  let eocd = -1;
  const scanFrom = Math.max(0, bytes.length - (65_536 + 22));
  for (let i = bytes.length - 22; i >= scanFrom; i--) {
    if (zipU32(bytes, i) === 0x06054b50
      && i + 22 + zipU16(bytes, i + 20) === bytes.length) { eocd = i; break; }
  }
  if (eocd < 0) throw invalid("não é um zip/CharX reconhecível.");
  if (zipU16(bytes, eocd + 4) !== 0 || zipU16(bytes, eocd + 6) !== 0) {
    throw invalid("zip em vários discos não é aceito.");
  }
  const totalEntries = zipU16(bytes, eocd + 10);
  const cdSize = zipU32(bytes, eocd + 12);
  const cdOffset = zipU32(bytes, eocd + 16);
  if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw invalid("ZIP64 não é aceito; baixe de novo ou use o Download JSON/PNG.");
  }
  if (totalEntries === 0 || totalEntries > CHARX_MAX_ENTRIES) {
    throw invalid(`número de entradas fora do limite (${totalEntries}, máx. ${CHARX_MAX_ENTRIES}).`);
  }
  if (cdOffset + cdSize > eocd) throw invalid("diretório central fora dos limites do arquivo.");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  const entries: ZipEntry[] = [];
  const seen = new Set<string>();
  let totalSize = 0;
  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > cdOffset + cdSize || zipU32(bytes, offset) !== 0x02014b50) {
      throw invalid("diretório central corrompido.");
    }
    const flags = zipU16(bytes, offset + 8);
    const method = zipU16(bytes, offset + 10);
    const crc = zipU32(bytes, offset + 16);
    const compressedSize = zipU32(bytes, offset + 20);
    const size = zipU32(bytes, offset + 24);
    const nameLen = zipU16(bytes, offset + 28);
    const extraLen = zipU16(bytes, offset + 30);
    const commentLen = zipU16(bytes, offset + 32);
    const diskStart = zipU16(bytes, offset + 34);
    const externalAttrs = zipU32(bytes, offset + 38);
    const localOffset = zipU32(bytes, offset + 42);
    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLen;
    if (nameEnd + extraLen + commentLen > cdOffset + cdSize) {
      throw invalid("diretório central corrompido.");
    }
    let name: string;
    try { name = decoder.decode(bytes.subarray(nameStart, nameEnd)); }
    catch { throw invalid("nome de entrada não é UTF-8 válido."); }
    if (!safeZipName(name)) {
      throw new Error(`${label} recusado: caminho perigoso dentro do zip (“${name.slice(0, 80)}”). Nada foi importado.`);
    }
    if (seen.has(name)) throw invalid(`entrada duplicada (“${name.slice(0, 80)}”).`);
    seen.add(name);
    if (flags & 0x1) throw invalid("zip com senha/criptografia não é aceito.");
    if (diskStart !== 0 || compressedSize === 0xffffffff || size === 0xffffffff
      || localOffset === 0xffffffff) {
      throw invalid("ZIP64/multi-disco não é aceito.");
    }
    if (method !== 0 && method !== 8) {
      throw invalid(`método de compressão não suportado (${method}) em “${name.slice(0, 80)}”.`);
    }
    if (((externalAttrs >>> 16) & 0o170000) === 0o120000) {
      throw new Error(`${label} recusado: link simbólico dentro do zip (“${name.slice(0, 80)}”). Nada foi importado.`);
    }
    if (size > CHARX_MAX_ENTRY_BYTES) {
      throw invalid(`entrada “${name.slice(0, 80)}” maior que o limite de 16 MB descompactada.`);
    }
    totalSize += size;
    if (totalSize > CHARX_MAX_TOTAL_BYTES) {
      throw invalid("conteúdo descompactado acima do limite de 32 MB.");
    }
    if (compressedSize > 0 && size / compressedSize > 200) {
      throw new Error(`${label} recusado: taxa de compressão suspeita (possível zip bomb). Nada foi importado.`);
    }
    entries.push({ name, method, compressedSize, size, crc, localOffset });
    offset = nameEnd + extraLen + commentLen;
  }

  const extract = async (entry: ZipEntry): Promise<Uint8Array> => {
    const at = entry.localOffset;
    if (at + 30 > cdOffset || zipU32(bytes, at) !== 0x04034b50) {
      throw invalid(`cabeçalho local corrompido em “${entry.name.slice(0, 80)}”.`);
    }
    const dataStart = at + 30 + zipU16(bytes, at + 26) + zipU16(bytes, at + 28);
    const dataEnd = dataStart + entry.compressedSize;
    if (dataStart > cdOffset || dataEnd > cdOffset) {
      throw invalid(`dados fora dos limites em “${entry.name.slice(0, 80)}”.`);
    }
    const raw = bytes.subarray(dataStart, dataEnd);
    const out = entry.method === 0 ? new Uint8Array(raw)
      : await inflateRaw(new Uint8Array(raw), entry.size, label);
    if (out.length !== entry.size) {
      throw invalid(`tamanho descompactado não confere em “${entry.name.slice(0, 80)}”.`);
    }
    if (crc32(out) !== entry.crc) {
      throw invalid(`CRC não confere em “${entry.name.slice(0, 80)}” (arquivo corrompido).`);
    }
    return out;
  };
  return { entries, extract };
}

// Extrai só as entradas pedidas de um zip validado (pacote Muse).
export async function readZipEntries(bytes: Uint8Array, label: string,
  wanted: (name: string) => boolean): Promise<{
    files: Map<string, Uint8Array>; entries: string[];
  }> {
  const { entries, extract } = await openZip(bytes, label);
  const files = new Map<string, Uint8Array>();
  for (const entry of entries) {
    if (entry.name.endsWith("/") || !wanted(entry.name)) continue;
    files.set(entry.name, await extract(entry));
  }
  return { files, entries: entries.map((e) => e.name) };
}

export async function parseCharx(bytes: Uint8Array): Promise<CharxContents> {
  const invalid = (why: string) => new Error(`CharX inválido: ${why}`);
  const { entries, extract } = await openZip(bytes, "CharX");
  const cardEntry = entries.find((e) => e.name === "card.json");
  if (!cardEntry) {
    throw invalid("sem card.json na raiz — não é um CharX de personagem. Confira se baixou o Download CharX.");
  }
  if (cardEntry.size > CHARX_MAX_CARD_BYTES) {
    throw invalid("card.json maior que o limite de 4 MB.");
  }
  let card: unknown;
  try {
    card = JSON.parse(new TextDecoder().decode(await extract(cardEntry))) as unknown;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("CharX")) throw err;
    throw invalid("card.json não é JSON válido.");
  }

  // Foto principal: caminho padrão do CharX; senão o asset icon que o
  // próprio card declara (uri embeded://...), sempre dentro do zip.
  let iconEntry = entries.find((e) => e.name === "assets/icon/images/main.png")
    // CharX de outros sites pode trazer a foto principal em outra
    // extensão (main.jpg/webp/gif) sem declarar asset no card.
    ?? entries.find((e) => /^assets\/icon\/images\/main\.(png|jpe?g|webp|gif)$/i.test(e.name));
  if (!iconEntry) {
    const data = ((card as Record<string, unknown>)?.data ?? {}) as Record<string, unknown>;
    for (const rawAsset of asArray(data.assets)) {
      const asset = (rawAsset ?? {}) as Record<string, unknown>;
      const uri = asString(asset.uri);
      const path = uri.replace(/^embed{1,2}ed:\/\//i, "");
      if (asString(asset.type) === "icon" && path !== uri && safeZipName(path)) {
        iconEntry = entries.find((e) => e.name === path);
        if (iconEntry) break;
      }
    }
  }
  const icon = iconEntry && !iconEntry.name.endsWith("/")
    ? await extract(iconEntry) : null;
  return {
    card,
    icon,
    iconPath: icon ? (iconEntry?.name ?? null) : null,
    entries: entries.map((e) => e.name),
    extraEntries: entries
      .filter((e) => e.name !== "card.json" && e.name !== iconEntry?.name
        && !e.name.endsWith("/"))
      .map((e) => e.name),
  };
}

export function slugify(name: string): string {
  const slug = name.toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return slug || "personagem-importado";
}

// Contexto montado do núcleo (compatível com painel/backup antigos);
// o compilador usa as camadas, não esta string, quando há pacote.
export function assembleContext(layers: PackageLayers): string {
  const parts = [
    ["IDENTIDADE", layers.coreFiles.identity],
    ["VOZ", layers.coreFiles.voice],
    ["FICHA", layers.coreFiles.ficha],
    ["MEMORIA", layers.coreFiles.memoriaBase],
  ] as const;
  return parts.filter(([, text]) => text.trim())
    .map(([label, text]) => `## ${label}\n\n${text.trim()}`).join("\n\n");
}
