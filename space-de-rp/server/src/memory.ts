// Memória viva por chat (fases 0–2): base imutável versionada + overlay
// deste chat. Fato mandado decorar não decai (fora de janela/resumo);
// memória longa é estruturada, com origem/evidência, escopo e audiência
// gravados desde já. Recuperação determinística no servidor, antes de
// responder, igual para ponte e API. Sem embeddings nesta fase e nada de
// fase 3 (vários personagens/pessoas/narrador multiponto de vista).
import { asc, eq, sql } from "drizzle-orm";
import type { Ctx } from "@hatch/space-sdk";
import * as schema from "./schema";

type Db = ReturnType<Ctx["db"]>;
export type ChatRow = typeof schema.chats.$inferSelect;
export type MsgRow = typeof schema.messages.$inferSelect;
export type MemoryRow = typeof schema.chatMemories.$inferSelect;
export type ReplyStyle = "padrao" | "ficha" | "curto" | "longo";

const uid = () => crypto.randomUUID();
export const approxTokens = (chars: number) => Math.ceil(chars / 3.5);

export function normalizeText(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}
async function valueHash(value: string): Promise<string> {
  const data = new TextEncoder().encode(normalizeText(value));
  const digest = await crypto.subtle.digest("SHA-256", data as unknown as ArrayBuffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const STOP = new Set(("a o e de do da dos das em no na nos nas um uma uns umas que para por com sem se ao aos as os "
  + "eu voce ele ela isso isto aquilo meu minha seu sua me te lhe foi ser esta estao era sao tem tinha ja nao sim "
  + "mas como quando onde quem qual quais quanto porque entao ai la ca aqui ali muito pouco mais menos bem mal").split(" "));
export function keywordsOf(text: string): string[] {
  return [...new Set(normalizeText(text).split(" ")
    .filter((w) => w.length >= 3 && !STOP.has(w)))];
}
function parseJsonArray(raw: string): string[] {
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}

// ---------- comprimento/ritmo: padrão do dono, sem atropelar a ficha ----------
export function lengthInstruction(style: ReplyStyle): string {
  switch (style) {
    case "ficha":
      return "Comprimento em cena: siga o comprimento e o ritmo que a ficha do personagem e o diretor deste chat pedirem — sem regra fixa de parágrafos do sistema. Cena completa mesmo assim: reação, diálogo e um gancho, sem enrolação vazia, sem repetir a fala do usuário e sem decidir por ele.";
    case "curto":
      return "Comprimento em cena: respostas curtas, 1 a 3 parágrafos separados por linha em branco, diretas, com reação e diálogo. Sem enrolação, sem repetir a fala do usuário e sem decidir por ele.";
    case "longo":
      return "Comprimento em cena: respostas longas e desenvolvidas, 6 a 10 parágrafos separados por linha em branco, mesmo quando o usuário escreve pouco. Cena completa: narração/ação e ambiente, reação, diálogo e gancho, com detalhe concreto — sem enrolação vazia, sem repetir a fala do usuário e sem decidir por ele.";
    default:
      return "Comprimento em cena: responda com 4 a 7 parágrafos separados por linha em branco, mesmo quando o usuário escreve pouco. Monte uma cena completa: narração/ação e ambiente, reação do personagem, diálogo e um gancho ou movimento que faça a cena andar. Preencha com detalhe concreto (gestos, expressões, sons, objetos, tensão) — sem enrolação vazia, sem repetir nem parafrasear a fala do usuário e sem decidir fala ou ação por ele. Se a ficha pedir frases curtas, mantenha esse jeito de falar dentro de parágrafos mais completos: a voz do personagem não muda, só a resposta fica mais desenvolvida.";
  }
}
export const paragraphTarget = (style: ReplyStyle): string =>
  style === "curto" ? "1–3 parágrafos" : style === "longo" ? "6–10 parágrafos"
  : style === "ficha" ? "os parágrafos que a ficha/diretor pedirem" : "4–7 parágrafos";

// ---------- comandos de memória do diretor (caminho garantido) ----------
// /decorar: rótulo = valor (apelidos: a, b)   ·   /decorar: valor
// /decorar nesta ramificação: ...  (escopo limitado)
// /corrigir: rótulo = novo valor   ·   /esquecer: rótulo
export interface MemoryCommand {
  op: "decorar" | "corrigir" | "esquecer";
  label: string; value: string; aliases: string[]; scope: "chat" | "branch";
}
const CMD_RE = /^\s*\/{1,2}\s*(decorar|corrigir|esquecer)(\s+nesta\s+ramifica[cç][aã]o)?\s*:\s*(.+)$/i;
export const isMemoryCommandLine = (line: string) => CMD_RE.test(line);

export function parseMemoryCommands(text: string): MemoryCommand[] {
  const out: MemoryCommand[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(CMD_RE);
    if (!m) continue;
    const op = (m[1] ?? "").toLowerCase() as MemoryCommand["op"];
    const scope = m[2] ? "branch" as const : "chat" as const;
    let rest = (m[3] ?? "").trim();
    const aliases: string[] = [];
    const aliasMatch = rest.match(/\(\s*apelidos?\s*:\s*([^)]+)\)\s*$/i);
    if (aliasMatch) {
      aliases.push(...(aliasMatch[1] ?? "").split(",").map((a) => a.trim()).filter(Boolean));
      rest = rest.slice(0, aliasMatch.index).trim();
    }
    if (op === "esquecer") {
      out.push({ op, label: rest, value: "", aliases, scope });
      continue;
    }
    const eqAt = rest.indexOf("=");
    if (eqAt > 0 && eqAt < 80) {
      out.push({
        op, label: rest.slice(0, eqAt).trim(),
        value: rest.slice(eqAt + 1).trim(), aliases, scope,
      });
    } else {
      // Sem rótulo: o valor inteiro é o fato; rótulo curto derivado.
      const label = rest.length > 60 ? rest.slice(0, 57).trimEnd() + "…" : rest;
      out.push({ op, label, value: rest, aliases, scope });
    }
  }
  return out.filter((c) => c.label && (c.op === "esquecer" || c.value));
}
// Mensagem só de comandos de memória: confirmação determinística do
// servidor, sem depender do modelo (nem da fila da ponte).
export function isPureMemoryCommand(text: string): boolean {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length > 0 && lines.every((l) => isMemoryCommandLine(l));
}

// ---------- escrita no overlay (log append-only) ----------
async function recordEvent(db: Db, chatId: string, memoryId: string | null,
  op: string, before: unknown, after: unknown, origin: string,
  sourceMessageId?: string | null) {
  await db.insert(schema.memoryEvents).values({
    id: uid(), chatId, memoryId, op,
    before: before === undefined ? null : JSON.stringify(before),
    after: after === undefined ? null : JSON.stringify(after),
    origin, sourceMessageId: sourceMessageId ?? null,
  });
}
const snapshot = (r: MemoryRow) => ({
  kind: r.kind, label: r.label, value: r.value, aliases: r.aliases,
  scope: r.scope, status: r.status, locked: r.locked, confidence: r.confidence,
});

export interface MemoryInput {
  kind: MemoryRow["kind"]; label: string; value: string;
  aliases?: string[]; scope?: "chat" | "branch";
  origin?: MemoryRow["origin"]; confidence?: number;
  evidence?: string | null; sourceMessageId?: string | null;
  anchorMessageId?: string | null; saidBy?: string | null;
  storyDate?: string | null; supersedesId?: string | null;
  status?: MemoryRow["status"]; locked?: boolean;
}

export async function createMemory(db: Db, chat: ChatRow, input: MemoryInput):
  Promise<MemoryRow | null> {
  const hash = await valueHash(input.value);
  const existing = await db.select().from(schema.chatMemories)
    .where(eq(schema.chatMemories.chatId, chat.id));
  // Lápide: o que o diretor mandou esquecer não ressuscita por extração.
  if (input.origin !== "director"
    && existing.some((r) => r.status === "forgotten" && r.valueHash === hash)) {
    return null;
  }
  // Dedupe: mesmo tipo+rótulo+valor já vigente não duplica. Para
  // extração/inferência, versão substituída/fechada/stale/revogada do
  // mesmo fato também conta: recalcular a memória a partir das
  // mensagens restantes (ex.: depois de apagar uma mensagem) não pode
  // ressuscitar como vigente o valor que /corrigir: já trocou, nem
  // reabrir pendência já quitada. Diretor decorando/corrigindo de novo
  // continua criando versão nova (só dedupe contra o vigente).
  const dupStatuses = input.origin === "director"
    ? ["active"]
    : ["active", "candidate", "superseded", "closed", "stale", "revoked"];
  const dup = existing.find((r) => dupStatuses.includes(r.status) && r.kind === input.kind
    && normalizeText(r.label) === normalizeText(input.label) && r.valueHash === hash);
  if (dup) return dup;
  const [row] = await db.insert(schema.chatMemories).values({
    id: uid(), chatId: chat.id, characterId: chat.characterId,
    kind: input.kind, label: input.label.slice(0, 200), value: input.value.slice(0, 4000),
    aliases: JSON.stringify(input.aliases ?? []),
    scope: input.scope ?? "chat",
    audience: JSON.stringify([`character:${chat.characterId}`, "director", "user"]),
    ownerParticipantId: chat.characterId,
    status: input.status ?? (input.kind === "candidate" ? "candidate" : "active"),
    origin: input.origin ?? "learned",
    confidence: input.confidence ?? 100,
    locked: input.locked ? 1 : 0,
    evidence: input.evidence ?? null,
    sourceMessageId: input.sourceMessageId ?? null,
    anchorMessageId: input.anchorMessageId ?? input.sourceMessageId ?? null,
    saidBy: input.saidBy ?? null,
    storyDate: input.storyDate ?? null,
    supersedesId: input.supersedesId ?? null,
    valueHash: hash,
  }).returning();
  if (!row) return null;
  await recordEvent(db, chat.id, row.id, "create", undefined, snapshot(row),
    row.origin, row.sourceMessageId);
  return row;
}

async function findByLabel(db: Db, chatId: string, label: string): Promise<MemoryRow[]> {
  const rows = await db.select().from(schema.chatMemories)
    .where(sql`${schema.chatMemories.chatId} = ${chatId}
      AND ${schema.chatMemories.status} IN ('active', 'candidate')`);
  const wanted = normalizeText(label);
  return rows.filter((r) => normalizeText(r.label) === wanted
    || parseJsonArray(r.aliases).some((a) => normalizeText(a) === wanted));
}

// Aplica /decorar/corrigir/esquecer no servidor, na hora, com leitura de
// volta. Retorna as confirmações visíveis ("Guardado: …").
export async function applyMemoryCommands(db: Db, chat: ChatRow, text: string,
  sourceMessageId: string | null, saidBy: string): Promise<string[]> {
  const confirmations: string[] = [];
  for (const cmd of parseMemoryCommands(text)) {
    if (cmd.op === "decorar") {
      // Decorar de novo o mesmo rótulo com valor novo = correção com
      // cadeia de versões (o antigo sai do vigente, fica no histórico).
      const prior = (await findByLabel(db, chat.id, cmd.label))
        .filter((r) => r.kind === "pinned" && r.status === "active");
      const row = await createMemory(db, chat, {
        kind: "pinned", label: cmd.label, value: cmd.value, aliases: cmd.aliases,
        scope: cmd.scope, origin: "director", confidence: 100,
        evidence: text.trim().slice(0, 500), sourceMessageId, saidBy,
        supersedesId: prior[0]?.id ?? null,
      });
      if (row) {
        for (const p of prior) {
          if (p.id === row.id) continue;
          await db.update(schema.chatMemories)
            .set({ status: "superseded", validTo: new Date().toISOString(), updatedAt: new Date() })
            .where(eq(schema.chatMemories.id, p.id));
          await recordEvent(db, chat.id, p.id, "supersede", snapshot(p),
            { ...snapshot(p), status: "superseded" }, "director", sourceMessageId);
        }
        const readBack = (await db.select().from(schema.chatMemories)
          .where(eq(schema.chatMemories.id, row.id)))[0];
        confirmations.push(`Guardado: ${readBack?.label ?? cmd.label} = ${readBack?.value ?? cmd.value}`
          + (cmd.scope === "branch" ? " (só nesta ramificação)" : ""));
      }
    } else if (cmd.op === "corrigir") {
      const targets = await findByLabel(db, chat.id, cmd.label);
      const target = targets.find((r) => r.status === "active") ?? targets[0];
      if (!target) {
        confirmations.push(`Não achei “${cmd.label}” na memória deste chat para corrigir.`);
        continue;
      }
      const row = await createMemory(db, chat, {
        kind: target.kind === "candidate" ? "fact" : target.kind,
        label: target.label, value: cmd.value,
        aliases: [...parseJsonArray(target.aliases), ...cmd.aliases],
        scope: target.scope, origin: "director", confidence: 100,
        evidence: text.trim().slice(0, 500), sourceMessageId, saidBy,
        supersedesId: target.id, locked: target.locked === 1,
      });
      if (row && row.id !== target.id) {
        await db.update(schema.chatMemories)
          .set({ status: "superseded", validTo: new Date().toISOString(), updatedAt: new Date() })
          .where(eq(schema.chatMemories.id, target.id));
        await recordEvent(db, chat.id, target.id, "supersede", snapshot(target),
          { ...snapshot(target), status: "superseded" }, "director", sourceMessageId);
      }
      confirmations.push(`Corrigido: ${cmd.label} = ${cmd.value} (o valor antigo ficou no histórico, fora do vigente).`);
    } else {
      const targets = await findByLabel(db, chat.id, cmd.label);
      if (targets.length === 0) {
        confirmations.push(`Não achei “${cmd.label}” na memória deste chat para esquecer.`);
        continue;
      }
      for (const t of targets) await forgetMemoryRow(db, t, sourceMessageId);
      confirmations.push(`Esquecido: ${cmd.label}. Valor, índices e derivados removidos; não volta por resumo antigo.`);
    }
  }
  return confirmations;
}

// Esquecer remove valor/apelidos/evidência e deixa só a lápide (hash),
// para a extração não ressuscitar o fato.
export async function forgetMemoryRow(db: Db, row: MemoryRow, sourceMessageId?: string | null) {
  await db.update(schema.chatMemories).set({
    value: "", aliases: "[]", evidence: null, status: "forgotten",
    label: row.label, updatedAt: new Date(),
  }).where(eq(schema.chatMemories.id, row.id));
  // Derivados: candidatos/inferidos com o mesmo valor também caem.
  const derived = await db.select().from(schema.chatMemories)
    .where(sql`${schema.chatMemories.chatId} = ${row.chatId}
      AND ${schema.chatMemories.valueHash} = ${row.valueHash}
      AND ${schema.chatMemories.id} <> ${row.id}
      AND ${schema.chatMemories.status} IN ('active', 'candidate', 'stale')`);
  // Versões substituídas do mesmo rótulo também perdem o valor:
  // esquecer é esquecer, não só tirar do vigente.
  const versions = (await chatMemories(db, row.chatId)).filter((r) =>
    r.id !== row.id && normalizeText(r.label) === normalizeText(row.label)
    && r.status !== "forgotten");
  // Cada linha apagada pelo esquecer ganha o próprio evento (sem o
  // valor): é o que permite, ao apagar depois a mensagem do /esquecer:,
  // saber quais lápides nasceram dela — e só delas — para removê-las e
  // recalcular a memória das mensagens restantes.
  for (const v of versions) {
    await db.update(schema.chatMemories).set({
      value: "", aliases: "[]", evidence: null, status: "forgotten", updatedAt: new Date(),
    }).where(eq(schema.chatMemories.id, v.id));
    await recordEvent(db, row.chatId, v.id, "forget",
      { forgotten: true }, { forgotten: true, label: v.label },
      "director", sourceMessageId ?? null);
  }
  for (const d of derived) {
    if (versions.some((v) => v.id === d.id)) continue;
    await db.update(schema.chatMemories).set({
      value: "", aliases: "[]", evidence: null, status: "forgotten", updatedAt: new Date(),
    }).where(eq(schema.chatMemories.id, d.id));
    await recordEvent(db, row.chatId, d.id, "forget",
      { forgotten: true }, { forgotten: true, label: d.label },
      "director", sourceMessageId ?? null);
  }
  await recordEvent(db, row.chatId, row.id, "forget",
    { forgotten: true }, { forgotten: true, label: row.label },
    "director", sourceMessageId ?? null);
}

// ---------- visibilidade no caminho ativo ----------
export function memoryVisible(r: MemoryRow, pathIds: Set<string>): boolean {
  if (r.status !== "active") return false;
  const anchor = r.anchorMessageId ?? r.sourceMessageId;
  if (r.scope === "branch") return Boolean(anchor && pathIds.has(anchor));
  // Aprendido/inferido da cena vale só onde a origem está no caminho:
  // variante abandonada deixa de valer e volta se reativada, sem vazar
  // para a ramificação irmã. Diretor (decorado/edição) vale no chat todo.
  if (r.origin === "learned" || r.origin === "inferred") {
    return !r.sourceMessageId || pathIds.has(r.sourceMessageId);
  }
  return true;
}
export async function chatMemories(db: Db, chatId: string): Promise<MemoryRow[]> {
  return db.select().from(schema.chatMemories)
    .where(eq(schema.chatMemories.chatId, chatId))
    .orderBy(asc(schema.chatMemories.createdAt));
}

// ---------- janela literal por orçamento (fase 0) ----------
export const HISTORY_CHAR_BUDGET = 56_000;
export const HISTORY_MAX_MESSAGES = 220;
export function windowHistory(full: MsgRow[], historyLimit: number,
  charBudget = HISTORY_CHAR_BUDGET): { rows: MsgRow[]; truncated: boolean; chars: number; cut: number } {
  const maxMessages = Math.max(2, Math.min(historyLimit, HISTORY_MAX_MESSAGES));
  const picked: MsgRow[] = [];
  let chars = 0;
  for (let i = full.length - 1; i >= 0; i--) {
    const m = full[i];
    if (!m) continue;
    const cost = Math.min(m.text.length, 8000) + 40;
    // Mínimo garantido de mensagens recentes mesmo se forem enormes.
    if (picked.length >= 12 && (picked.length >= maxMessages || chars + cost > charBudget)) break;
    picked.unshift(m);
    chars += cost;
    if (picked.length >= maxMessages) break;
  }
  return { rows: picked, truncated: picked.length < full.length, chars, cut: full.length - picked.length };
}

// ---------- recuperação antes de responder (fase 1+2) ----------
export interface Consulted { id: string; label: string; kind: string; why: string }
export interface LayerMetric { chars: number; tokens: number; included: number; cut: number }
export interface MemoryPacket {
  text: string; consulted: Consulted[];
  metrics: Record<string, LayerMetric>;
  pinnedOverflow: boolean; matchedPinned: MemoryRow[];
}
const PINNED_BUDGET = 8000; // ~2.000 tokens reservados p/ decorados
const STATE_BUDGET = 3000;
const FACT_BUDGET = 6000;
const SEARCH_BUDGET = 4000;
const SUMMARY_BUDGET = 6000;

function matchScore(r: MemoryRow, queryNorm: string, queryKeys: Set<string>): number {
  let score = 0;
  const label = normalizeText(r.label);
  if (label && queryNorm.includes(label)) score += 10;
  for (const a of parseJsonArray(r.aliases)) {
    const an = normalizeText(a);
    if (an && queryNorm.includes(an)) score += 9;
  }
  const hay = new Set(keywordsOf(`${r.label} ${r.value} ${parseJsonArray(r.aliases).join(" ")}`));
  for (const k of queryKeys) if (hay.has(k)) score += 2;
  // Número/código exato citado na pergunta casa com o valor literal.
  for (const token of queryNorm.split(" ")) {
    if (/^[0-9][0-9-]{2,}$/.test(token) && normalizeText(r.value).includes(token)) score += 12;
  }
  return score;
}

export async function buildMemoryPacket(db: Db, chat: ChatRow, path: MsgRow[],
  query: string, windowIds: Set<string>,
  resolve: (s: string) => string,
  // Quem está olhando (reservado multi-bot): audiência filtra ANTES de
  // compilar — sussurro de um nunca entra no pacote do outro.
  viewerId: string = chat.characterId): Promise<MemoryPacket> {
  const pathIds = new Set(path.map((m) => m.id));
  const all = await chatMemories(db, chat.id);
  const visible = all.filter((r) => memoryVisible(r, pathIds))
    .filter((r) => {
      const audience = parseJsonArray(r.audience);
      return audience.length === 0 || audience.includes("public")
        || audience.includes(`character:${viewerId}`);
    });
  const queryNorm = normalizeText(query);
  const queryKeys = new Set(keywordsOf(query));
  const consulted: Consulted[] = [];
  const metrics: Record<string, LayerMetric> = {};
  const sections: string[] = [];
  const line = (r: MemoryRow) => `- ${resolve(r.label)}: ${resolve(r.value)}`
    + (r.storyDate ? ` (na história: ${r.storyDate})` : "");

  // Decorados: determinístico antes de qualquer busca. Casados primeiro,
  // depois os demais até o teto; acima disso, índice de rótulos.
  const pinned = visible.filter((r) => r.kind === "pinned")
    .map((r) => ({ r, score: matchScore(r, queryNorm, queryKeys) }))
    .sort((a, b) => b.score - a.score
      || b.r.updatedAt.getTime() - a.r.updatedAt.getTime());
  const matchedPinned = pinned.filter((p) => p.score > 0).map((p) => p.r);
  let pinnedChars = 0;
  const pinnedLines: string[] = [];
  const pinnedIndex: string[] = [];
  for (const { r, score } of pinned) {
    const l = line(r);
    if (pinnedChars + l.length <= PINNED_BUDGET || score >= 9) {
      pinnedLines.push(l);
      pinnedChars += l.length;
      consulted.push({ id: r.id, label: r.label, kind: r.kind, why: score > 0 ? "decorado casado com a pergunta" : "decorado sempre presente" });
    } else {
      pinnedIndex.push(r.label);
    }
  }
  metrics.pinned = {
    chars: pinnedChars, tokens: approxTokens(pinnedChars),
    included: pinnedLines.length, cut: pinnedIndex.length,
  };
  if (pinnedLines.length > 0) {
    sections.push("## Fatos mandados decorar (não decaem; valor exato, nunca invente outro)\n"
      + pinnedLines.join("\n")
      + (pinnedIndex.length > 0
        ? `\nÍndice de outros decorados guardados (peça pelo rótulo se precisar): ${pinnedIndex.join("; ")}`
        : "")
      + "\nSe perguntarem um fato decorado que não está aqui nem no índice, diga que não tem esse registro — não chute. Se houver dois registros parecidos, pergunte qual.");
  }

  // Estado atual + pendências abertas: sempre presentes.
  const stateRows = visible.filter((r) => r.kind === "state" || r.kind === "delta");
  const pendingRows = visible.filter((r) => r.kind === "pending");
  let stateChars = 0;
  const stateLines: string[] = [];
  for (const r of [...stateRows.slice(-12), ...pendingRows]) {
    const l = (r.kind === "pending" ? "- Pendência aberta: " : "- Estado: ")
      + `${resolve(r.label)}: ${resolve(r.value)}`;
    if (stateChars + l.length > STATE_BUDGET && stateLines.length > 0) break;
    stateLines.push(l);
    stateChars += l.length;
    consulted.push({ id: r.id, label: r.label, kind: r.kind, why: r.kind === "pending" ? "pendência aberta" : "estado atual" });
  }
  metrics.state = {
    chars: stateChars, tokens: approxTokens(stateChars),
    included: stateLines.length,
    cut: Math.max(0, stateRows.length + pendingRows.length - stateLines.length),
  };
  if (stateLines.length > 0) {
    sections.push("## Estado atual e pendências deste chat\n" + stateLines.join("\n"));
  }

  // Fatos/relações/episódios/linha do tempo: por menção e palavra-chave.
  const factKinds = new Set(["fact", "relation", "episode", "timeline"]);
  const facts = visible.filter((r) => factKinds.has(r.kind))
    .map((r) => ({ r, score: matchScore(r, queryNorm, queryKeys) }))
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score);
  let factChars = 0;
  const factLines: string[] = [];
  const labelsSeen = new Map<string, string>();
  for (const { r } of facts) {
    const l = line(r) + (r.evidence ? ` [origem: “${resolve(r.evidence).slice(0, 160)}”]` : "");
    if (factChars + l.length > FACT_BUDGET && factLines.length > 0) break;
    const prior = labelsSeen.get(normalizeText(r.label));
    factLines.push(prior && prior !== r.value
      ? `${l} (contradição preservada: também consta “${resolve(prior)}” — não apague nenhuma das versões sem o diretor mandar)`
      : l);
    labelsSeen.set(normalizeText(r.label), r.value);
    factChars += l.length;
    consulted.push({ id: r.id, label: r.label, kind: r.kind, why: "mencionado/relevante para a mensagem atual" });
  }
  metrics.facts = {
    chars: factChars, tokens: approxTokens(factChars),
    included: factLines.length, cut: facts.length - factLines.length,
  };
  if (factLines.length > 0) {
    sections.push("## Memória longa relevante deste chat\n" + factLines.join("\n"));
  }

  // Busca textual nas mensagens fora da janela, com trecho e vizinhos.
  let searchChars = 0;
  const searchLines: string[] = [];
  if (queryKeys.size > 0) {
    const scored = path
      .map((m, i) => ({ m, i, score: keywordsOf(m.text).filter((k) => queryKeys.has(k)).length }))
      // Comando de memória e confirmação nunca voltam por busca: valor
      // corrigido/esquecido não ressuscita pelo trecho original.
      .filter((x) => x.score >= 2 && !windowIds.has(x.m.id) && x.m.text.trim()
        && !isPureMemoryCommand(x.m.text)
        && !/^(Guardado|Corrigido|Esquecido):/.test(x.m.text.trim()))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
    for (const { m, i } of scored) {
      const snippet = resolve(packetTextOf(m)).replace(/\s+/g, " ").slice(0, 420);
      const neighbor = path[i + 1] && !windowIds.has(path[i + 1]?.id ?? "")
        ? ` → ${resolve(packetTextOf(path[i + 1])).replace(/\s+/g, " ").slice(0, 220)}` : "";
      const l = `- [mensagem #${i}] ${snippet}${neighbor}`;
      if (searchChars + l.length > SEARCH_BUDGET && searchLines.length > 0) break;
      searchLines.push(l);
      searchChars += l.length;
      consulted.push({ id: m.id, label: `mensagem #${i}`, kind: "search", why: "busca textual fora da janela" });
    }
  }
  metrics.search = {
    chars: searchChars, tokens: approxTokens(searchChars),
    included: searchLines.length, cut: 0,
  };
  if (searchLines.length > 0) {
    sections.push("## Trechos antigos recuperados por busca\n" + searchLines.join("\n"));
  }

  // Resumos hierárquicos válidos no caminho ativo.
  const summaries = await db.select().from(schema.chatSummaries)
    .where(eq(schema.chatSummaries.chatId, chat.id))
    .orderBy(asc(schema.chatSummaries.createdAt));
  const validSummaries = summaries.filter((s) =>
    (!s.toMessageId || pathIds.has(s.toMessageId))
    && (!s.fromMessageId || pathIds.has(s.fromMessageId)));
  let summaryChars = 0;
  const summaryLines: string[] = [];
  for (const s of validSummaries.slice(-4)) {
    const l = `- (${s.level === "chapter" ? "capítulo" : "cena"}) ${resolve(s.text)}`;
    if (summaryChars + l.length > SUMMARY_BUDGET && summaryLines.length > 0) break;
    summaryLines.push(l);
    summaryChars += l.length;
    consulted.push({ id: s.id, label: `resumo ${s.level}`, kind: "summary", why: "resumo hierárquico do caminho ativo" });
  }
  metrics.summaries = {
    chars: summaryChars, tokens: approxTokens(summaryChars),
    included: summaryLines.length, cut: validSummaries.length - summaryLines.length,
  };
  if (summaryLines.length > 0) {
    sections.push("## Resumos anteriores (originais continuam guardados)\n" + summaryLines.join("\n"));
  }

  return {
    text: sections.length > 0
      ? "\n\n# Memória deste chat (cópia viva; vale só aqui, não é o preset base)\n" + sections.join("\n\n")
      : "",
    consulted, metrics,
    pinnedOverflow: pinnedIndex.length > 0,
    matchedPinned,
  };
}

// ---------- extração separada da cena ----------
// Determinística e validada no servidor: padrão explícito vira fato com
// evidência literal; inferência fraca vira candidato do diretor. O modelo
// da ponte também pode propor operações estruturadas no finalize — elas
// só viram fato com evidência literal presente na mensagem de origem.
// :: do dono é marca de narrador até o fim da linha (começo da linha
// ou depois da ação/fala, com ou sem espaço depois; colado depois de
// letra/número, tipo "12::30", segue texto comum).
const splitNarratorMark = (line: string):
  { before: string; narrator: string | null } => {
  const start = line.match(/^\s*::[ \t]?(.*)$/);
  if (start) return { before: "", narrator: (start[1] ?? "").trim() };
  // Com ou sem espaço depois do ::: o que protege de disparo sem
  // querer é o que vem ANTES. Colado depois de letra/número é texto
  // comum ("12::30", "palavra::outra"); depois de espaço, fechamento
  // de ação ou pontuação é marca ("*acao*::passos", "*acao* ::passos").
  for (const mid of line.matchAll(/::/g)) {
    const idx = mid.index;
    const prev = idx > 0 ? line[idx - 1] ?? "" : "";
    if (/[\p{L}\p{N}_]/u.test(prev)) continue;
    return {
      before: line.slice(0, idx).trimEnd(),
      narrator: line.slice(idx + 2).trim(),
    };
  }
  return { before: line, narrator: null };
};
// Na extração entra o conteúdo narrado (fato da cena), sem a marca
// poluir evidência/valor. Marca vazia some. Direção / fora da cena.
const sceneOf = (m: MsgRow) => m.role === "user"
  ? m.text.split("\n")
      .filter((l) => !/^\s*\//.test(l))
      .map((l) => {
        const { before, narrator } = splitNarratorMark(l);
        if (narrator === null) return l;
        return [before, narrator].filter(Boolean).join(" ");
      })
      .join("\n").trim()
  : m.text;
// Trecho recuperado por busca vai para o pacote: trecho :: do dono
// vira o bloco interno de narrador, igual ao histórico da janela.
const packetTextOf = (m: MsgRow | undefined) => {
  if (!m) return "";
  if (m.role !== "user") return m.text;
  return m.text.split("\n").map((l) => {
    const { before, narrator } = splitNarratorMark(l);
    if (narrator === null) return l;
    if (!narrator) return before;
    const tag = `[[narrador]]${narrator}[[/narrador]]`;
    return before ? `${before} ${tag}` : tag;
  }).join("\n");
};
// Pedido ao diretor para NARRAR a cena como narrador — pelos dois
// lados, a cena inteira, passagem de tempo narrando. Nesse caso a
// resposta não tem dono: balão de narrador sem nome e sem foto, mesmo
// que a narração inclua ação/fala do usuário E do personagem. Sem
// esta classificação a resposta nascia como mensagem do personagem e
// bastava a fala dela ficar fora do bloco [[narrador]] para sair no
// card dela, com nome e foto (bug relatado pelo dono). Não confundir
// com pedir para o PERSONAGEM narrar/contar algo ("faz ela narrar
// uma história" continua mensagem dela), nem com ajuste/mundo
// pontual, que seguem como sempre.
export function isNarratorDirection(raw: string): boolean {
  const t = normalizeText(raw);
  if (!t) return false;
  // Negação explícita nunca vira narração sem dono.
  if (/\b(sem narrador|nao narra|nao narrar|nao seja o narrador|para de narrar|pare de narrar)\b/.test(t)) return false;
  // Personagem como sujeito do narrar/contar/descrever: é cena dela.
  if (/\b(faz|faca|manda|mande|pede|peca|deixa|deixe)\s+(pra\s+|para\s+)?(ela|ele|o personagem|a personagem)\s+(narrar|contar|descrever|falar)\b/.test(t)) return false;
  if (/^(ela|ele)\s+(narra|narrando|conta|descreve)\b/.test(t.replace(/^diretor\s+/, ""))) return false;
  const narrateVerb = /\b(narra|narre|narrar|narrando|narracao)\b/.test(t);
  // "narra como narrador", "seja/vira o narrador", "voz/modo narrador",
  // linha começando chamando o narrador para narrar.
  if (/\bnarrador(a)?\b/.test(t)
    && (narrateVerb || /\b(como|seja|vira|virar|assume|assumir|voz|modo|fala|falar|conta|contar|descreve|descrever)\b/.test(t)
      || /^(diretor\s+)?narrador(a)?\b/.test(t))) return true;
  // Falar/assumir pelos dois lados, sem precisar da palavra narrador.
  if (/\b(pelos dois|por nos dois|os dois lados|ambos os lados|por mim e (por )?(ela|ele)|por (ela|ele) e por mim)\b/.test(t)
    && /\b(narra|narre|narrar|narrando|fala|fale|falar|assume|assumir|interpreta|interpretar|controla|controlar|conta|conte|contar|descreve|descreva|descrever|escreve|escrever)\b/.test(t)) return true;
  if (/\b(fala|fale|falar|assume|assumir|interpreta|interpretar)\s+por mim\b/.test(t)) return true;
  // Narrar a cena/momento/o que acontece, ou narrar como ordem direta.
  if (narrateVerb && (/\b(cena|momento|acontece|acontecendo|aconteceu|inteira|inteiro|toda|todo|tudo|conversa|dialogo|encontro|tempo|noite|manha|dia|semana|mes|ano|horas)\b/.test(t)
    || /^(diretor\s+)?(agora\s+)?(narra|narre)\b/.test(t)
    || /\b(quero|preciso|pode|consegue|vai|va)\s+(que\s+voce\s+)?(narra|narre|narrar|narrando)\b/.test(t))) return true;
  // Descrever/contar/escrever a cena inteira ou o que acontece.
  if (/\b(descreve|descreva|descrever|descrevendo|conta|conte|contar|contando|escreve|escreva|escrever|escrevendo)\b/.test(t)
    && /\b(cena inteira|toda a cena|cena toda|a cena|essa cena|este momento|esse momento|o momento|o que acontece|o que aconteceu|o que vai acontecer)\b/.test(t)) return true;
  // Passagem de tempo narrando (salto seco sem narrar segue mundo
  // pontual, balão curto de narrador como sempre).
  if (/\b(passa|passar|passando|avanca|avancar|pula|pular|salta|saltar|passagem)\b/.test(t)
    && /\b(tempo|horas|dias|semana|mes|ano|manha|tarde|noite|madrugada)\b/.test(t)
    && (narrateVerb || /\b(descrevendo|contando)\b/.test(t))) return true;
  // Terceira pessoa sobre a cena inteira.
  if (/\bterceira pessoa\b/.test(t)
    && /\b(narra|narrar|descreve|descrever|conta|contar|escreve|escrever)\b/.test(t)) return true;
  // Assumir/conduzir a narração ou a cena.
  if (/\b(assume|assumir|conduz|conduzir|toma conta)\b/.test(t)
    && /\b(narracao|cena)\b/.test(t)) return true;
  return false;
}

// Narrador E personagem falando, em cards separados (regra do dono:
// nunca mais de 2 cards por turno — narrador no começo ou no final
// ganha card próprio sem nome/foto, personagem fica com o dele; no
// meio, o narrador continua dentro do card do personagem). Diferente
// da narração sem dono acima, onde o narrador fala pelos dois num
// balão só: aqui o personagem fala por si, no card dele. Exemplos:
// "responde com o narrador e usa o personagem tambem", "narrador fala,
// fecha o card, depois vem um card so dela", "ela fala e o narrador
// fecha no final".
export function isNarratorPlusCharacterDirection(raw: string): boolean {
  const t = normalizeText(raw);
  if (!t || !/\bnarrador(a)?\b/.test(t)) return false;
  if (/\b(sem narrador|nao narra|nao narrar|para de narrar|pare de narrar)\b/.test(t)) return false;
  // Pelos dois lados = narração sem dono, não dois cards.
  if (/\b(pelos dois|por nos dois|os dois lados|ambos os lados|por mim e (por )?(ela|ele)|por (ela|ele) e por mim)\b/.test(t)) return false;
  const twoCards = /\b(dois cards|2 cards|dois baloes|2 baloes|card (separado|proprio|so (dele|dela|do narrador|do personagem))|balao (separado|proprio)|separa(do|r)? (o|em|os)? ?(narrador|cards?|baloes))\b/.test(t);
  const alsoCharacter = /\b(tambem|depois|em seguida|e (a|o|ela|ele) (fala|responde|reage|entra|age)|usa (a|o|ela|ele)|com (a|o) personagem|personagem (tambem|fala|responde|reage|entra)|ela (tambem|fala|responde|reage)|ele (tambem|fala|responde|reage))\b/.test(t);
  return twoCards || alsoCharacter;
}

// Onde o card do narrador entra no par: começo (padrão) ou final,
// quando o pedido põe o personagem primeiro / narrador fechando.
export function narratorCardPosition(raw: string): "start" | "end" {
  const t = normalizeText(raw);
  // "narrador fala, fecha o card, depois vem um card so dela" é
  // começo: fechar o próprio card não é fechar a resposta.
  if (/\b(depois|em seguida|por ultimo|no final)\b[^.]*\bnarrador(a)?\b/.test(t)
    || /\bnarrador(a)?\b[^.]*\b(no final|por ultimo|fechando a (cena|resposta|mensagem))\b/.test(t)
    || /\b(personagem|ela|ele)\b[^.]*\b(fala|responde|reage)\b[^.]*\bnarrador(a)?\b/.test(t)
    || /\b(personagem|ela|ele)\b[^.]*\b(primeiro|antes)\b/.test(t)) return "end";
  return "start";
}

// Pergunta de verdade ao diretor (ele responde em texto, fora de cena)
// vs ordem de bastidor (executa em silêncio na cena). Regra do dono
// (bug de 2026-12-31, "/esses dois. sao macho ou femea?" saiu no
// card do personagem): linha do diretor TERMINANDO em "?" é pergunta
// por padrão — mesmo sem palavra interrogativa, com grafia informal/
// sem acento e referência solta antes do ponto. Só não é pergunta o
// pedido explícito de narração (acima) ou a ordem de cena explícita
// (imperativo de bastidor no começo: "/diretor faz chover?",
// "/diretor pode fazer chover?", "/diretor eu quero que ele repita?").
// Pergunta ao diretor também NÃO vira direção vigente: quem monta
// notas de direção e a extração de memória filtra por aqui.
export function isDirectorQuestion(raw: string): boolean {
  const t = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/^(diretor|agente)\b[,:]?\s*/, "").trim();
  if (!t) return false;
  if (/^(decorar|corrigir|esquecer)\b/.test(t)) return false;
  if (isNarratorDirection(raw)) return false;
  // "faz sentido...?" / "deixa eu ver, ...?" são pergunta, não ordem.
  if (/^(faz sentido|deixa eu (ver|pensar))\b/.test(t)) return true;
  if (/^(faz|faca|coloca|poe|bota|joga|mostra|leva|vira|transforma|muda|troca|repete|repetir|traduz|traduza|comeca|termina|encerra|abre|fecha|traz|deixa|para|continua|aumenta|diminui|cria|apaga|remove|adiciona|manda|narra|narre|quero que|eu quero que|preciso que|ele vai|ela vai|agora ele|agora ela)\b/.test(t)) return false;
  // "pode/consegue/da pra + verbo de mexer na cena" é ordem educada;
  // "pode me dizer/explicar/contar?" e "pode ser...?" são pergunta.
  if (/^(pode|consegue|da pra)\s+(fazer|colocar|mudar|trocar|repetir|traduzir|comecar|continuar|parar|narrar|criar|apagar|remover|adicionar|mandar|deixar|trazer|abrir|fechar|aumentar|diminuir|chover|aparecer|entrar|sair|virar|transformar|mostrar|levar|botar|jogar)\b/.test(t)) return false;
  if (/\b(me responde|responde pra mim|me explica|explica pra mim|me diz|me conta|quero saber|preciso saber)\b/.test(t)) return true;
  if (/^como (fazer|faco|deixo|coloco)\b/.test(t)) return false;
  // Padrão novo: terminou em "?", é pergunta ao diretor.
  if (/\?["'\u201d\u2019)]*$/.test(t)) return true;
  if (!t.includes("?")) return false;
  if (/^(o que|qual|quais|quem|quando|onde|por ?que|quanto|quantos|quantas|como)\b/.test(t)) return true;
  if (/^(ele|ela|voce|isso|esse|essa|o personagem|a personagem)\b[^?]*\b(sabe|conhece|lembra|quer|gosta|esta|ta|foi|e|tem|pode|sao)\b/.test(t)) return true;
  return /\b(o que|qual|quais|quem|quando|onde|por ?que|quanto|quantos)\b/.test(t);
}

const directionOf = (m: MsgRow) => m.role === "user"
  ? m.text.split("\n").map((l) => l.match(/^\s*\/{1,2}\s?(.*)$/)?.[1]?.trim() ?? "")
      .filter((l) => l && !isMemoryCommandLine(`/ ${l}`) && !isDirectorQuestion(l))
  : [];

export async function extractMemories(db: Db, chat: ChatRow, path: MsgRow[]):
  Promise<{ created: number; candidates: number }> {
  let created = 0;
  let candidates = 0;
  try {
    const fromIdx = chat.memoryExtractedUpTo
      ? path.findIndex((m) => m.id === chat.memoryExtractedUpTo)
      : -1;
    const todo = fromIdx >= 0 ? path.slice(fromIdx + 1) : path;
    for (const m of todo) {
      if (m.status !== "complete" && m.status !== "interrupted") continue;
      const scene = sceneOf(m);
      const who = m.role === "user" ? "usuário" : "personagem";
      const add = async (input: MemoryInput) => {
        const row = await createMemory(db, chat, {
          scope: "branch", origin: "learned", confidence: 80,
          evidence: scene.slice(0, 300), sourceMessageId: m.id, saidBy: who,
          ...input,
        });
        if (row && row.sourceMessageId === m.id) {
          if (row.kind === "candidate") candidates++; else created++;
        }
      };
      // Direção vigente do diretor vira estado deste chat (ancorado).
      for (const dir of directionOf(m)) {
        await add({
          kind: "state", label: "Direção vigente", value: dir,
          evidence: `/ ${dir}`.slice(0, 300), confidence: 100,
        });
        if (/(anos?|dias?|meses|semanas?)\s+(depois|antes)|no dia seguinte|na manh[aã] seguinte|salto de tempo/i.test(dir)) {
          await add({ kind: "timeline", label: "Salto de tempo/lugar", value: dir, confidence: 100 });
        }
      }
      if (!scene) continue;
      const promise = scene.match(/(prometo[^.!?\n]*|juro que[^.!?\n]*|te devo[^.!?\n]*|vou te (?:pagar|devolver|entregar)[^.!?\n]*|fica(?:ndo)? devendo[^.!?\n]*)/i);
      if (promise) {
        await add({ kind: "pending", label: `Promessa (${who})`, value: (promise[1] ?? "").trim() });
      }
      const name = scene.match(/(?:meu nome é|me chamo)\s+([A-ZÀ-Ú][\wÀ-ú'-]+(?:\s+[A-ZÀ-Ú][\wÀ-ú'-]+)?)/);
      if (name && m.role === "user") {
        await add({ kind: "fact", label: "Nome dito pelo usuário", value: name[1] ?? "" });
      }
      const home = scene.match(/\b(?:moro|mora|vive|vivendo)\s+em\s+([^.,;\n]{2,60})/i);
      if (home) await add({ kind: "fact", label: `Onde ${who} mora`, value: (home[1] ?? "").trim() });
      const taste = scene.match(/\b(gosto|gosta|odeio|odeia|tenho medo|tem medo|alergi\w+\s+a)\s+(?:de\s+)?([^.,;\n]{2,60})/i);
      if (taste) {
        await add({
          kind: "fact",
          label: `${who} — ${(taste[1] ?? "").toLowerCase()}`,
          value: (taste[2] ?? "").trim(),
        });
      }
      const rel = scene.match(/\bé\s+(meu|minha)\s+(irmão|irmã|amigo|amiga|namorado|namorada|esposo|esposa|mãe|pai|filho|filha)\b/i);
      if (rel) {
        await add({ kind: "relation", label: `Relação (${who})`, value: scene.slice(0, 160) });
      }
      // Código/número dito em cena sem "decorar": candidato, sem garantia.
      const code = scene.match(/\b(código|senha|número|numero)(?:\s+[\wÀ-ú]+){0,3}?\s+(?:é|eh|:)\s*([0-9][0-9\- ]{2,20})/i);
      if (code && !/decor/i.test(scene)) {
        await add({
          kind: "candidate", label: (code[1] ?? "número").toLowerCase(),
          value: (code[2] ?? "").trim(), origin: "inferred", confidence: 50,
        });
      }
      // "decora/guarda isso" em linguagem natural: candidato proposto,
      // nunca garantia sem confirmação do diretor.
      const natural = scene.match(/\b(?:decora|guarda|lembra)\s+(?:isso|isto|esse|essa|este|esta)?\s*:?\s*(.{3,160})/i);
      if (natural && m.role === "user" && !code) {
        await add({
          kind: "candidate", label: "Pedido para decorar (confirmar)",
          value: (natural[1] ?? "").trim(), origin: "inferred", confidence: 50,
        });
      }
      // Encerramento de pendência por palavra de quitação + sobreposição.
      if (/\b(paguei|devolvi|entreguei|cumpri|quitei|resolvido)\b/i.test(scene)) {
        const pendings = (await chatMemories(db, chat.id))
          .filter((r) => r.kind === "pending" && r.status === "active");
        const keys = new Set(keywordsOf(scene));
        for (const p of pendings) {
          if (keywordsOf(p.value).some((k) => keys.has(k))) {
            await db.update(schema.chatMemories)
              .set({ status: "closed", validTo: new Date().toISOString(), updatedAt: new Date() })
              .where(eq(schema.chatMemories.id, p.id));
            await recordEvent(db, chat.id, p.id, "close", snapshot(p),
              { ...snapshot(p), status: "closed" }, "learned", m.id);
          }
        }
      }
    }
    const last = path.at(-1);
    await db.update(schema.chats).set({
      memoryExtractedUpTo: last?.id ?? chat.memoryExtractedUpTo,
      memoryStale: 0,
    }).where(eq(schema.chats.id, chat.id));
  } catch {
    // Degradação visível: janela maior continua valendo, painel avisa.
    await db.update(schema.chats).set({ memoryStale: 1 })
      .where(eq(schema.chats.id, chat.id)).catch(() => {});
  }
  return { created, candidates };
}

export interface MemoryOp {
  kind: MemoryRow["kind"]; label: string; value: string;
  evidence: string; sourceMessageId: string; aliases?: string[];
  confidence?: number;
}
// Operações propostas pelo modelo: validadas — evidência tem que ser
// trecho literal da mensagem de origem no caminho; sem isso, candidato.
export async function applyMemoryOps(db: Db, chat: ChatRow, path: MsgRow[],
  ops: MemoryOp[]): Promise<{ accepted: number; candidates: number }> {
  let accepted = 0;
  let candidates = 0;
  const byId = new Map(path.map((m) => [m.id, m]));
  for (const op of ops.slice(0, 20)) {
    let source = byId.get(op.sourceMessageId);
    if (!source || !op.label.trim() || !op.value.trim()) continue;
    // Turno em dois cards: evidência pode estar no outro card do par.
    if (source.groupId
      && !normalizeText(source.text).includes(normalizeText(op.evidence))) {
      const mate = path.find((x) => x.groupId === source?.groupId
        && x.id !== source?.id
        && normalizeText(x.text).includes(normalizeText(op.evidence)));
      if (mate) source = mate;
    }
    const literal = normalizeText(source.text).includes(normalizeText(op.evidence))
      && op.evidence.trim().length >= 4;
    const strong = literal && (op.confidence ?? 80) >= 70 && op.kind !== "pinned";
    const row = await createMemory(db, chat, {
      kind: strong ? op.kind : "candidate",
      label: op.label, value: op.value, aliases: op.aliases ?? [],
      scope: "branch", origin: "inferred",
      confidence: op.confidence ?? 80,
      evidence: op.evidence.slice(0, 300), sourceMessageId: source.id,
      saidBy: source.role === "user" ? "usuário" : "personagem",
    });
    if (row) { if (strong) accepted++; else candidates++; }
  }
  return { accepted, candidates };
}

// Editar mensagem antiga invalida o derivado depois dela neste caminho.
export async function markStaleAfter(db: Db, chat: ChatRow, path: MsgRow[],
  editedMessageId: string): Promise<number> {
  const idx = path.findIndex((m) => m.id === editedMessageId);
  if (idx < 0) return 0;
  const laterIds = new Set(path.slice(idx + 1).map((m) => m.id));
  const rows = (await chatMemories(db, chat.id)).filter((r) =>
    r.status === "active" && r.origin !== "director"
    && r.sourceMessageId && laterIds.has(r.sourceMessageId));
  for (const r of rows) {
    await db.update(schema.chatMemories)
      .set({ status: "stale", updatedAt: new Date() })
      .where(eq(schema.chatMemories.id, r.id));
    await recordEvent(db, chat.id, r.id, "stale", snapshot(r),
      { ...snapshot(r), status: "stale" }, "director", editedMessageId);
  }
  if (rows.length > 0) {
    await db.update(schema.chats).set({ memoryStale: 1, memoryExtractedUpTo: editedMessageId })
      .where(eq(schema.chats.id, chat.id));
  }
  return rows.length;
}

// ---------- arquivos deste chat (overlay renderizado, editável) ----------
export async function renderChatFiles(db: Db, chat: ChatRow, path: MsgRow[],
  baseContext: string): Promise<{ name: string; content: string }[]> {
  const pathIds = new Set(path.map((m) => m.id));
  const visible = (await chatMemories(db, chat.id))
    .filter((r) => memoryVisible(r, pathIds));
  const section = (title: string, kinds: string[]) => {
    const rows = visible.filter((r) => kinds.includes(r.kind));
    return `## ${title}\n` + (rows.length
      ? rows.map((r) => `- **${r.label}**: ${r.value}`).join("\n")
      : "_(nada ainda neste chat)_");
  };
  const memoria = [
    `# MEMORIA-DO-CHAT.md — cópia viva deste chat`,
    `Base do personagem continua imutável no preset; isto aqui só vale neste chat.`,
    section("Decorados (não decaem)", ["pinned"]),
    section("Estado e direção vigente", ["state", "delta"]),
    section("Fatos", ["fact"]),
    section("Relações", ["relation"]),
    section("Pendências abertas", ["pending"]),
    section("Linha do tempo", ["timeline", "episode"]),
  ].join("\n\n");
  return [
    { name: "MEMORIA-DO-CHAT.md", content: memoria },
    { name: "BASE-DO-PERSONAGEM.md (somente leitura)", content: baseContext },
  ];
}

export { recordEvent, snapshot, parseJsonArray };
