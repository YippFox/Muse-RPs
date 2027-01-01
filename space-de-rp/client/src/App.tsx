import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { keepPreviousData, useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { fileToBase64, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

setFailureNoticeText((_e, m) => `Algo falhou: ${m}`);

type State = ApiResponse<typeof api, "getState">;
type Character = State["characters"][number];
type Persona = State["personas"][number];
type ChatView = ApiResponse<typeof api, "getChat">;
type Msg = ChatView["messages"][number];
type MemoryPanelData = ApiResponse<typeof api, "getMemoryPanel">;
type MemoryItem = MemoryPanelData["items"][number];
type MsgAnim = "off" | "suave" | "normal";

const PRESETS: Record<string, { label: string; baseUrl: string; hint?: string }> = {
  bridge: { label: "Muse (ponte) — o próprio Muse responde", baseUrl: "", hint: "Sem chave de API: sua mensagem entra numa fila e o Muse responde em segundo plano, como o personagem, só com o contexto deste chat. Pode levar alguns minutos; a resposta aparece em trechos, como se estivesse digitando." },
  demo: { label: "Demonstração (sem chave)", baseUrl: "" },
  openrouter: { label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1" },
  gemini: { label: "Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai" },
  groq: { label: "Groq", baseUrl: "https://api.groq.com/openai/v1" },
  ollama: { label: "Ollama local", baseUrl: "http://localhost:11434/v1", hint: "O servidor do Space não alcança o seu computador; use um endereço público https do seu Ollama, se tiver." },
  meta: { label: "Meta", baseUrl: "", hint: "Cole o endereço base compatível com OpenAI da Meta e o modelo." },
  custom: { label: "Personalizado", baseUrl: "" },
};

// Ícones (paths do Lucide, como no HTML do usuário) — sem dependência nova.
const ICON_PATHS: Record<string, ReactNode> = {
  menu: <><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></>,
  chats: <><path d="M16 10a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 14.286V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" /><path d="M20 9a2 2 0 0 1 2 2v10.286a.71.71 0 0 1-1.212.502l-2.202-2.202A2 2 0 0 0 17.172 19H10a2 2 0 0 1-2-2v-1" /></>,
  back: <><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>,
  gear: <><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /><circle cx="12" cy="12" r="3" /></>,
  edit: <><path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" /><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" /></>,
  continue: <><path d="M10.029 4.285A2 2 0 0 0 7 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z" /><path d="M3 4v16" /></>,
  dots: <><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>,
  dotsV: <><circle cx="12" cy="12" r="1" /><circle cx="12" cy="5" r="1" /><circle cx="12" cy="19" r="1" /></>,
  megaphone: <><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  sparkles: <><path d="M10 4l1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8z" /><path d="M19 3v4" /><path d="M17 5h4" /><path d="M19 17v4" /><path d="M17 19h4" /></>,
  send: <><path d="m18 8 4 4-4 4" /><path d="M2 12h20" /></>,
  stop: <><circle cx="12" cy="12" r="10" /><rect x="9" y="9" width="6" height="6" rx="1" /></>,
  copy: <><rect x="8" y="8" width="14" height="14" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>,
  branch: <><path d="M6 3v12" /><circle cx="18" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M18 9a9 9 0 0 1-9 9" /></>,
  download: <><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /></>,
  trash: <><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  memory: <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></>,
  lock: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  // Ícones da sidebar do dono (paths do HTML dele)
  history: <><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></>,
  star: <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" />,
  pencil: <><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /><path d="m15 5 4 4" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path d="M16 3.128a4 4 0 0 1 0 7.744" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="4" /></>,
  list: <><path d="M3 5h.01" /><path d="M3 12h.01" /><path d="M3 19h.01" /><path d="M8 5h13" /><path d="M8 12h13" /><path d="M8 19h13" /></>,
  heart: <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />,
  share: <><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98" /><path d="m15.41 6.51-6.82 3.98" /></>,
  eye: <><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></>,
  upload: <><path d="M12 3v12" /><path d="m17 8-5-5-5 5" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /></>,
  archive: <><rect x="2" y="3" width="20" height="5" rx="1" /><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" /><path d="M10 12h4" /></>,
};
function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

// Renderizador seguro de RP: só nós de texto, nunca HTML bruto.
function tokenize(text: string): [string, string][] {
  return text
    .split(/(\*[^*\n]+\*|\(\([\s\S]*?\)\)|"[^"\n]*"|“[^”\n]*”|^— [^—\n]+)/m)
    .filter(Boolean)
    .map((t): [string, string] =>
      /^\*[^*]+\*$/.test(t) ? ["rp-act", t.slice(1, -1)]
      : /^\(\([\s\S]*\)\)$/.test(t) ? ["rp-ooc", t]
      : /^(["“].*["”]|— .*)$/.test(t) ? ["rp-say", t]
      : ["", t]);
}

interface ChatNames { user: string; chars: string[] }

// {char}/{char1} = participante principal, {char2}... = demais, {user} =
// nome do usuário no chat. Chaves duplas ({{char}}, {{user}}, {{char2}}...,
// formato de card externo) valem igual. Desconhecido fica visível como está.
function resolvePlaceholders(text: string, names: ChatNames): string {
  return text.replace(/\{\{?\s*(char\d*|user)\s*\}?\}/gi, (whole, token: string) => {
    const t = token.toLowerCase();
    if (t === "user") return names.user;
    const num = t.slice(4);
    const idx = num ? Number(num) - 1 : 0;
    return names.chars[idx] ?? whole;
  });
}
// / é por linha: linha começando com / é direção fora de cena (// antigo
// também aceito); o resto da mesma mensagem é fala/ação em cena
// (mensagem mista). :: é marca de narrador até o fim da linha, em
// qualquer ponto dela: no começo (com ou sem espaço depois, "::texto"
// vale) ou depois de texto/ação ("*abro a janela* :: a chuva entra").
// Um único Ctrl+Enter já volta ao texto normal, sem exigir linha em
// branco; várias linhas de narrador seguidas repetem o :: em cada uma.
// Com ou sem espaço depois do ::, em qualquer caso. Para não disparar
// sem querer, o que protege é o que vem antes: colado depois de
// letra/número é texto comum ("12::30", "palavra::outra"); depois de
// espaço, fechamento de ação ou pontuação é marca. Marca sem texto
// depois some, sem criar trecho de narrador nem quebrar nada.
const NARRATOR_MARK = /^\s*::[ \t]?(.*)$/;
type NarratorStyle = "discreto" | "cor" | "linha" | "travessao" | "bloco";
// Quebra uma linha na marca ::, se houver: o que vem antes continua
// normal, o que vem depois é narrador até o fim da linha.
function splitNarratorMark(line: string):
  { before: string; narrator: string | null } {
  const start = line.match(NARRATOR_MARK);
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
}
// Marca :: vira a tag interna de sempre (mesma dos trechos gerados
// pelo personagem): os cinco estilos de Aparência valem igual e
// reestilizam em tempo real. O texto guardado continua como digitado.
function narratorMarksToTags(text: string): string {
  return text.split("\n").map((line) => {
    const { before, narrator } = splitNarratorMark(line);
    if (narrator === null) return line;
    if (!narrator) return before;
    const tag = `[[narrador]]${narrator}[[/narrador]]`;
    return before ? `${before} ${tag}` : tag;
  }).join("\n");
}
// Caminho inverso, só para exibição: mensagem antiga do dono com a tag
// embrulhada à mão aparece como linhas de narrador, sem tag crua.
function narratorTagsToMarkLines(text: string): string {
  return text
    .replace(/\[\[?narrador\]\]?([\s\S]*?)\[\[?\/narrador\]\]?/g, (_whole, inner: string) => {
      const lines = inner.replace(/^\n+|\n+$/g, "").split("\n")
        .map((l) => (l.trim() ? `:: ${l.trim()}` : ""));
      return `\n${lines.join("\n")}\n`;
    })
    .replace(/\[\[?\/?narrador\]\]?/g, "");
}
interface UserSegment {
  kind: "agent" | "scene" | "narrator" | "blank";
  text: string;
}
function splitUserSegments(text: string): UserSegment[] {
  const out: UserSegment[] = [];
  const push = (kind: UserSegment["kind"], segText: string) => {
    const last = out[out.length - 1];
    if ((kind === "agent" || kind === "scene") && last?.kind === kind) {
      last.text += "\n" + segText;
    } else if (kind === "blank" && last?.kind === "blank") {
      return;
    } else {
      out.push({ kind, text: segText });
    }
  };
  for (const line of narratorTagsToMarkLines(text).split("\n")) {
    if (!line.trim()) { push("blank", ""); continue; }
    const agent = line.match(/^\s*\/{1,2}\s?(.*)$/);
    if (agent) {
      if ((agent[1] ?? "").trim()) push("agent", agent[1] ?? "");
      continue;
    }
    const { before, narrator } = splitNarratorMark(line);
    if (narrator === null) { push("scene", line); continue; }
    if (!narrator) {
      // Marca vazia ("*acao* ::" ou linha só com ::): some, sem trecho.
      if (before) push("scene", before);
      continue;
    }
    // :: força quebra de linha na exibição: mesmo digitado depois da
    // ação/fala na mesma linha, o narrador começa em linha nova, como
    // se tivesse Ctrl+Enter antes da marca.
    if (before) push("scene", before);
    push("narrator", narrator);
  }
  while (out[0]?.kind === "blank") out.shift();
  while (out[out.length - 1]?.kind === "blank") out.pop();
  return out;
}
// Modo diretor: o que foi escrito sem / vira linhas / (mesmo canal).
function toDirectorText(text: string): string {
  return text.split("\n").map((line) =>
    line.trim() === "" || /^\s*\//.test(line) ? line : `/ ${line}`).join("\n");
}
// ---- Rascunho por chat, guardado DOS DOIS LADOS ----
// O que ele está escrevendo sem enviar fica salvo no navegador dele
// (localStorage, síncrono a cada tecla, funciona offline) E no banco
// do Space (saveChatDraft, sincronizado com respiro curto). O lado do
// servidor existe porque a atualização de versão pode trocar a
// origem/sessão do iframe e levar o armazenamento local junto — foi
// assim que um rascunho se perdeu em uso real. Na restauração, se as
// cópias divergirem, fica a MAIOR (regra do dono) e ela é regravada
// dos dois lados. Enviar ou apagar tudo grava lápide com hora dos
// dois lados: cópia velha maior não ressuscita contra apagamento
// confirmado. Separado por chat, sempre.
interface DraftBackup {
  v: 1;
  chatId: string;
  characterId: string;
  characterName: string;
  chatTitle: string;
  text: string;
  director: boolean;
  updatedAt: string;
  cleared?: boolean;
}
const draftBackupKey = (chatId: string) => `rp-draft-${chatId}`;
function readDraftBackup(chatId: string): DraftBackup | null {
  try {
    const raw = localStorage.getItem(draftBackupKey(chatId));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<DraftBackup>;
      if (parsed && typeof parsed.text === "string") {
        return {
          v: 1,
          chatId,
          characterId: typeof parsed.characterId === "string" ? parsed.characterId : "",
          characterName: typeof parsed.characterName === "string" ? parsed.characterName : "",
          chatTitle: typeof parsed.chatTitle === "string" ? parsed.chatTitle : "",
          text: parsed.text,
          director: parsed.director === true,
          updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
          cleared: parsed.cleared === true || parsed.text === "",
        };
      }
    } catch { /* formato antigo: texto puro, lido abaixo */ }
    // Backup antigo (só o texto, sem identificação): continua valendo e
    // é regravado identificado na primeira gravação.
    return {
      v: 1, chatId, characterId: "", characterName: "", chatTitle: "",
      text: raw, director: false, updatedAt: "",
    };
  } catch { return null; }
}
function writeDraftBackup(backup: DraftBackup): boolean {
  try {
    localStorage.setItem(draftBackupKey(backup.chatId), JSON.stringify(backup));
    return true;
  } catch { return false; }
}
function removeDraftBackup(chatId: string): boolean {
  try {
    localStorage.removeItem(draftBackupKey(chatId));
    return true;
  } catch { return false; }
}
// Todos os rascunhos locais com texto (para a tela inicial mostrar
// onde há escrita esperando, mesmo se o chat aberto se perdeu).
function listLocalDrafts(): DraftBackup[] {
  const out: DraftBackup[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith("rp-draft-")) continue;
      const draft = readDraftBackup(key.slice("rp-draft-".length));
      if (draft?.text) out.push(draft);
    }
  } catch { /* armazenamento indisponível */ }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// ---- Autocomplete de / para {char} e {user} ----
// "/" começando palavra (início do texto ou depois de espaço/quebra)
// mostra as duas sugestões; conforme digita, filtra (/c, /ch → char;
// /u, /us → user). Também vale colado na marca de narrador, sem espaço:
// "::/ch" e "*acao*::/ch" abrem igual a ":: /ch", e aceitar resulta em
// "::{char}" (a barra some, o :: fica). O que não combina (ex.: /d de
// /diretor, /co de /corrigir:) não mostra nada e o Enter volta a enviar
// normalmente — os comandos do diretor não são tocados. Barra no meio
// de palavra (e/ou, 12/30) nunca dispara, e "::" colado depois de
// letra/número ("12::/ch") continua texto comum, sem disparar.
type SlashToken = "char" | "user";
interface SlashTrigger {
  start: number;
  cursor: number;
  query: string;
  options: SlashToken[];
}
function slashTriggerAt(text: string, cursor: number): SlashTrigger | null {
  const before = text.slice(0, cursor);
  let query: string | null = null;
  const m = before.match(/(?:^|\s)\/([A-Za-z]*)$/);
  if (m) {
    query = (m[1] ?? "").toLowerCase();
  } else {
    // "::/" colado: a barra vem logo depois da marca de narrador, sem
    // espaço no meio. Só vale se o :: for marca de verdade — colado
    // depois de letra/número ("12::/ch", "palavra::/ch") é texto comum.
    const n = before.match(/::\/([A-Za-z]*)$/);
    if (!n) return null;
    const markStart = cursor - (n[1] ?? "").length - 3;
    const prev = markStart > 0 ? text[markStart - 1] ?? "" : "";
    if (/[\p{L}\p{N}_]/u.test(prev)) return null;
    query = (n[1] ?? "").toLowerCase();
  }
  const options = (["char", "user"] as SlashToken[])
    .filter((t) => t.startsWith(query));
  if (options.length === 0) return null;
  return { start: cursor - query.length - 1, cursor, query, options };
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// Formatação provisória SÓ na exibição durante o streaming: o trecho pode
// cortar uma *ação* no meio, abrir (( sem fechar ou deixar pedaço do
// marcador de narrador no fim. Fecha/oculta na tela para o parcial já
// nascer formatado; nada artificial é gravado no texto.
function provisionalStreamingText(text: string): string {
  let out = text;
  // Pedaço de [[narrador]] / [[/narrador]] ainda chegando no fim: oculta.
  for (const marker of ["[[narrador]]", "[[/narrador]]", "[narrador]", "[/narrador]"]) {
    for (let n = marker.length - 1; n >= 1; n--) {
      if (out.endsWith(marker.slice(0, n))) { out = out.slice(0, -n); break; }
    }
  }
  // (( aberto sem fechar: fecha provisoriamente.
  const opens = out.split("((").length - 1;
  const closes = out.split("))").length - 1;
  if (opens > closes) out += "))";
  // * sem par na última linha: se o texto termina no próprio * solto
  // (ação ainda vazia), oculta; senão fecha a ação provisoriamente.
  const lastLine = out.slice(out.lastIndexOf("\n") + 1);
  const stars = lastLine.split("*").length - 1;
  if (stars % 2 === 1) {
    out = out.endsWith("*") ? out.slice(0, -1) : `${out}*`;
  }
  return out;
}

// Efeito de digitação (pedido do dono): o bloco chega inteiro do
// produtor, mas a TELA revela letra atrás de letra, sem espaçamento
// extra e sem animação — só o texto crescendo. Vale só para a exibição
// da resposta que surge durante o uso; texto gravado, histórico,
// edição, copiar/exportar e paginador usam sempre o texto completo.
// intervalSecs null = desligado (bloco inteiro, como antes). Ritmos
// lentos escolhidos (0,2s, 0,5s, 1s por letra) são respeitados à
// risca; só nos ritmos rápidos, se acumular texto demais de uma vez
// (rajada), a revelação acelera proporcionalmente para não ficar
// minutos atrás do produtor.
type TypeMode = "fresh" | "resume" | "off";
function useTypewriter(fullText: string, mode: TypeMode,
  intervalSecs: number | null, status: Msg["status"]): { shown: string; typing: boolean } {
  const chars = useMemo(() => Array.from(fullText), [fullText]);
  const len = chars.length;
  const enabled = mode !== "off" && intervalSecs !== null;
  const [revealed, setRevealed] = useState(() =>
    mode === "fresh" && intervalSecs !== null ? 0 : len);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const lenRef = useRef(len);
  lenRef.current = len;
  const prevTextRef = useRef(fullText);
  const lastRevealAtRef = useRef<number | null>(null);

  // Texto trocado (edição no lugar, variante) ou geração parada/falha:
  // mostra o texto real inteiro, como antes — digitação não segura
  // texto que já é definitivo nem re-digita o que mudou.
  useLayoutEffect(() => {
    const prev = prevTextRef.current;
    prevTextRef.current = fullText;
    if (!enabled || status === "interrupted" || status === "error"
      || (prev !== "" && !fullText.startsWith(prev) && status !== "streaming" && status !== "pending")) {
      lastRevealAtRef.current = null;
      if (revealedRef.current !== len) setRevealed(len);
    }
  }, [fullText, len, enabled, status]);

  const backlog = enabled ? Math.max(0, len - revealed) : 0;
  useEffect(() => {
    if (!enabled || intervalSecs === null || backlog === 0
      || status === "interrupted" || status === "error") {
      if (backlog === 0) lastRevealAtRef.current = null;
      return;
    }
    const intervalMs = intervalSecs * 1000;
    if (lastRevealAtRef.current === null) {
      // Primeira letra aparece já; as seguintes, uma a cada intervalo.
      lastRevealAtRef.current = performance.now() - intervalMs;
    }
    const tick = () => {
      const now = performance.now();
      const last = lastRevealAtRef.current ?? now - intervalMs;
      const elapsed = now - last;
      if (elapsed < intervalMs) return;
      let due = Math.floor(elapsed / intervalMs);
      lastRevealAtRef.current = last + due * intervalMs;
      // Aba oculta/engasgo longo: não tenta recuperar o relógio todo.
      if (now - lastRevealAtRef.current > 1000) lastRevealAtRef.current = now;
      const pending = lenRef.current - revealedRef.current;
      if (pending <= 0) return;
      // Ritmo rápido + rajada grande: acelera só o bastante para o
      // atraso ficar em ~500 letras; ritmo lento é escolha do dono e
      // nunca é atropelado.
      if (intervalMs <= 50 && pending > 500) due *= Math.ceil(pending / 500);
      setRevealed((r) => Math.min(lenRef.current, r + due));
    };
    tick();
    const timer = window.setInterval(tick, 16);
    return () => window.clearInterval(timer);
  }, [enabled, intervalSecs, backlog, status]);

  const shownCount = enabled ? Math.min(revealed, len) : len;
  return {
    shown: shownCount >= len ? fullText : chars.slice(0, shownCount).join(""),
    typing: enabled && shownCount < len
      && status !== "interrupted" && status !== "error",
  };
}

// Espaçamento só de exibição (texto guardado nunca muda): parágrafo que
// contém apenas um separador decorativo ("*.*", ".", "***", "---"...)
// entre blocos vira uma quebra de parágrafo comum, em vez de somar duas
// linhas em branco + a linha do separador; 3+ quebras seguidas colapsam
// para uma linha em branco. Resultado: espaçamento uniforme entre
// parágrafos, com ou sem separador no texto original.
const SEPARATOR_ONLY = String.raw`(?:\*\.\*|\*\*\*|\* \* \*|---|\.\.\.|…|\.)`;
function normalizeDisplaySpacing(text: string): string {
  return text
    .replace(new RegExp(
      String.raw`\n[ \t]*\n(?:[ \t]*${SEPARATOR_ONLY}[ \t]*\n[ \t]*\n)+`, "g"), "\n\n")
    .replace(new RegExp(String.raw`^[ \t]*${SEPARATOR_ONLY}[ \t]*\n[ \t]*\n`), "")
    .replace(new RegExp(String.raw`\n[ \t]*\n[ \t]*${SEPARATOR_ONLY}[ \t]*$`), "")
    .replace(/\n{3,}/g, "\n\n");
}

function RpText({ text, color, names }: { text: string; color: string; names?: ChatNames }) {
  const shown = normalizeDisplaySpacing(names ? resolvePlaceholders(text, names) : text);
  return (
    <span className="rp-text" style={{ ["--c" as string]: color }}>
      {tokenize(shown).map(([cls, t], i) => (
        <span key={i} className={cls || undefined}>{t}</span>
      ))}
    </span>
  );
}

// Mensagem do dono: linhas / como direção laranja tracejada, linhas ::
// como narrador no estilo escolhido (a marca some), restante em cena.
// A estrutura de linhas digitada é preservada: Ctrl+Enter depois do ::
// volta ao normal na linha seguinte, sem linha em branco forçada;
// linha em branco digitada continua sendo respiro entre blocos.
function SegmentedText({ text, color, names, narratorStyle = "travessao" }: {
  text: string; color: string; names?: ChatNames; narratorStyle?: NarratorStyle;
}) {
  const segments = splitUserSegments(text);
  // Marca vazia ("*acao* ::") também precisa sumir da tela, mesmo sem
  // nenhum trecho de narrador na mensagem.
  const hasMark = narratorTagsToMarkLines(text).split("\n")
    .some((line) => splitNarratorMark(line).narrator !== null);
  if (!hasMark && !segments.some((s) => s.kind === "agent")) {
    return <RpText text={text} color={color} names={names} />;
  }
  // Fluxo normal, sem flex: contêiner flex não contorna o retrato
  // flutuante e o texto parava de entrar por baixo da imagem (jornal).
  return (
    <>
      {segments.map((s, i) => s.kind === "agent" ? (
        <span key={i} className="direcao-inline" aria-label="Direção ao diretor, fora de cena">
          <span className="rotulo block">{"/ Direção · fora de cena"}</span>
          <RpText text={s.text} color={color} names={names} />
        </span>
      ) : s.kind === "narrator" ? (
        <span key={i} className="segmento-usuario">
          <span className={`narrador-${narratorStyle === "discreto" ? "inline" : narratorStyle}`}>
            <RpText text={s.text} color={color} names={names} />
          </span>
        </span>
      ) : s.kind === "blank"
        || new RegExp(`^\\s*${SEPARATOR_ONLY}\\s*$`).test(s.text) ? (
        <span key={i} className="linha-em-branco" aria-hidden="true" />
      ) : (
        <span key={i} className="segmento-cena segmento-usuario">
          <RpText text={s.text} color={color} names={names} />
        </span>
      ))}
    </>
  );
}

// Narrador: bloco [[narrador]]...[[/narrador]] na resposta. Sozinho, vira
// balão discreto sem nome e sem foto, só a ação. Junto da fala numa
// resposta normal, vira parte da mensagem do personagem (foto e nome
// dele). Resposta classificada kind=narrator (dono pediu ao diretor
// para narrar pelos dois) é balão sem dono desde a fila, mesmo com
// fala/ação dos dois dentro — ou fora da marca, se o produtor errar.
// O marcador nunca aparece na tela nem na cópia/exportação.
interface NarratorSegment { narrator: boolean; text: string }
function splitNarrator(text: string): NarratorSegment[] {
  // Máquina de estados sobre os marcadores: bloco sem fechar (streaming/
  // digitação), vários blocos alternando com a fala e marcador solto —
  // em nenhum caso o marcador cru chega à tela.
  // Tag interna única: [[narrador]]...[[/narrador]] (leitura também
  // aceita [narrador]...[/narrador] se aparecer). É só marcação de
  // apresentação: trocar o estilo nas configurações reaplica na hora
  // em todas as mensagens, sem regenerar nem reescrever texto gravado.
  const segs: NarratorSegment[] = [];
  // Linha :: também vale aqui (fala inicial ou resposta que use a
  // marca do dono): vira a mesma tag interna antes de segmentar.
  let rest = narratorMarksToTags(text);
  let narrator = false;
  while (rest) {
    const markers = narrator
      ? ["[[/narrador]]", "[/narrador]"]
      : ["[[narrador]]", "[narrador]"];
    let idx = -1;
    let marker = "";
    for (const cand of markers) {
      const i = rest.indexOf(cand);
      if (i !== -1 && (idx === -1 || i < idx)) { idx = i; marker = cand; }
    }
    if (idx === -1) {
      segs.push({ narrator, text: rest });
      break;
    }
    if (idx > 0) segs.push({ narrator, text: rest.slice(0, idx) });
    rest = rest.slice(idx + marker.length);
    narrator = !narrator;
  }
  return segs
    .map((s) => ({
      narrator: s.narrator,
      text: s.text.replace(/\[\[?\/?narrador\]\]?/g, "").trim(),
    }))
    .filter((s) => s.text !== "");
}
const isNarratorOnly = (text: string) => {
  const segs = splitNarrator(text);
  return segs.length > 0 && segs.every((s) => s.narrator);
};
const stripNarratorMarkers = (text: string) =>
  narratorMarksToTags(text)
    .replace(/\[\[?\/?narrador\]\]?/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

// Texto da resposta com narrador embutido (parte da mensagem do
// personagem) ou sem narrador nenhum.
function SceneText({ text, color, names, narratorStyle = "travessao" }: {
  text: string; color: string; names?: ChatNames; narratorStyle?: NarratorStyle;
}) {
  const segs = splitNarrator(text);
  if (!segs.some((s) => s.narrator)) {
    // Sem segmento de narrador: texto limpo de qualquer marcador solto.
    return <RpText text={stripNarratorMarkers(text)} color={color} names={names} />;
  }
  // Fluxo normal, sem flex: contêiner flex não contorna o retrato
  // flutuante e o texto parava de entrar por baixo da imagem (jornal).
  return (
    <>
      {segs.map((s, i) => s.narrator ? (
        <span key={i} className={`narrador-${narratorStyle === "discreto" ? "inline" : narratorStyle}`}>
          <RpText text={s.text} color={color} names={names} />
        </span>
      ) : (
        <span key={i} className="segmento-cena">
          <RpText text={s.text} color={color} names={names} />
        </span>
      ))}
    </>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const fn = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return reduced;
}

// Primeiro frame parado de vídeo/GIF: dentro do chat o retrato NUNCA
// anima (preferência do usuário); animação só fora do chat (chip,
// barra lateral, seleção de personagem). Só entra quando o personagem
// não tem foto parada própria (posterUrl): havendo foto atual, é ela
// que aparece no card — o frame da animação pode ser avatar antigo.
function StillFrame({ src, kind, className, alt }: {
  src: string; kind: "video" | "gif"; className: string; alt: string;
}) {
  const [still, setStill] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    const capture = (draw: (c: HTMLCanvasElement) => void, w: number, h: number) => {
      if (cancelled || w === 0 || h === 0) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        draw(canvas);
        if (!cancelled) setStill(canvas.toDataURL("image/jpeg", 0.85));
      } catch { /* canvas bloqueado: fica o elemento parado abaixo */ }
    };
    if (kind === "gif") {
      const img = new Image();
      img.onload = () => capture((c) => c.getContext("2d")?.drawImage(img, 0, 0), img.naturalWidth, img.naturalHeight);
      img.src = src;
      return () => { cancelled = true; };
    }
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => { video.currentTime = 0.01; };
    video.onseeked = () => capture(
      (c) => c.getContext("2d")?.drawImage(video, 0, 0), video.videoWidth, video.videoHeight);
    video.src = src;
    return () => { cancelled = true; video.removeAttribute("src"); video.load(); };
  }, [src, kind]);
  if (still) return <img className={className} src={still} alt={alt} loading="eager" decoding="sync" />;
  if (kind === "video") {
    // Enquanto captura (ou se o canvas for bloqueado): vídeo pausado no
    // primeiro frame, sem autoplay.
    return <video className={className} src={src} muted playsInline preload="metadata"
      aria-label={alt} onLoadedMetadata={(e) => { e.currentTarget.currentTime = 0.01; }} />;
  }
  // GIF: nunca renderiza o original animado dentro do chat — enquanto
  // captura o primeiro frame (ou se o canvas for bloqueado), placeholder
  // parado.
  return (
    <div className={`${className} flex items-center justify-center text-2xl font-bold text-white`}
      style={{ background: "linear-gradient(160deg, #3b3b3b, #1b1b1b)" }}
      aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
      {alt.slice(0, 1)}
    </div>
  );
}

// Mídia do personagem: retrato grande da mensagem (foto-bot, com degradê,
// sempre parado), chip do topo ou miniatura da barra lateral (animam).
const CharacterMedia = memo(function CharacterMedia({ character, variant }: {
  character: Character; variant: "portrait" | "chip" | "sidebar";
}) {
  const reduced = useReducedMotion();
  const cls = variant === "portrait" ? "foto-bot"
    : variant === "chip" ? "" : "h-10 w-10 shrink-0 rounded-md object-cover";
  if (variant === "portrait" && character.posterUrl) {
    // Card da mensagem: foto parada atual do personagem, mesmo com
    // animação colocada por cima dela (a animação roda fora do chat).
    return <img className={cls} src={character.posterUrl} alt={character.name} loading="eager" decoding="sync" />;
  }
  if (character.mediaUrl && variant === "portrait") {
    if (character.mediaKind === "video") {
      return <StillFrame src={character.mediaUrl} kind="video" className={cls} alt={character.name} />;
    }
    if (/\.gif(\?|$)/i.test(character.mediaUrl)) {
      return <StillFrame src={character.mediaUrl} kind="gif" className={cls} alt={character.name} />;
    }
    // Retrato da mensagem: carrega já (lazy fazia a foto piscar ao
    // surgir a resposta nova, mesmo com a imagem em cache).
    return <img className={cls} src={character.mediaUrl} alt={character.name} loading="eager" decoding="sync" />;
  }
  if (character.mediaUrl && character.mediaKind === "video" && !reduced) {
    return <video className={cls} src={character.mediaUrl} poster={character.posterUrl ?? undefined}
      autoPlay loop muted playsInline aria-label={`Mídia de ${character.name}`} />;
  }
  if (character.mediaUrl && reduced
    && (character.mediaKind === "video" || /\.gif(\?|$)/i.test(character.mediaUrl))) {
    // Movimento reduzido fora do chat: foto atual se houver, senão o
    // primeiro frame parado — nunca um <img> apontando para vídeo.
    if (character.posterUrl) {
      return <img className={cls} src={character.posterUrl} alt={character.name} loading="lazy" />;
    }
    return <StillFrame src={character.mediaUrl}
      kind={character.mediaKind === "video" ? "video" : "gif"}
      className={cls} alt={character.name} />;
  }
  if (character.mediaUrl) {
    return <img className={cls} src={character.mediaUrl} alt={character.name} loading="lazy" />;
  }
  return (
    <div className={`${cls} flex items-center justify-center text-2xl font-bold text-white`}
      style={{ background: character.color }} aria-label={character.name}>
      {character.name.slice(0, 1)}
    </div>
  );
}, (prev, next) =>
  // O objeto do personagem muda a cada polling; a mídia não. Comparar só
  // o que aparece evita remontar/repintar o retrato no meio da conversa.
  prev.variant === next.variant
  && prev.character.id === next.character.id
  && prev.character.name === next.character.name
  && prev.character.color === next.character.color
  && prev.character.mediaUrl === next.character.mediaUrl
  && prev.character.mediaKind === next.character.mediaKind
  && prev.character.posterUrl === next.character.posterUrl
  && prev.character.bundledMedia === next.character.bundledMedia);

// Retrato da persona (jogador): inicial sobre degradê, como na referência.
function PlayerPortrait({ name }: { name: string }) {
  return (
    <div className="foto-player flex items-center justify-center text-7xl font-semibold text-white"
      style={{ background: "linear-gradient(160deg, #7c3aed 0%, #4c1d95 55%, #2e1065 100%)" }}
      aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}
function AgentPortrait() {
  return (
    <div className="foto-bot flex items-center justify-center text-[#ffb27a]"
      style={{ background: "linear-gradient(160deg, #7a3a05 0%, #4a2403 60%, #2a1502 100%)" }}
      aria-hidden="true">
      <span className="[&_svg]:h-16 [&_svg]:w-16"><Icon name="megaphone" /></span>
    </div>
  );
}

const btn = "rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] disabled:opacity-50";
const btnPrimary = "rounded-lg bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50";
const inputCls = "w-full rounded-lg border border-[var(--border)] bg-[#1b1b1b] px-3 py-2 text-[var(--text)]";

export function App() {
  const qc = useQueryClient();
  // Busca continua no sistema (getState aceita q), mas sem campo/botão
  // de acesso por enquanto: o dono vai colocar em outro local depois.
  const q = "";
  // Chat aberto sobrevive a recarregamento do iframe: nunca mais ser
  // "kickado" para a lista no meio do streaming.
  const [chatId, setChatIdState] = useState<string | null>(() => {
    try { return localStorage.getItem("rp-open-chat"); } catch { return null; }
  });
  const setChatId = useCallback((id: string | null) => {
    setChatIdState(id);
    try {
      if (id) localStorage.setItem("rp-open-chat", id);
      else localStorage.removeItem("rp-open-chat");
    } catch { /* armazenamento indisponível: segue em memória */ }
    // Cópia no servidor: se a atualização de versão levar o
    // armazenamento local, o Space ainda reabre no mesmo chat (e o
    // rascunho dele volta junto).
    void api.setOpenChat({ chatId: id }).catch(() => {});
  }, []);
  // Barra lateral: botão ☰ esconde/mostra de verdade (desktop e celular),
  // lembrando a preferência. No celular ela abre como sobreposição.
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      if (window.innerWidth < 768) return false;
      const saved = localStorage.getItem("rp-sidebar-open");
      return saved === null ? true : saved === "1";
    } catch { return true; }
  });
  const toggleSidebar = useCallback(() => {
    setSidebarOpen((v) => {
      try { localStorage.setItem("rp-sidebar-open", v ? "0" : "1"); } catch { /* segue */ }
      return !v;
    });
  }, []);
  const closeSidebarOnMobile = useCallback(() => {
    if (window.innerWidth < 768) setSidebarOpen(false);
  }, []);
  const [dialog, setDialog] = useState<null | "settings" | "backup" | "import" | "master" | "archived" | "personas">(null);
  // Logs do Chat: lista de chats do personagem aberto, no lugar do chat.
  const [logsOpen, setLogsOpen] = useState(false);
  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  // Escolha de persona do chat novo (só aparece com mais de uma ficha
  // na biblioteca): guarda o pedido até o dono escolher.
  const [personaPick, setPersonaPick] = useState<{
    characterId: string; characterName: string;
    mode: "solo" | "clone" | "transplant" | "visitor";
    resolve: (id: string | null) => void;
  } | null>(null);
  const [importReviewId, setImportReviewId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 6000);
    return () => window.clearTimeout(t);
  }, [notice]);

  // Polling adaptativo: rápido só com job ativo no chat aberto, lento
  // ocioso, pausado com a aba oculta. Erro de polling nunca fecha o chat.
  const state = useQuery({
    queryKey: ["state", q], queryFn: () => api.getState({ q }),
    placeholderData: keepPreviousData,
    refetchIntervalInBackground: false,
    refetchInterval: (query) =>
      query.state.data?.chats.some((c) => c.pendingJobs > 0) ? 3000 : 20000,
  });
  // O generate da ponte espera o spawn da tarefa antes de retornar; até
  // lá o dado em cache ainda diz generating=false e o polling ficaria no
  // ritmo ocioso de 8s, atrasando o primeiro trecho na tela. Mutação de
  // envio pendente (só nasce no chat aberto) acelera o polling já.
  const sendingPending = useMutationState({
    filters: { status: "pending" },
    select: (mutation) => mutation.state.variables as { action?: string } | undefined,
  }).some((v) => v?.action === "send" || v?.action === "edit"
    || v?.action === "regenerate" || v?.action === "continue"
    || v?.action === "branch" || v?.action === "auto");
  const chat = useQuery({
    queryKey: ["chat", chatId],
    queryFn: () => api.getChat({ chatId: chatId ?? "" }),
    enabled: Boolean(chatId),
    placeholderData: keepPreviousData,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      if (sendingPending) return 450;
      const d = query.state.data;
      if (!d?.generating) return 8000;
      return d.bridgeStatus === "claimed" ? 450 : 900;
    },
  });
  // Janela quente por presença: abrir o chat / voltar à aba despacha na
  // hora qualquer job pendente, sem esperar a varredura periódica.
  const presenceAt = useRef(0);
  useEffect(() => {
    if (!chatId) return;
    const ping = () => {
      const now = Date.now();
      if (now - presenceAt.current < 15_000) return;
      presenceAt.current = now;
      void api.bridgePresence({ chatId }).catch(() => {});
    };
    ping();
    const onVis = () => { if (document.visibilityState === "visible") ping(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", ping);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", ping);
    };
  }, [chatId]);
  // Roteador quente: durante a janela de 5 min, checa a fila a cada 20s
  // (só metadados). Não renova a janela — sem atividade ela expira.
  const chatHot = chat.data?.hot ?? false;
  useEffect(() => {
    if (!chatId || !chatHot) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void api.bridgePresence({ chatId, renew: false }).catch(() => {});
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [chatId, chatHot]);
  const invalidate = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["state"] });
    void qc.invalidateQueries({ queryKey: ["chat"] });
  }, [qc]);
  // Reabertura pós-atualização: sem chat local, mas com chat aberto
  // guardado no servidor, volta para ele uma vez por carregamento.
  const restoredOpenChatRef = useRef(false);
  useEffect(() => {
    if (restoredOpenChatRef.current || chatId || !state.data) return;
    restoredOpenChatRef.current = true;
    const saved = state.data.openChatId;
    if (saved && state.data.chats.some((c) => c.id === saved)) {
      setChatIdState(saved);
      try { localStorage.setItem("rp-open-chat", saved); } catch { /* segue */ }
    }
  }, [chatId, state.data]);

  const characters = state.data?.characters.filter((c) => !c.archived) ?? [];
  // Arquivados somem do Histórico; voltam pela engrenagem do topo.
  const archivedCharacters = state.data?.characters.filter((c) => c.archived) ?? [];
  const chats = state.data?.chats ?? [];
  // Biblioteca de personas do jogador (fora dos chats).
  const personas = state.data?.personas ?? [];
  const settings = state.data?.settings;
  // Rascunhos esperando (servidor + local, sem duplicar chat): a tela
  // inicial mostra onde há escrita não enviada, para nada ficar
  // escondido depois de um reload/atualização.
  const savedDrafts = (() => {
    const byChat = new Map<string, {
      chatId: string; characterName: string; chatTitle: string; updatedAt: string;
    }>();
    for (const d of state.data?.drafts ?? []) byChat.set(d.chatId, d);
    for (const d of listLocalDrafts()) {
      if (!byChat.has(d.chatId) && chats.some((c) => c.id === d.chatId)) {
        byChat.set(d.chatId, {
          chatId: d.chatId, characterName: d.characterName,
          chatTitle: d.chatTitle, updatedAt: d.updatedAt,
        });
      }
    }
    return [...byChat.values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  })();
  // Histórico = personagens recentes: última atividade no topo (importado
  // novo aparece primeiro). Sem atividade conhecida, ordem alfabética.
  const recentCharacters = [...characters].sort((a, b) => {
    const ta = a.lastActivityAt ? Date.parse(a.lastActivityAt) : 0;
    const tb = b.lastActivityAt ? Date.parse(b.lastActivityAt) : 0;
    return tb - ta || a.name.localeCompare(b.name, "pt-BR");
  });
  const currentCharacterId = chat.data?.character.id ?? null;
  // Clique no personagem (regra do dono): abre o último chat em que ele
  // escreveu. Exceção: fork feito depois disso e ainda sem escrita dele
  // abre no lugar (o fork mais novo nessas condições). Escrever em outro
  // chat depois devolve o alvo para esse outro, salvo fork mais novo
  // ainda sem escrita. Sem escrita nenhuma e sem fork: o chat mais novo.
  const targetChatOf = useCallback((characterId: string, excludeId?: string) => {
    // Chat arquivado não é alvo do clique: ele mora na seção de
    // arquivados dos Logs até ser desarquivado.
    const mine = chats.filter((c) => c.characterId === characterId && !c.archived && c.id !== excludeId);
    if (mine.length === 0) return undefined;
    const writtenAt = (c: (typeof mine)[number]) =>
      c.lastUserMessageAt ? Date.parse(c.lastUserMessageAt) : null;
    const lastWritten = mine.reduce<number | null>((acc, c) => {
      const t = writtenAt(c);
      return t !== null && (acc === null || t > acc) ? t : acc;
    }, null);
    const unwrittenFork = mine
      .filter((c) => c.forkedFromChatId
        && (lastWritten === null || Date.parse(c.createdAt) > lastWritten)
        && (writtenAt(c) === null || (writtenAt(c) ?? 0) <= Date.parse(c.createdAt)))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    if (unwrittenFork) return unwrittenFork;
    if (lastWritten !== null) {
      return mine
        .filter((c) => writtenAt(c) === lastWritten)
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
    }
    return [...mine]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  }, [chats]);
  // Criar chat novo: com mais de uma persona na biblioteca, aparece a
  // escolha de qual persona usar neste chat; com uma só (ou nenhuma),
  // cria direto sem fricção. Devolve o id do chat, ou null se o dono
  // fechar a escolha sem criar.
  const requestCreateChat = useCallback(async (
    characterId: string,
    mode: "solo" | "clone" | "transplant" | "visitor" = "solo",
  ): Promise<string | null> => {
    if (personas.length > 1) {
      const characterName = characters.find((c) => c.id === characterId)?.name
        ?? "personagem";
      return new Promise<string | null>((resolve) => {
        setPersonaPick({ characterId, characterName, mode, resolve });
      });
    }
    const r = await api.createChat({
      characterId, mode, personaId: personas[0]?.id ?? null,
    });
    return r.id;
  }, [personas, characters]);
  const finishPersonaPick = useCallback(async (personaId: string | null) => {
    const pick = personaPick;
    if (!pick) return;
    setPersonaPick(null);
    try {
      const r = await api.createChat({
        characterId: pick.characterId, mode: pick.mode, personaId,
      });
      pick.resolve(r.id);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao criar o chat.");
      pick.resolve(null);
    }
  }, [personaPick]);
  // Chat exclusivo do personagem (solo), direto, sem seletor de tipo —
  // os outros tipos ficam para depois.
  const createSoloChat = useCallback(async (characterId: string) => {
    if (creatingFor) return;
    setCreatingFor(characterId);
    try {
      const id = await requestCreateChat(characterId, "solo");
      if (!id) return;
      setLogsOpen(false);
      setChatId(id);
      closeSidebarOnMobile();
      invalidate();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao criar o chat.");
    } finally {
      setCreatingFor(null);
    }
  }, [creatingFor, requestCreateChat, setChatId, closeSidebarOnMobile, invalidate]);
  // Clicar no personagem: com chat, abre o alvo da regra acima; sem
  // chat, cria um direto.
  const openCharacter = useCallback((character: Character) => {
    const target = targetChatOf(character.id);
    if (target) {
      setLogsOpen(false);
      setChatId(target.id);
      closeSidebarOnMobile();
    } else {
      void createSoloChat(character.id);
    }
  }, [targetChatOf, setChatId, closeSidebarOnMobile, createSoloChat]);
  // Arquivar pelo ... do Histórico: some dos recentes, sem apagar
  // nada. Chat aberto dele continua utilizável.
  const archiveCharacter = useCallback(async (character: Character) => {
    try {
      await api.setCharacterArchived({ characterId: character.id, archived: true });
      setNotice(`${character.name} arquivado — saiu do Histórico, chats e memória intactos. `
        + "Para trazer de volta: engrenagem no topo → Personagens arquivados.");
      invalidate();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao arquivar o personagem.");
    }
  }, [invalidate]);
  // Exportar pelo ... do Histórico: CharX/JSON/PNG no padrão dos
  // sites + Muse Model (.muse) próprio. Baixa o arquivo de verdade.
  const exportCharacter = useCallback(async (
    character: Character,
    format: "charx" | "json" | "png" | "muse",
  ) => {
    try {
      // Foto parada convertida para PNG aqui no navegador quando ela
      // não é PNG ou mora só no cliente (poster embutido): é a base
      // do PNG com card e do asset do CharX/pacote Muse.
      let stillPngBase64: string | undefined;
      const toB64 = (buf: Uint8Array) => {
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) {
          bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        }
        return btoa(bin);
      };
      const canvasPng = async (draw: (cx: CanvasRenderingContext2D,
        w: number, h: number) => void, width: number, height: number) => {
        const scale = Math.min(1, 1024 / Math.max(width, height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const cx = canvas.getContext("2d");
        if (!cx) return undefined;
        draw(cx, canvas.width, canvas.height);
        const png = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png"));
        return png ? toB64(new Uint8Array(await png.arrayBuffer())) : undefined;
      };
      // Poster guardado ou foto atual; vídeo sem poster vira o
      // primeiro frame, como no retrato do card.
      const stillUrl = character.posterUrl
        ?? (character.mediaKind === "image" ? character.mediaUrl : null)
        ?? null;
      if (format !== "json" && stillUrl) {
        try {
          const res = await fetch(stillUrl);
          if (res.ok) {
            const bitmap = await createImageBitmap(await res.blob());
            stillPngBase64 = await canvasPng(
              (cx, w, h) => cx.drawImage(bitmap, 0, 0, w, h),
              bitmap.width, bitmap.height);
            bitmap.close();
          }
        } catch { /* servidor usa a foto guardada, se houver */ }
      } else if (format !== "json" && character.mediaKind === "video"
        && character.mediaUrl) {
        try {
          stillPngBase64 = await new Promise<string | undefined>((resolve) => {
            const video = document.createElement("video");
            const timer = window.setTimeout(() => resolve(undefined), 8000);
            const done = (value: string | undefined) => {
              window.clearTimeout(timer);
              video.removeAttribute("src");
              video.load();
              resolve(value);
            };
            video.muted = true;
            video.playsInline = true;
            video.preload = "auto";
            video.onerror = () => done(undefined);
            video.onloadeddata = () => { video.currentTime = 0.01; };
            video.onseeked = () => {
              void canvasPng(
                (cx, w, h) => cx.drawImage(video, 0, 0, w, h),
                video.videoWidth, video.videoHeight)
                .then(done, () => done(undefined));
            };
            video.src = character.mediaUrl ?? "";
          });
        } catch { /* sem frame: servidor avisa se não houver foto */ }
      }
      // Animação só vai no pacote Muse; o navegador lê os bytes
      // porque a URL do blob é relativa e o servidor não a alcança.
      let animatedBase64: string | undefined;
      const animatedUrl = character.mediaUrl
        && (character.mediaKind === "video" || /\.gif(\?|$)/i.test(character.mediaUrl))
        ? character.mediaUrl
        : null;
      if (format === "muse" && animatedUrl) {
        try {
          const res = await fetch(animatedUrl);
          if (res.ok) {
            const buf = new Uint8Array(await res.arrayBuffer());
            if (buf.length <= 12_000_000) {
              let bin = "";
              for (let i = 0; i < buf.length; i += 0x8000) {
                bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
              }
              animatedBase64 = btoa(bin);
            }
          }
        } catch { /* pacote sai sem animação, com aviso do servidor */ }
      }
      const r = await api.exportCharacter({
        characterId: character.id, format,
        ...(stillPngBase64 ? { stillPngBase64 } : {}),
        ...(animatedBase64 ? { animatedBase64 } : {}),
      });
      const bin = atob(r.dataBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: r.mimeType }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.fileName;
      a.click();
      URL.revokeObjectURL(url);
      const label = format === "muse" ? "Muse Model (.muse)"
        : format === "charx" ? "CharX" : format.toUpperCase();
      setNotice(`${character.name} exportado em ${label}: ${r.fileName} `
        + `(${Math.max(1, Math.round(r.sizeBytes / 1024))} KB).`
        + (r.notes.length > 0 ? ` ${r.notes.join(" ")}` : ""));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao exportar o personagem.");
    }
  }, []);
  // Menu … de cada chat nos Logs: renomear, arquivar/desarquivar e
  // deletar, como o ... do personagem no Histórico.
  const renameChat = useCallback(async (chatId: string, title: string) => {
    try {
      await api.patchChat({ chatId, title });
      setNotice("Chat renomeado.");
      invalidate();
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao renomear o chat.");
      return false;
    }
  }, [invalidate]);
  const setChatArchived = useCallback(async (chat: State["chats"][number], archived: boolean) => {
    try {
      await api.setChatArchived({ chatId: chat.id, archived });
      setNotice(archived
        ? `“${chat.title}” arquivado — saiu da lista principal dos Logs, sem apagar nada. `
          + "Para trazer de volta: seção Chats arquivados nos Logs → … → Desarquivar."
        : `“${chat.title}” desarquivado — voltou à lista principal dos Logs.`);
      invalidate();
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao arquivar o chat.");
      return false;
    }
  }, [invalidate]);
  const deleteChatFromLogs = useCallback(async (chat: State["chats"][number]) => {
    try {
      await api.deleteChat({ chatId: chat.id });
      // Chat apagado não deixa rascunho órfão neste aparelho.
      removeDraftBackup(chat.id);
      try { localStorage.removeItem(`rp-director-${chat.id}`); } catch { /* segue */ }
      if (chat.id === chatId) {
        // Deletou o chat aberto: os Logs continuam no próximo chat do
        // personagem; sem nenhum, volta para a tela de escolher.
        const next = targetChatOf(chat.characterId, chat.id);
        if (next) setChatId(next.id);
        else { setLogsOpen(false); setChatId(null); }
      }
      setNotice(`Chat “${chat.title}” deletado.`);
      invalidate();
      return true;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao deletar o chat.");
      return false;
    }
  }, [chatId, targetChatOf, setChatId, invalidate]);

  return (
    <div className="flex h-dvh bg-[var(--bg)] text-[var(--text)]">
      {/* Sidebar esquerda do dono: fechar, Criar, Logs do Chat, coleções,
          Personagens/Mundos, resultados (7/página), paginador, Navegar/Chat */}
      {sidebarOpen && (
        <Sidebar characters={recentCharacters} chats={chats}
          currentCharacterId={currentCharacterId}
          logsOpen={logsOpen} creatingFor={creatingFor}
          onClose={toggleSidebar}
          onToggleLogs={() => setLogsOpen((v) => !v)}
          onOpenCharacter={openCharacter}
          onOpenPersonas={() => setDialog("personas")}
          onArchiveCharacter={(c) => void archiveCharacter(c)}
          onExportCharacter={exportCharacter}
          onOpenDetails={(id) => { setImportReviewId(id); setDialog("import"); }} />
      )}
      {sidebarOpen && (
        <button type="button" aria-label="Fechar barra lateral"
          className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Conversa */}
      <main className="relative flex min-w-0 flex-1 flex-col pt-safe pb-safe">
        {notice && (
          <div role="status" className="absolute left-1/2 top-16 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[var(--border)] bg-[#1b1b1b] px-3 py-2 text-sm shadow-xl">
            <span>{notice}</span>
            <button type="button" aria-label="Fechar aviso" className="min-h-6 px-1 text-[var(--dim)]" onClick={() => setNotice("")}>
              <span className="[&_svg]:h-4 [&_svg]:w-4"><Icon name="x" /></span>
            </button>
          </div>
        )}
        {logsOpen && chatId && chat.data ? (
          <ChatLogs character={chat.data.character}
            chats={chats.filter((c) => c.characterId === chat.data.character.id)}
            currentChatId={chatId}
            draftChatIds={new Set(savedDrafts.map((d) => d.chatId))}
            sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar}
            onBack={() => setLogsOpen(false)}
            onRenameChat={renameChat}
            onSetChatArchived={setChatArchived}
            onDeleteChat={deleteChatFromLogs}
            onOpenChat={(id) => { setLogsOpen(false); setChatId(id); closeSidebarOnMobile(); }}
            onCreateChat={() => void createSoloChat(chat.data.character.id)}
            creating={creatingFor === chat.data.character.id}
            onOpenImport={() => { setImportReviewId(null); setDialog("import"); }}
            onOpenMaster={() => setDialog("master")}
            onOpenSettings={() => setDialog("settings")}
            onOpenArchived={() => setDialog("archived")}
            onOpenBackup={() => setDialog("backup")} />
        ) : chatId && chat.data ? (
          <ChatPane key={chat.data.id} chat={chat.data} chats={chats} personas={personas}
            mode={chat.data.effectiveMode}
            settings={settings ?? null}
            onOpenChat={(id) => { setChatId(id); invalidate(); }}
            sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar}
            onCreateChat={() => void createSoloChat(chat.data.character.id)}
            creatingChat={creatingFor === chat.data.character.id}
            onOpenImport={() => { setImportReviewId(null); setDialog("import"); }}
            onOpenMaster={() => setDialog("master")}
            onOpenSettings={() => setDialog("settings")} onOpenBackup={() => setDialog("backup")}
            onOpenArchived={() => setDialog("archived")}
            onChanged={invalidate} onDeleted={() => { setLogsOpen(false); setChatId(null); invalidate(); }}
            setNotice={setNotice} />
        ) : (
          <>
            <div className="topo">
              <div className="container-topo">
                <button type="button" className="capsular" aria-label={sidebarOpen ? "Esconder barra lateral" : "Mostrar barra lateral"}
                  aria-pressed={sidebarOpen} onClick={toggleSidebar}><Icon name="menu" /></button>
              </div>
              <div className="container-topo">
                <SystemMenu
                  onOpenImport={() => { setImportReviewId(null); setDialog("import"); }}
                  onOpenMaster={() => setDialog("master")}
                  onOpenSettings={() => setDialog("settings")}
                  onOpenArchived={() => setDialog("archived")}
                  onOpenBackup={() => setDialog("backup")} />
              </div>
            </div>
            <section className="flex flex-1 flex-col items-center justify-center px-4 text-center">
              {state.isPending && !state.data && <p>Carregando…</p>}
              {state.error && !state.data && <p role="alert">Falha ao carregar: {String(state.error)}</p>}
              {chatId && chat.error && !chat.data && (
                <div>
                  <p role="alert" className="mb-3">Não consegui abrir este chat agora: {chat.error instanceof Error ? chat.error.message : "erro de conexão"}</p>
                  <div className="flex justify-center gap-2">
                    <button type="button" className={btnPrimary} onClick={() => void chat.refetch()}>Tentar de novo</button>
                    <button type="button" className={btn} onClick={() => setChatId(null)}>Voltar</button>
                  </div>
                </div>
              )}
              {chatId && chat.isPending && !chat.data && <p>Carregando conversa…</p>}
              {!chatId && !state.isPending && (
                <>
                  <h2 className="mb-2 text-2xl font-bold">Escolha um personagem</h2>
                  <p className="mb-6 max-w-md text-[var(--dim)]">
                    No Histórico da barra lateral, clicar num personagem abre o último
                    chat em que você escreveu com ele — ou cria um chat direto, se ele
                    ainda não tiver nenhum.
                  </p>
                  {savedDrafts.length > 0 && (
                    <div className="mb-6 flex w-full max-w-md flex-col gap-2 text-left">
                      {savedDrafts.map((d) => (
                        <button key={d.chatId} type="button"
                          className="rounded-[10px] border border-[var(--border)] bg-[var(--painel)] px-4 py-3 backdrop-blur"
                          aria-label={`Abrir rascunho salvo de ${d.characterName || "personagem"} — ${d.chatTitle}`}
                          onClick={() => { setChatId(d.chatId); closeSidebarOnMobile(); }}>
                          <span className="block truncate font-semibold">
                            Rascunho salvo{d.characterName ? ` — ${d.characterName}` : ""}
                          </span>
                          <span className="block truncate text-xs text-[var(--dim)]">
                            {d.chatTitle}{d.updatedAt ? ` · ${formatDateTime(d.updatedAt)}` : ""} · toque para continuar escrevendo
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {!sidebarOpen && (
                    <button type="button" className={btnPrimary} onClick={toggleSidebar}>Abrir barra lateral</button>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </main>

      {dialog === "import" && (
        <ImportDialog characters={characters} initialCharacterId={importReviewId}
          onRequestCreateChat={requestCreateChat}
          onClose={() => setDialog(null)} onImported={invalidate}
          onCreatedChat={(id) => { setDialog(null); setChatId(id); closeSidebarOnMobile(); invalidate(); }} />
      )}
      {dialog === "master" && (
        <MasterDialog characters={characters} chats={chats}
          onClose={() => setDialog(null)} onChanged={invalidate} />
      )}
      {dialog === "settings" && settings && (
        <SettingsDialog settings={settings} onClose={() => setDialog(null)} onSaved={invalidate} />
      )}
      {dialog === "backup" && (
        <BackupDialog onClose={() => setDialog(null)} onImported={invalidate} />
      )}
      {dialog === "archived" && (
        <ArchivedDialog characters={archivedCharacters}
          onClose={() => setDialog(null)} onChanged={invalidate} setNotice={setNotice} />
      )}
      {dialog === "personas" && (
        <PersonaDialog chat={null} personas={personas}
          onClose={() => setDialog(null)}
          onChanged={invalidate} setNotice={setNotice} />
      )}
      {personaPick && (
        <PersonaPickDialog personas={personas}
          characterName={personaPick.characterName}
          onPick={(personaId) => void finishPersonaPick(personaId)}
          onCancel={() => { personaPick.resolve(null); setPersonaPick(null); }} />
      )}
    </div>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-label={title}>
      <div className={`max-h-[92dvh] w-full ${wide ? "max-w-3xl" : "max-w-lg"} overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] p-5 pb-safe sm:rounded-2xl`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" className="capsular" aria-label="Fechar" onClick={onClose}><Icon name="x" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Engrenagem do topo direito: os botões de sistema que saíram da sidebar
// antiga moram aqui (Importar, Arquivo mestre, Modo de resposta/API,
// Aparência e Backup), mais as configurações do chat quando há um aberto.
function SystemMenu({ onOpenImport, onOpenMaster, onOpenSettings, onOpenBackup, onOpenArchived, onOpenChatSettings }: {
  onOpenImport: () => void; onOpenMaster: () => void;
  onOpenSettings: () => void; onOpenBackup: () => void;
  onOpenArchived: () => void;
  onOpenChatSettings?: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-system-menu]")) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);
  const item = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <div className="relative" data-system-menu>
      <button type="button" className="capsular" aria-label="Configurações"
        aria-haspopup="menu" aria-expanded={open} title="Configurações"
        onClick={() => setOpen((v) => !v)}><Icon name="gear" /></button>
      {open && (
        <div className="menu-mensagem" role="menu" aria-label="Configurações"
          style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, left: "auto" }}>
          {onOpenChatSettings && (
            <button type="button" onClick={item(onOpenChatSettings)}>
              <Icon name="gear" /> Configurações do chat
            </button>
          )}
          <button type="button" onClick={item(onOpenImport)}>
            <Icon name="upload" /> Importar personagem
          </button>
          <button type="button" onClick={item(onOpenMaster)}>
            <Icon name="memory" /> Arquivo mestre
          </button>
          <button type="button" onClick={item(onOpenSettings)}>
            <Icon name="chats" /> Modo de resposta / API
          </button>
          <button type="button" onClick={item(onOpenSettings)}>
            <Icon name="eye" /> Aparência
          </button>
          <button type="button" onClick={item(onOpenBackup)}>
            <Icon name="download" /> Backup
          </button>
          <button type="button" onClick={item(onOpenArchived)}>
            <Icon name="archive" /> Personagens arquivados
          </button>
        </div>
      )}
    </div>
  );
}

// Sidebar esquerda desenhada pelo dono, na ordem dele: fechar, Criar
// (popup Personagem/Persona/Mundos, só visual), Logs do Chat, coleções
// (histórico/favoritos/criações/grupo), barra Personagens/Mundos (abas
// como as coleções acima), resultados (máx. 7 por página), paginador e
// Navegar/Chat por último. Personagens mostra a lista; Mundos mostra
// vazio, porque ainda não existe nenhum mundo criado.
function Sidebar({ characters, chats, currentCharacterId, logsOpen,
  creatingFor, onClose, onToggleLogs, onOpenCharacter, onOpenPersonas, onArchiveCharacter, onExportCharacter, onOpenDetails }: {
  characters: Character[]; chats: State["chats"];
  currentCharacterId: string | null;
  logsOpen: boolean; creatingFor: string | null;
  onClose: () => void; onToggleLogs: () => void;
  onOpenCharacter: (c: Character) => void;
  onOpenPersonas: () => void;
  onArchiveCharacter: (c: Character) => void;
  onExportCharacter: (c: Character,
    format: "charx" | "json" | "png" | "muse") => Promise<void>;
  onOpenDetails: (characterId: string) => void;
}) {
  const [collection, setCollection] = useState<"historico" | "favoritos" | "criacoes" | "grupo">("historico");
  const [extraTab, setExtraTab] = useState<"personagens" | "mundos">("personagens");
  const [page, setPage] = useState(0);
  const [criarOpen, setCriarOpen] = useState(false);
  const [cardMenu, setCardMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  // Submenu Exportar dentro do ... do personagem: 4 formatos.
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const pageCount = Math.max(1, Math.ceil(characters.length / 7));
  useEffect(() => { if (page > pageCount - 1) setPage(pageCount - 1); }, [page, pageCount]);
  useEffect(() => {
    if (!criarOpen && !cardMenu) return;
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-sidebar-popup], [data-sidebar-popup-btn]")) {
        setCriarOpen(false);
        setCardMenu(null);
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setCriarOpen(false); setCardMenu(null); setExportOpen(false); }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [criarOpen, cardMenu]);
  const visible = characters.slice(page * 7, page * 7 + 7);
  const menuCharacter = cardMenu ? characters.find((c) => c.id === cardMenu.id) : undefined;
  const collections = [
    ["historico", "history", "Histórico"],
    ["favoritos", "star", "Favoritos"],
    ["criacoes", "pencil", "Criações"],
    ["grupo", "users", "Grupo"],
  ] as const;
  return (
    <aside className="sidebar fixed inset-y-0 left-0 z-40 m-[5px] shrink-0 md:static"
      style={{ height: "calc(100dvh - 10px)" }} aria-label="Barra lateral">
      {/* Botão para fechar a sidebar */}
      <button type="button" className="close-sidebar" aria-label="Fechar barra lateral"
        title="Fechar barra lateral" onClick={onClose}><Icon name="menu" /></button>

      <div className="container-sidebar">
        {/* Criar: popup Personagem/Mundos (visual) e Persona (biblioteca real) */}
        <div className="relative flex w-full justify-center">
          <button type="button" data-sidebar-popup-btn className="btn-sidebar"
            aria-haspopup="menu" aria-expanded={criarOpen}
            onClick={() => { setCardMenu(null); setCriarOpen((v) => !v); }}>
            <Icon name="plus" /> Criar
          </button>
          {criarOpen && (
            <div className="menu-mensagem" data-sidebar-popup role="menu" aria-label="Criar"
              style={{ position: "absolute", top: "calc(100% - 2px)", left: "2.5%", zIndex: 50 }}>
              <button type="button" disabled title="Criar personagem — em breve">
                <Icon name="users" /> Personagem (em breve)
              </button>
              <button type="button" title="Suas personas guardadas — fichas do jogador fora dos chats"
                onClick={() => { setCriarOpen(false); onOpenPersonas(); }}>
                <Icon name="eye" /> Persona
              </button>
              <button type="button" disabled title="Criar mundo — em breve">
                <Icon name="list" /> Mundos (em breve)
              </button>
            </div>
          )}
        </div>
        {/* Logs do Chat: chats do personagem aberto, no lugar do chat */}
        <button type="button" className={`btn-sidebar${logsOpen ? " ativo" : ""}`}
          aria-pressed={logsOpen} disabled={!currentCharacterId}
          title={currentCharacterId ? "Chats deste personagem" : "Abra um personagem para ver os logs"}
          onClick={onToggleLogs}>
          <Icon name="chats" /> Logs do Chat
        </button>

        {/* Coleções: painel que muda conforme a opção selecionada */}
        <div className="colecoes" role="group" aria-label="Coleções">
          {collections.map(([id, icon, label]) => (
            <button key={id} type="button"
              className={`container2${collection === id ? " ativo" : ""}`}
              aria-label={label} aria-pressed={collection === id} title={label}
              onClick={() => setCollection(id)}>
              <Icon name={icon} />
            </button>
          ))}
        </div>

        {/* Personagens/Mundos: abas como as coleções acima, visíveis em
            todas as coleções menos a de grupo. */}
        {collection !== "grupo" && (
          <div className="colecoes" id="extra" role="group" aria-label="Personagens e Mundos">
            <button type="button"
              className={`container2${extraTab === "personagens" ? " ativo" : ""}`}
              aria-pressed={extraTab === "personagens"} title="Personagens"
              onClick={() => setExtraTab("personagens")}>
              <p>Personagens</p>
            </button>
            <button type="button"
              className={`container2${extraTab === "mundos" ? " ativo" : ""}`}
              aria-pressed={extraTab === "mundos"} title="Mundos"
              onClick={() => setExtraTab("mundos")}>
              <p>Mundos</p>
            </button>
          </div>
        )}

        {/* Resultados: personagens do Histórico, máx. 7 por página;
            Mundos ainda não tem nenhum criado, então mostra vazio. */}
        <div className="colecoes-resultado">
          {collection !== "grupo" && extraTab === "mundos" ? (
            <p className="px-2 py-4 text-sm text-[var(--dim)]">Nenhum mundo criado ainda.</p>
          ) : collection === "historico" ? (
            <>
              {visible.map((c) => {
                const hasChat = chats.some((ch) => ch.characterId === c.id && !ch.archived);
                return (
                  <div key={c.id} className={`char${c.id === currentCharacterId ? " ativo" : ""}`}>
                    <button type="button" className="char-abrir"
                      aria-label={hasChat ? `Abrir último chat em que você escreveu com ${c.name}` : `Criar chat com ${c.name}`}
                      title={hasChat ? `Abrir o último chat em que você escreveu com ${c.name}` : `Criar um chat com ${c.name}`}
                      disabled={creatingFor === c.id}
                      onClick={() => onOpenCharacter(c)}>
                      <span className="icone"><CharacterMedia character={c} variant="sidebar" /></span>
                      <span className="name">{creatingFor === c.id ? "Criando…" : c.name}</span>
                    </button>
                    <button type="button" data-sidebar-popup-btn className="char-detalhes"
                      aria-label={`Opções de ${c.name}`} aria-haspopup="menu"
                      aria-expanded={cardMenu?.id === c.id}
                      onClick={(e) => {
                        setCriarOpen(false);
                        setExportOpen(false);
                        if (cardMenu?.id === c.id) { setCardMenu(null); return; }
                        const b = e.currentTarget.getBoundingClientRect();
                        const menuH = 288;
                        setCardMenu({
                          id: c.id,
                          top: Math.max(8, b.bottom + menuH > window.innerHeight ? b.top - menuH - 6 : b.bottom + 6),
                          left: Math.max(8, Math.min(b.right - 240, window.innerWidth - 248)),
                        });
                      }}>
                      <Icon name="dots" />
                    </button>
                  </div>
                );
              })}
              {characters.length === 0 && (
                <p className="px-2 py-4 text-sm text-[var(--dim)]">Nenhum personagem ainda. Importe um pela engrenagem no topo do chat.</p>
              )}
            </>
          ) : (
            <p className="px-2 py-4 text-sm text-[var(--dim)]">
              {collection === "favoritos" ? "Favoritos — em breve."
                : collection === "criacoes" ? "Criações — em breve."
                : "Chats em grupo — em breve."}
            </p>
          )}
        </div>

        {/* Paginador */}
        <div className="paginator">
          <button type="button" aria-label="Página anterior"
            title={`Página ${page + 1} de ${pageCount}`}
            disabled={collection !== "historico" || extraTab !== "personagens" || page === 0}
            onClick={() => setPage((v) => Math.max(0, v - 1))}>{"<"}</button>
          <span className="sr-only" role="status">Página {page + 1} de {pageCount}</span>
          <button type="button" aria-label="Próxima página"
            title={`Página ${page + 1} de ${pageCount}`}
            disabled={collection !== "historico" || extraTab !== "personagens" || page >= pageCount - 1}
            onClick={() => setPage((v) => Math.min(pageCount - 1, v + 1))}>{">"}</button>
        </div>
      </div>

      {/* Navegar / Chat: última coisa, no rodapé */}
      <div className="menu-opitions">
        <button type="button" className="escolhas" disabled title="Navegar — em breve">
          <Icon name="list" /> Navegar
        </button>
        <button type="button" className="escolhas ativo" aria-current="page" title="Chat">
          <Icon name="chats" /> Chat
        </button>
      </div>

      {/* Popup do ... do card: Gostar/Favoritar/Compartilhar só visual;
          Ver detalhes abre o pacote do importado (o que já existe) */}
      {cardMenu && menuCharacter && exportOpen && (
        <div className="menu-mensagem" data-sidebar-popup role="menu"
          aria-label={`Exportar ${menuCharacter.name}`}
          style={{ top: cardMenu.top, left: cardMenu.left, zIndex: 50 }}>
          {([
            ["charx", "CharX (.charx)", "Formato que os sites usam: card + foto"],
            ["json", "JSON (.json)", "Card padrão, sem foto"],
            ["png", "PNG (.png)", "Foto com o card embutido"],
            ["muse", "Muse Model (.muse)", "Pacote do Muse, reimporta sem perda"],
          ] as const).map(([format, label, hint]) => (
            <button key={format} type="button" disabled={exporting !== null}
              title={`Exportar ${menuCharacter.name} em ${label} — ${hint}`}
              onClick={() => {
                setExporting(format);
                void onExportCharacter(menuCharacter, format).finally(() => {
                  setExporting(null);
                  setExportOpen(false);
                  setCardMenu(null);
                });
              }}>
              <Icon name="download" />
              {exporting === format ? "Exportando…" : label}
            </button>
          ))}
          <button type="button" disabled={exporting !== null}
            onClick={() => setExportOpen(false)}>
            <Icon name="back" /> Voltar
          </button>
        </div>
      )}
      {cardMenu && menuCharacter && !exportOpen && (
        <div className="menu-mensagem" data-sidebar-popup role="menu"
          aria-label={`Opções de ${menuCharacter.name}`}
          style={{ top: cardMenu.top, left: cardMenu.left, zIndex: 50 }}>
          <button type="button" disabled title="Gostar — em breve">
            <Icon name="heart" /> Gostar (em breve)
          </button>
          <button type="button" disabled title="Favoritar — em breve">
            <Icon name="star" /> Favoritar (em breve)
          </button>
          <button type="button" disabled title="Compartilhar — em breve">
            <Icon name="share" /> Compartilhar (em breve)
          </button>
          {menuCharacter.imported ? (
            <button type="button" onClick={() => { setCardMenu(null); onOpenDetails(menuCharacter.id); }}>
              <Icon name="eye" /> Ver detalhes
              {menuCharacter.contraRegraStatus === "approved" ? " · Contra-regra ✓" : " · Contra-regra"}
            </button>
          ) : (
            <button type="button" disabled title="Ver detalhes — em breve">
              <Icon name="eye" /> Ver detalhes (em breve)
            </button>
          )}
          <button type="button" aria-haspopup="menu" aria-expanded={exportOpen}
            title={`Exportar o arquivo de ${menuCharacter.name}: CharX, JSON, PNG ou Muse Model (.muse)`}
            onClick={() => setExportOpen(true)}>
            <Icon name="download" /> Exportar personagem
          </button>
          <button type="button"
            title={`Arquivar ${menuCharacter.name} — some do Histórico, sem apagar chats nem memória`}
            onClick={() => { setCardMenu(null); onArchiveCharacter(menuCharacter); }}>
            <Icon name="archive" /> Arquivar personagem
          </button>
          <button type="button" disabled title="Deletar personagem — em breve">
            <Icon name="trash" /> Deletar (em breve)
          </button>
        </div>
      )}
    </aside>
  );
}

// Personagens arquivados (engrenagem do topo): fora do Histórico,
// nada apagado. Desarquivar traz de volta aos recentes como estava.
function ArchivedDialog({ characters, onClose, onChanged, setNotice }: {
  characters: Character[]; onClose: () => void;
  onChanged: () => void; setNotice: (s: string) => void;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const unarchive = async (c: Character) => {
    setBusyId(c.id);
    try {
      await api.setCharacterArchived({ characterId: c.id, archived: false });
      setNotice(`${c.name} desarquivado — voltou ao Histórico.`);
      onChanged();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Falha ao desarquivar o personagem.");
    } finally {
      setBusyId(null);
    }
  };
  return (
    <Modal title="Personagens arquivados" onClose={onClose}>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Arquivado some do Histórico de recentes, sem apagar personagem,
        chats, mensagens nem memória.
      </p>
      {characters.length === 0 ? (
        <p className="text-sm">
          Nenhum personagem arquivado. Para arquivar, use o menu … de um
          personagem no Histórico.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {characters.map((c) => (
            <div key={c.id}
              className="flex items-center gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface2)] px-3 py-2">
              <span className="shrink-0 overflow-hidden rounded-md">
                <CharacterMedia character={c} variant="sidebar" />
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
              <button type="button" className={btn} disabled={busyId === c.id}
                aria-label={`Desarquivar ${c.name}`}
                onClick={() => void unarchive(c)}>
                {busyId === c.id ? "Desarquivando…" : "Desarquivar"}
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

// Logs do Chat: todos os chats daquele personagem, no lugar do chat
// (não é página nova). Clicar abre o chat. Ramificações continuam
// dentro de cada chat, como já existiam. Cada chat tem o menu … como
// o do personagem no Histórico: renomear, arquivar e deletar.
// Arquivado sai da lista principal e mora na seção de arquivados
// abaixo, onde o mesmo menu desarquiva — nada é apagado ao arquivar.
function ChatLogs({ character, chats, currentChatId, draftChatIds, sidebarOpen, onToggleSidebar,
  onBack, onOpenChat, onCreateChat, creating,
  onRenameChat, onSetChatArchived, onDeleteChat,
  onOpenImport, onOpenMaster, onOpenSettings, onOpenBackup, onOpenArchived }: {
  character: Character; chats: State["chats"]; currentChatId: string;
  draftChatIds: Set<string>;
  sidebarOpen: boolean; onToggleSidebar: () => void;
  onBack: () => void; onOpenChat: (id: string) => void;
  onCreateChat: () => void; creating: boolean;
  onRenameChat: (chatId: string, title: string) => Promise<boolean>;
  onSetChatArchived: (chat: State["chats"][number], archived: boolean) => Promise<boolean>;
  onDeleteChat: (chat: State["chats"][number]) => Promise<boolean>;
  onOpenImport: () => void; onOpenMaster: () => void;
  onOpenSettings: () => void; onOpenBackup: () => void;
  onOpenArchived: () => void;
}) {
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  useEffect(() => {
    if (!menu) return;
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-logs-popup], [data-logs-popup-btn]")) {
        setMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);
  const activeChats = chats.filter((c) => !c.archived);
  const archivedChats = chats.filter((c) => c.archived);
  const menuChat = menu ? chats.find((c) => c.id === menu.id) : undefined;
  const run = async (chat: State["chats"][number], fn: () => Promise<boolean>) => {
    setBusyId(chat.id);
    try { return await fn(); } finally { setBusyId(null); }
  };
  const chatRow = (c: State["chats"][number]) => {
    if (renamingId === c.id) {
      return (
        <form key={c.id}
          className="rounded-[10px] border border-[var(--border)] bg-[var(--painel)] px-4 py-3 backdrop-blur"
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameDraft.trim()) { setRenameError("O título não pode ficar vazio."); return; }
            void run(c, async () => {
              const ok = await onRenameChat(c.id, renameDraft.trim());
              if (ok) { setRenamingId(null); setRenameError(""); }
              return ok;
            });
          }}>
          <label className="mb-1 block text-xs text-[var(--dim)]" htmlFor={`renomear-${c.id}`}>
            Novo título do chat
          </label>
          <div className="flex gap-2">
            <input {...FIELDS.patchChat.title} id={`renomear-${c.id}`} autoFocus
              aria-label={`Novo título de ${c.title}`} className={inputCls}
              value={renameDraft} onChange={(e) => setRenameDraft(e.target.value)} />
            <button type="submit" className={btnPrimary} disabled={busyId === c.id}>
              {busyId === c.id ? "Salvando…" : "Salvar"}
            </button>
            <button type="button" className={btn} disabled={busyId === c.id}
              onClick={() => { setRenamingId(null); setRenameError(""); }}>Cancelar</button>
          </div>
          {renameError && <p role="alert" className="mt-1 text-xs text-[var(--danger)]">{renameError}</p>}
        </form>
      );
    }
    if (confirmDeleteId === c.id) {
      return (
        <div key={c.id}
          className="rounded-[10px] border border-[var(--danger)] bg-[var(--painel)] px-4 py-3 backdrop-blur">
          <p className="mb-2 text-sm">
            Deletar “{c.title}”? As mensagens e a memória deste chat somem de vez.
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={busyId === c.id}
              className="rounded-lg bg-[var(--danger)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
              onClick={() => void run(c, async () => {
                const ok = await onDeleteChat(c);
                if (ok) setConfirmDeleteId(null);
                return ok;
              })}>
              {busyId === c.id ? "Deletando…" : "Confirmar exclusão"}
            </button>
            <button type="button" className={btn} disabled={busyId === c.id}
              onClick={() => setConfirmDeleteId(null)}>Cancelar</button>
          </div>
        </div>
      );
    }
    return (
      <div key={c.id} className={`flex items-stretch gap-2${c.archived ? " opacity-75" : ""}`}>
        <button type="button"
          className="min-w-0 flex-1 rounded-[10px] border border-[var(--border)] bg-[var(--painel)] px-4 py-3 text-left backdrop-blur"
          style={c.id === currentChatId ? { borderColor: "var(--selecao)" } : undefined}
          aria-current={c.id === currentChatId ? "true" : undefined}
          onClick={() => onOpenChat(c.id)}>
          <span className="block truncate font-semibold">{c.pinned ? "📌 " : ""}{c.title}</span>
          <span className="block text-xs text-[var(--dim)]">
            {formatDateTime(c.updatedAt)}
            {c.id === currentChatId ? " · chat aberto" : ""}
            {readDraftBackup(c.id)?.text || draftChatIds.has(c.id) ? " · rascunho salvo" : ""}
            {c.outdated ? " · contexto novo disponível" : ""}
            {c.pendingJobs > 0 ? ` · aguardando o Muse${c.pendingJobs > 1 ? ` (${c.pendingJobs} na fila)` : ""}` : ""}
          </span>
        </button>
        <button type="button" data-logs-popup-btn
          className="flex w-11 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--painel)] text-[var(--text)] backdrop-blur"
          aria-label={`Opções do chat ${c.title}`} aria-haspopup="menu"
          aria-expanded={menu?.id === c.id}
          title={`Opções de “${c.title}”`}
          onClick={(e) => {
            if (menu?.id === c.id) { setMenu(null); return; }
            const b = e.currentTarget.getBoundingClientRect();
            const menuH = 118;
            setMenu({
              id: c.id,
              top: Math.max(8, b.bottom + menuH > window.innerHeight ? b.top - menuH - 6 : b.bottom + 6),
              left: Math.max(8, Math.min(b.right - 240, window.innerWidth - 248)),
            });
          }}>
          <span className="[&_svg]:h-5 [&_svg]:w-5"><Icon name="dots" /></span>
        </button>
      </div>
    );
  };
  return (
    <section aria-label={`Logs do Chat de ${character.name}`} className="relative flex min-h-0 flex-1 flex-col">
      <div className="topo">
        <div className="container-topo">
          <button type="button" className="capsular" aria-pressed={sidebarOpen}
            aria-label={sidebarOpen ? "Esconder barra lateral" : "Mostrar barra lateral"}
            title="Barra lateral" onClick={onToggleSidebar}><Icon name="menu" /></button>
          <button type="button" className="capsular" aria-label="Voltar ao chat" title="Voltar ao chat"
            onClick={onBack}><Icon name="back" /></button>
        </div>
        <div className="container-topo">
          <span className="capsular" aria-hidden="true">
            <CharacterMedia character={character} variant="chip" />
            <span className="max-w-36 truncate font-semibold">{character.name}</span>
          </span>
        </div>
        <div className="container-topo">
          <SystemMenu onOpenImport={onOpenImport} onOpenMaster={onOpenMaster}
            onOpenSettings={onOpenSettings} onOpenBackup={onOpenBackup}
            onOpenArchived={onOpenArchived} />
        </div>
      </div>
      <div className="conversa" aria-label="Chats deste personagem">
        <div className="mx-auto pb-6" style={{ width: "var(--largura)" }}>
          <h2 className="mb-1 mt-2 text-xl font-bold">Logs do Chat — {character.name}</h2>
          <p className="mb-4 text-sm text-[var(--dim)]">
            Todos os chats com {character.name}. Ramificação vira um chat novo
            nesta lista, com título “{character.name} fork #número”.
            No menu … de cada chat: renomear, arquivar e deletar.
          </p>
          <div className="flex flex-col gap-2">
            {activeChats.map(chatRow)}
            {activeChats.length === 0 && (
              <p className="text-sm text-[var(--dim)]">
                {archivedChats.length > 0
                  ? `Nenhum chat ativo com ${character.name} — os arquivados estão abaixo.`
                  : `Nenhum chat com ${character.name} ainda.`}
              </p>
            )}
          </div>
          <button type="button" className={`${btnPrimary} mt-4`} disabled={creating}
            onClick={onCreateChat}>
            {creating ? "Criando…" : `Novo chat com ${character.name}`}
          </button>
          {archivedChats.length > 0 && (
            <>
              <h3 className="mb-1 mt-8 text-base font-bold">
                Chats arquivados ({archivedChats.length})
              </h3>
              <p className="mb-3 text-sm text-[var(--dim)]">
                Arquivado sai da lista principal, sem apagar mensagens nem
                memória. Para trazer de volta: … → Desarquivar.
              </p>
              <div className="flex flex-col gap-2">
                {archivedChats.map(chatRow)}
              </div>
            </>
          )}
        </div>
      </div>
      {/* Popup do ... do chat, como o do personagem no Histórico */}
      {menu && menuChat && (
        <div className="menu-mensagem" data-logs-popup role="menu"
          aria-label={`Opções do chat ${menuChat.title}`}
          style={{ top: menu.top, left: menu.left, zIndex: 50 }}>
          <button type="button" disabled={busyId === menuChat.id}
            title={`Renomear “${menuChat.title}”`}
            onClick={() => {
              setMenu(null);
              setConfirmDeleteId(null);
              setRenameDraft(menuChat.title);
              setRenameError("");
              setRenamingId(menuChat.id);
            }}>
            <Icon name="pencil" /> Renomear
          </button>
          <button type="button" disabled={busyId === menuChat.id}
            title={menuChat.archived
              ? `Desarquivar “${menuChat.title}” — volta à lista principal dos Logs`
              : `Arquivar “${menuChat.title}” — sai da lista principal dos Logs, sem apagar nada`}
            onClick={() => {
              const chat = menuChat;
              setMenu(null);
              void run(chat, () => onSetChatArchived(chat, !chat.archived));
            }}>
            <Icon name="archive" /> {menuChat.archived ? "Desarquivar" : "Arquivar"}
          </button>
          <button type="button" disabled={busyId === menuChat.id}
            title={`Deletar “${menuChat.title}” — mensagens e memória somem de vez`}
            onClick={() => {
              setMenu(null);
              setRenamingId(null);
              setConfirmDeleteId(menuChat.id);
            }}>
            <Icon name="trash" /> Deletar
          </button>
        </div>
      )}
    </section>
  );
}

function ChatPane({ chat, chats, personas, mode, settings, sidebarOpen, onToggleSidebar,
  onCreateChat, creatingChat, onOpenImport, onOpenMaster,
  onOpenSettings, onOpenBackup, onOpenArchived, onChanged, onDeleted, setNotice, onOpenChat }: {
  chat: ChatView; chats: State["chats"]; personas: Persona[];
  mode: "bridge" | "demo" | "api";
  settings: State["settings"] | null;
  onOpenChat: (id: string) => void;
  sidebarOpen: boolean; onToggleSidebar: () => void;
  onCreateChat: () => void; creatingChat: boolean;
  onOpenImport: () => void; onOpenMaster: () => void;
  onOpenSettings: () => void; onOpenBackup: () => void;
  onOpenArchived: () => void;
  onChanged: () => void; onDeleted: () => void; setNotice: (s: string) => void;
}) {
  const demo = mode === "demo";
  const bridge = mode === "bridge";
  const character = chat.character;
  const names: ChatNames = { user: chat.userName, chars: chat.participants.map((p) => p.name) };
  // Rascunho deste chat, restaurado do backup local (se houver).
  const [initialDraft] = useState(() => readDraftBackup(chat.id));
  const [draft, setDraft] = useState(initialDraft?.text ?? "");
  // Modo diretor: ligado, escreve sem / e vai como direção ao diretor.
  const [director, setDirector] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(`rp-director-${chat.id}`);
      if (saved !== null) return saved === "1";
    } catch { /* segue para o backup */ }
    return initialDraft?.text ? initialDraft.director : false;
  });
  const draftValueRef = useRef(draft);
  const directorRef = useRef(director);
  // Chat apagado: o flush de desmontagem não pode regravar o rascunho.
  const chatDeletedRef = useRef(false);
  const [draftSaveState, setDraftSaveState] = useState<"saved" | "failed" | null>(
    initialDraft?.text ? "saved" : null);
  // Sincronização com o servidor: respiro curto (300ms) enquanto
  // escreve, imediata ao apagar/enviar/sair. Falha de rede não trava
  // a escrita — o local já salvou e a próxima tecla/flush tenta de novo.
  const draftDirtyRef = useRef(false);
  const serverDraftTimerRef = useRef<number | null>(null);
  const pendingServerDraftRef = useRef<{
    text: string; director: boolean; updatedAt: string;
  } | null>(null);
  const lastServerDraftAtRef = useRef(0);
  const flushServerDraft = useCallback(() => {
    const pending = pendingServerDraftRef.current;
    if (!pending) return;
    pendingServerDraftRef.current = null;
    lastServerDraftAtRef.current = Date.now();
    void api.saveChatDraft({ chatId: chat.id, ...pending }).catch(() => {
      if (!pendingServerDraftRef.current) pendingServerDraftRef.current = pending;
    });
  }, [chat.id]);
  const queueServerDraft = useCallback((
    rec: { text: string; director: boolean; updatedAt: string },
    immediate: boolean,
  ) => {
    pendingServerDraftRef.current = rec;
    if (immediate) {
      if (serverDraftTimerRef.current !== null) {
        window.clearTimeout(serverDraftTimerRef.current);
        serverDraftTimerRef.current = null;
      }
      flushServerDraft();
      return;
    }
    const wait = 300 - (Date.now() - lastServerDraftAtRef.current);
    if (wait <= 0) { flushServerDraft(); return; }
    if (serverDraftTimerRef.current === null) {
      serverDraftTimerRef.current = window.setTimeout(() => {
        serverDraftTimerRef.current = null;
        flushServerDraft();
      }, wait);
    }
  }, [flushServerDraft]);
  // Grava dos dois lados, identificado (chat, personagem, título,
  // texto, modo diretor, hora): local síncrono a cada tecla, servidor
  // logo atrás. Texto vazio grava LÁPIDE com hora dos dois lados —
  // envio/apagamento confirmado nunca ressuscita por cópia velha.
  const persistDraft = useCallback((text: string, directorMode: boolean,
    opts?: { quiet?: boolean; immediate?: boolean; updatedAt?: string }) => {
    draftValueRef.current = text;
    directorRef.current = directorMode;
    if (chatDeletedRef.current) return removeDraftBackup(chat.id);
    const updatedAt = opts?.updatedAt ?? new Date().toISOString();
    const ok = writeDraftBackup({
      v: 1,
      chatId: chat.id,
      characterId: character.id,
      characterName: character.name,
      chatTitle: chat.title,
      text,
      director: directorMode,
      updatedAt,
      cleared: text === "",
    });
    queueServerDraft(
      { text, director: directorMode, updatedAt },
      Boolean(opts?.immediate) || text === "");
    if (!opts?.quiet) setDraftSaveState(text ? (ok ? "saved" : "failed") : null);
    return ok;
  }, [chat.id, chat.title, character.id, character.name, queueServerDraft]);
  const updateDraft = useCallback((text: string) => {
    draftDirtyRef.current = true;
    setDraft(text);
    persistDraft(text, directorRef.current);
  }, [persistDraft]);
  // Restauração na abertura: compara a cópia local com a do servidor.
  // Lápide mais nova (envio/apagamento confirmado) vence; divergência
  // de escrita em andamento fica com o MAIOR texto (regra do dono),
  // regravado dos dois lados para convergir. Nunca sobrescreve com
  // vazio na montagem: sem rascunho dos dois lados, nada é gravado.
  const draftReconciledRef = useRef(false);
  useEffect(() => {
    if (draftReconciledRef.current) return;
    draftReconciledRef.current = true;
    const local = initialDraft;
    const server = chat.draft;
    const localText = local && !local.cleared ? local.text : "";
    const serverText = server && !server.cleared ? server.text : "";
    const localAt = local?.updatedAt ?? "";
    const serverAt = server?.updatedAt ?? "";
    const tombstoneAt = [
      local?.cleared ? localAt : "", server?.cleared ? serverAt : "",
    ].sort().pop() ?? "";
    const newestTextAt = [localText ? localAt : "", serverText ? serverAt : ""]
      .sort().pop() ?? "";
    if (tombstoneAt && tombstoneAt >= newestTextAt) {
      if (!draftDirtyRef.current && draftValueRef.current) setDraft("");
      if (localText || serverText) {
        persistDraft("", directorRef.current,
          { quiet: true, immediate: true, updatedAt: tombstoneAt });
      }
      return;
    }
    if (!localText && !serverText) return;
    if (draftDirtyRef.current) {
      persistDraft(draftValueRef.current, directorRef.current, { quiet: true });
      return;
    }
    const winner = localText.length === serverText.length
      ? (localAt >= serverAt
        ? { text: localText, director: local?.director ?? false, updatedAt: localAt }
        : { text: serverText, director: server?.director ?? false, updatedAt: serverAt })
      : localText.length > serverText.length
        ? { text: localText, director: local?.director ?? false, updatedAt: localAt }
        : { text: serverText, director: server?.director ?? false, updatedAt: serverAt };
    if (winner.text !== draftValueRef.current) setDraft(winner.text);
    if (winner.director !== directorRef.current) {
      setDirector(winner.director);
      try {
        localStorage.setItem(`rp-director-${chat.id}`, winner.director ? "1" : "0");
      } catch { /* segue */ }
    }
    persistDraft(winner.text, winner.director, {
      quiet: true, immediate: true,
      updatedAt: winner.updatedAt || new Date().toISOString(),
    });
    setDraftSaveState("saved");
    // Só na montagem deste chat: initialDraft/chat.draft são os da abertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggleDirector = () => {
    const next = !directorRef.current;
    directorRef.current = next;
    setDirector(next);
    try { localStorage.setItem(`rp-director-${chat.id}`, next ? "1" : "0"); } catch { /* segue */ }
    if (draftValueRef.current) persistDraft(draftValueRef.current, next);
  };
  // Rede de segurança: sair da aba, ocultar, fechar ou trocar de chat
  // grava o estado atual dos dois lados antes de qualquer coisa se
  // perder. (Sem efeito de montagem gravando o estado inicial: era o
  // caminho que podia sobrescrever rascunho guardado com vazio.)
  useEffect(() => {
    const flush = () => {
      if (draftValueRef.current || pendingServerDraftRef.current) {
        persistDraft(draftValueRef.current, directorRef.current,
          { quiet: true, immediate: true });
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [persistDraft]);
  // "Editar minha mensagem cria ramificação": desativado por padrão.
  const [branchEdit, setBranchEdit] = useState<boolean>(() => {
    try { return localStorage.getItem("rp-branch-edit") === "1"; } catch { return false; }
  });
  const typingPingAt = useRef(0);
  useEffect(() => {
    if (/\S/.test(draft)) {
      const now = Date.now();
      if (now - typingPingAt.current > 45_000) {
        typingPingAt.current = now;
        void api.bridgePresence({ chatId: chat.id }).catch(() => {});
      }
    }
  }, [draft, chat.id]);
  // Textarea que cresce (72px até 144px), como no script do usuário.
  const draftRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = draftRef.current;
    if (!el) return;
    el.style.height = "72px";
    const h = Math.min(el.scrollHeight, 144);
    el.style.height = `${h}px`;
    el.style.overflowY = el.scrollHeight > 144 ? "auto" : "hidden";
  }, [draft]);

  // Autocomplete de / → {char}/{user}: sugestões conforme o cursor.
  // Enter ou Tab (sem modificador) aceitam a destacada sem enviar e
  // sem tirar o foco do campo; setas escolhem; clique aceita; Esc
  // fecha sem alterar o texto (digitar mais reabre, porque a busca
  // mudou). Sem sugestão visível, Enter envia, Ctrl/Shift+Enter
  // quebra linha e Tab navega como sempre.
  const [slash, setSlash] = useState<(SlashTrigger & { selected: number }) | null>(null);
  // Ref (não estado): o onSelect que dispara logo depois do Esc ainda
  // enxergaria o fechamento velho e reabriria as sugestões na hora.
  const slashDismissedRef = useRef<string | null>(null);
  const refreshSlash = useCallback((text: string, cursor: number) => {
    const trig = slashTriggerAt(text, cursor);
    if (!trig) {
      setSlash(null);
      slashDismissedRef.current = null;
      return;
    }
    if (slashDismissedRef.current === `${trig.start}:${trig.query}`) {
      setSlash(null);
      return;
    }
    slashDismissedRef.current = null;
    setSlash((prev) => {
      const prevToken = prev?.options[prev.selected];
      const idx = prevToken ? trig.options.indexOf(prevToken) : -1;
      return { ...trig, selected: idx >= 0 ? idx : 0 };
    });
  }, []);
  const acceptSlash = (token: SlashToken) => {
    if (!slash) return;
    const insert = `{${token}}`;
    const next = draft.slice(0, slash.start) + insert + draft.slice(slash.cursor);
    const cursor = slash.start + insert.length;
    setSlash(null);
    slashDismissedRef.current = null;
    updateDraft(next);
    requestAnimationFrame(() => {
      const el = draftRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(cursor, cursor);
      }
    });
  };

  const clientMsgId = useRef<string>(crypto.randomUUID());
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [genError, setGenError] = useState("");
  const [menuMsg, setMenuMsg] = useState<{ id: string; top: number; left: number } | null>(null);
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<Msg | null>(null);
  const [deleteAfter, setDeleteAfter] = useState(false);
  const [composerMenu, setComposerMenu] = useState(false);
  const [speechMenu, setSpeechMenu] = useState(false);
  const [chatSettings, setChatSettings] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);
  // Modo automático (brilho na caixa de digitar): ligado, o personagem
  // continua a cena sozinho, resposta atrás da outra, até desligar.
  // Nasce desligado a cada abertura do chat — recarregar ou trocar de
  // chat não retoma geração sozinha sem o dono ligar de novo.
  const [autoOn, setAutoOn] = useState(false);
  const autoFiredForRef = useRef<string | null>(null);
  // Parar apertado enquanto o generate ainda está em voo (o job pode
  // nem existir no servidor ainda): quando a mutação voltar, o parar
  // é reaplicado — senão o job nascia depois do stop e a resposta
  // chegava mesmo com o automático desligado.
  const stopRequestedRef = useRef(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [outdatedDismissed, setOutdatedDismissed] = useState(false);

  // Animação de surgimento: só mensagem que aparece DURANTE o uso anima.
  // As que já estavam ao abrir/trocar de chat nascem vistas (ChatPane é
  // remontado por chat via key), sem cascata. Streaming não reanima: o id
  // é o mesmo do começo ao fim e a classe sai no fim da animação.
  // Sem escolha do dono, prefers-reduced-motion desliga; escolha
  // explícita nas configurações vence o sistema.
  const reducedMotion = useReducedMotion();
  const effectiveAnim: MsgAnim = settings?.msgAnim ?? (reducedMotion ? "off" : "normal");
  // Digitação: segundos por letra (null = desligado, bloco inteiro).
  const typingSecs: number | null = settings ? settings.typingSecs : 0.015;
  const narratorStyle: NarratorStyle = settings?.narratorStyle ?? "travessao";
  const seenMsgIdsRef = useRef<Set<string> | null>(null);
  // Mensagens que surgem durante o uso digitam do zero ("fresh"); as
  // que já estavam ao abrir o chat são histórico e nunca re-digitam —
  // exceto resposta ainda em andamento ao voltar ("resume": o que já
  // estava na tela fica, só o crescimento novo digita).
  const typeModeRef = useRef<Map<string, TypeMode> | null>(null);
  if (seenMsgIdsRef.current === null || typeModeRef.current === null) {
    seenMsgIdsRef.current = new Set(chat.messages.map((m) => m.id));
    typeModeRef.current = new Map(chat.messages
      .filter((m) => m.role === "assistant"
        && (m.status === "pending" || m.status === "streaming"))
      .map((m): [string, TypeMode] => [m.id, "resume"]));
  }
  const freshQueueRef = useRef<string[]>([]);
  {
    const seen = seenMsgIdsRef.current;
    const modes = typeModeRef.current;
    for (const m of chat.messages) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      freshQueueRef.current.push(m.id);
      // Resposta antiga reaparecendo (troca de ramificação) não digita:
      // só digita o que nasceu agora ou ainda está em andamento.
      const justBorn = Date.now() - Date.parse(m.createdAt) < 60_000;
      if (m.role === "assistant"
        && (m.status === "pending" || m.status === "streaming" || justBorn)) {
        modes.set(m.id, "fresh");
      }
    }
  }
  const [animMsgIds, setAnimMsgIds] = useState<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    const fresh = freshQueueRef.current.splice(0);
    if (fresh.length === 0) return;
    if (effectiveAnim !== "off") {
      setAnimMsgIds((prev) => new Set([...prev, ...fresh]));
    }
  }, [chat.messages, effectiveAnim]);
  const endSurge = useCallback((id: string) => {
    setAnimMsgIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  // ---- Posição de leitura: nunca se move sozinha ----
  // Quem rola agora é a .conversa (desenho do usuário). Regra do dono:
  // durante geração, streaming de trechos, revelação letra a letra e
  // finalização da resposta, NENHUM auto-scroll — mesmo estando no fim
  // quando a resposta começou, o card fica onde está e o texto novo
  // cresce para baixo, fora da tela se passar dela. Só desce sozinho
  // na abertura do chat, ao enviar a própria mensagem e ao trocar de
  // variante pelo paginador (followScrollRef, consumido uma vez).
  // Fora isso, âncora na primeira mensagem visível compensando
  // mudança de altura acima dela. Só age quando a altura muda:
  // polling sem mudança não encosta no scroll, e
  // finalizar/falhar/cancelar nunca fecha o chat.
  const conversaRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<number | null>(null);
  if (restoreRef.current === null) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`rp-scroll-${chat.id}`) ?? "null") as
        { y: number; at: number } | null;
      restoreRef.current = saved && saved.y > 0 && Date.now() - saved.at < 120_000 ? saved.y : -1;
    } catch { restoreRef.current = -1; }
  }
  const stickRef = useRef(restoreRef.current === -1);
  // Salto para o fim só nestes casos: primeira pintura do chat aberto
  // e ação explícita do dono (enviar a própria mensagem, trocar de
  // variante). Crescimento da resposta do bot nunca arma isto.
  const initialScrollRef = useRef(true);
  const followScrollRef = useRef(0); // instante em que foi armado; expira
  const anchorRef = useRef<{ id: string; top: number } | null>(null);
  const lastHeightRef = useRef(0);
  const progTargetRef = useRef<number | null>(null);
  const userGestureAtRef = useRef(0);
  const captureAnchor = useCallback((updateStick: boolean, force = false, persist = true) => {
    const sc = conversaRef.current;
    if (!sc) return;
    if (!force && progTargetRef.current !== null
      && Math.abs(sc.scrollTop - progTargetRef.current) <= 2) {
      progTargetRef.current = null;
      return;
    }
    if (updateStick) {
      const dist = sc.scrollHeight - (sc.scrollTop + sc.clientHeight);
      stickRef.current = dist <= 64;
      if (persist && (force || Date.now() - userGestureAtRef.current < 1500)) {
        try {
          sessionStorage.setItem(`rp-scroll-${chat.id}`,
            JSON.stringify({ y: sc.scrollTop, at: Date.now() }));
        } catch { /* segue sem persistir */ }
      }
    }
    const scTop = sc.getBoundingClientRect().top;
    const els = sc.querySelectorAll<HTMLElement>("[data-msg-id]");
    for (const el of Array.from(els)) {
      const r = el.getBoundingClientRect();
      if (r.bottom > scTop + 8) {
        anchorRef.current = { id: el.dataset.msgId ?? "", top: r.top };
        break;
      }
    }
  }, [chat.id]);
  useEffect(() => {
    const sc = conversaRef.current;
    if (!sc) return;
    let raf = 0;
    const onScroll = () => {
      setMenuMsg(null);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => captureAnchor(true));
    };
    const onResize = () => { setMenuMsg(null); captureAnchor(false); };
    sc.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    let gestureTimer = 0;
    const onGesture = () => {
      userGestureAtRef.current = Date.now();
      window.clearTimeout(gestureTimer);
      gestureTimer = window.setTimeout(() => captureAnchor(true), 350);
    };
    sc.addEventListener("wheel", onGesture, { passive: true });
    sc.addEventListener("touchmove", onGesture, { passive: true });
    sc.addEventListener("pointerdown", onGesture, { passive: true });
    document.addEventListener("keydown", onGesture, { capture: true });
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(gestureTimer);
      sc.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      sc.removeEventListener("wheel", onGesture);
      sc.removeEventListener("touchmove", onGesture);
      sc.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("keydown", onGesture, { capture: true });
    };
  }, [captureAnchor]);
  const applyScroll = useCallback(() => {
    const sc = conversaRef.current;
    if (!sc) return;
    const height = sc.scrollHeight;
    if (height === lastHeightRef.current) return;
    lastHeightRef.current = height;
    const jump = (top: number) => {
      sc.scrollTop = top;
      progTargetRef.current = sc.scrollTop;
    };
    if (restoreRef.current !== null && restoreRef.current >= 0) {
      jump(restoreRef.current);
      restoreRef.current = -1;
      initialScrollRef.current = false;
      requestAnimationFrame(() => captureAnchor(true, true, false));
      return;
    }
    const followArmed = followScrollRef.current > 0
      && Date.now() - followScrollRef.current < 4000;
    if (initialScrollRef.current || followArmed) {
      initialScrollRef.current = false;
      followScrollRef.current = 0;
      if (stickRef.current) {
        jump(height);
        requestAnimationFrame(() => captureAnchor(true, true, false));
        return;
      }
      // Fora do fim, ação do dono não puxa a tela: cai na âncora.
    }
    // Resposta do bot crescendo (trechos, revelação, finalização):
    // sem salto para o fim. Só a âncora compensa altura acima da
    // leitura; o começo do card fica exatamente onde estava.
    const a = anchorRef.current;
    if (!a?.id) return;
    const el = sc.querySelector<HTMLElement>(`[data-msg-id="${CSS.escape(a.id)}"]`);
    if (!el) return;
    const delta = el.getBoundingClientRect().top - a.top;
    if (Math.abs(delta) > 0.5) {
      sc.scrollTop += delta;
      progTargetRef.current = sc.scrollTop;
    }
  }, [captureAnchor]);
  useLayoutEffect(() => { applyScroll(); },
    [chat.messages, chat.generating, chat.hot, chat.bridgeStatus, chat.outdated, draft, director, genError, applyScroll]);
  useEffect(() => {
    const target = contentRef.current;
    if (!target || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => applyScroll());
    ro.observe(target);
    return () => ro.disconnect();
  }, [applyScroll]);

  // Menus fecham ao clicar fora ou Esc.
  useEffect(() => {
    if (!menuMsg && !composerMenu && !speechMenu) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!t.closest(".menu-mensagem, [data-menu-btn]")) {
        setMenuMsg(null);
        setComposerMenu(false);
        setSpeechMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenuMsg(null); setComposerMenu(false); setSpeechMenu(false); }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuMsg, composerMenu, speechMenu]);

  const generate = useMutation({
    mutationFn: (args: { action: "send" | "edit" | "regenerate" | "continue" | "branch" | "auto"; text?: string; messageId?: string; draftSnapshot?: string }) =>
      api.generate({
        chatId: chat.id, clientMsgId: clientMsgId.current,
        action: args.action, text: args.text, messageId: args.messageId,
        ...(args.action === "edit" ? { branchEdit } : {}),
      }),
    onSuccess: (r, args) => {
      clientMsgId.current = crypto.randomUUID();
      if (stopRequestedRef.current) {
        stopRequestedRef.current = false;
        void api.stopGeneration({ chatId: chat.id })
          .then(() => onChanged()).catch(() => {});
      }
      setGenError(r.error ?? "");
      if (r.error) setAutoOn(false);
      // Enviou: limpa campo e backup deste chat — só se o texto ainda
      // for o que foi enviado (se ele já começou outra mensagem
      // enquanto enviava, o rascunho novo fica).
      if (args.action === "send" && (r.status === "complete" || r.status === "pending")
        && draftValueRef.current === (args.draftSnapshot ?? "")) {
        setSlash(null);
        updateDraft("");
      }
      if (r.memoryNotice) setNotice(r.memoryNotice);
      else if (args.action === "branch" && r.branchChatId) {
        setNotice(`Ramificação criada: “${r.branchTitle ?? "fork"}”. `
          + "A conversa original continua no chat anterior.");
      } else if (r.status === "pending" && args.action !== "auto") {
        // Automático não avisa a cada resposta: a linha de estado já
        // mostra que está ligado e gerando.
        setNotice(r.dispatched
          ? "Muse acordado na hora — preparando a resposta…"
          : "Mensagem na fila — aguardando o Muse…");
      }
      // Ramificou: abre o chat novo da ramificação.
      if (r.branchChatId) onOpenChat(r.branchChatId);
      onChanged();
    },
    onError: (e) => { stopRequestedRef.current = false; setAutoOn(false); setGenError(e instanceof Error ? e.message : "Falha ao gerar."); onChanged(); },
  });
  const simple = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => { await fn(); },
    onSuccess: onChanged,
    onError: (e) => setGenError(e instanceof Error ? e.message : "Algo falhou."),
  });
  const busy = generate.isPending || chat.generating;
  // Linha só com :: não tem efeito: sozinha, não é mensagem enviável.
  const canSend = !generate.isPending && !chat.generating
    && draft.replace(/^\s*::[ \t]*$/gm, "").trim() !== "";
  const lastMessage = chat.messages[chat.messages.length - 1];
  const lastAssistantId = lastMessage?.role === "assistant" ? lastMessage.id : null;

  // Automático: com ele ligado e nenhuma geração em andamento, a
  // próxima resposta do personagem nasce sozinha depois de um respiro
  // curto (tempo de ler/parar). Um disparo por última mensagem: o
  // servidor também devolve a geração existente se já houver uma, sem
  // empilhar. Erro ou parada na última resposta desliga o automático
  // em vez de tentar de novo em loop. Enviar mensagem própria não
  // desliga: ele continua depois da resposta dela.
  const generateMutate = generate.mutate;
  const lastId = lastMessage?.id ?? null;
  const lastStatus = lastMessage?.status ?? null;
  useEffect(() => {
    if (!autoOn || chat.generating || generate.isPending || !lastId) return;
    if (lastStatus === "error" || lastStatus === "interrupted") {
      setAutoOn(false);
      return;
    }
    if (lastStatus !== "complete") return;
    if (autoFiredForRef.current === lastId) return;
    const timer = window.setTimeout(() => {
      autoFiredForRef.current = lastId;
      generateMutate({ action: "auto" });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [autoOn, chat.generating, generate.isPending, generateMutate, lastId, lastStatus]);
  const toggleAuto = () => {
    if (autoOn) {
      setAutoOn(false);
      // Parar de verdade: desliga o laço E cancela a geração atual —
      // sempre, sem confiar no chat.generating em cache (ele pode
      // estar atrasado e o job em voo continuava depois de desligar).
      // Se o generate ainda está em voo, o stop é reaplicado quando
      // ele voltar (stopRequestedRef).
      if (generate.isPending) stopRequestedRef.current = true;
      void api.stopGeneration({ chatId: chat.id })
        .then(() => { setNotice("Modo automático desligado — geração parada."); onChanged(); })
        .catch((e) => setGenError(e instanceof Error ? e.message : "Falha ao parar."));
      return;
    }
    if (!lastMessage) {
      setGenError("A cena está vazia: escreva a primeira mensagem para o automático ter de onde continuar.");
      return;
    }
    if (lastMessage.status === "error" || lastMessage.status === "interrupted") {
      setGenError("A última resposta não terminou (erro ou parada). Tente de novo ou regenere antes de ligar o automático.");
      return;
    }
    autoFiredForRef.current = null;
    setGenError("");
    setAutoOn(true);
    setNotice(`Modo automático ligado — ${names.chars[0] ?? character.name} continua sozinho, decidindo pela ficha dele. Toque no brilho de novo para parar.`);
  };

  const send = () => {
    if (!canSend) return;
    // Enviar a própria mensagem desce uma vez (se estava no fim);
    // a resposta que vier depois cresce sem puxar a tela.
    followScrollRef.current = Date.now();
    generate.mutate({
      action: "send",
      text: director ? toDirectorText(draft) : draft,
      draftSnapshot: draft,
    });
  };
  const stop = () => {
    // Parar a geração também desliga o automático, senão o laço
    // ligava outra resposta logo depois da parada.
    const wasAuto = autoOn;
    setAutoOn(false);
    if (generate.isPending) stopRequestedRef.current = true;
    void api.stopGeneration({ chatId: chat.id })
      .then(() => {
        setNotice(wasAuto ? "Modo automático desligado — geração parada." : "Geração parada.");
        onChanged();
      })
      .catch((e) => setGenError(e instanceof Error ? e.message : "Falha ao parar."));
  };

  const openMenu = (m: Msg, btnEl: HTMLElement) => {
    if (menuMsg?.id === m.id) { setMenuMsg(null); return; }
    const b = btnEl.getBoundingClientRect();
    const menuH = 196;
    let top = b.bottom + 6;
    if (top + menuH > window.innerHeight) top = b.top - menuH - 6;
    setMenuMsg({
      id: m.id,
      top: Math.max(8, top),
      left: Math.max(8, Math.min(b.right - 240, window.innerWidth - 248)),
    });
  };
  const menuTarget = menuMsg ? chat.messages.find((m) => m.id === menuMsg.id) : undefined;
  const menuIndex = menuTarget ? chat.messages.findIndex((m) => m.id === menuTarget.id) : -1;
  const shownText = (m: Msg) => stripNarratorMarkers(resolvePlaceholders(m.text, names));
  const copyMessage = async (m: Msg) => {
    setMenuMsg(null);
    try {
      await navigator.clipboard.writeText(shownText(m));
      setNotice("Mensagem copiada.");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = shownText(m);
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); setNotice("Mensagem copiada."); }
      catch { setGenError("O navegador não permitiu copiar."); }
      ta.remove();
    }
  };
  const exportMessage = (m: Msg, index: number) => {
    setMenuMsg(null);
    const who = m.kind === "agent" ? (m.role === "user" ? "Direção" : "Diretor")
      : m.role === "assistant" && (m.kind === "narrator" || isNarratorOnly(m.text)) ? "Narrador"
      : m.role === "user" ? names.user : (names.chars[0] ?? character.name);
    const url = URL.createObjectURL(new Blob(
      [`${who} #${index} · ${formatDateTime(m.createdAt)}\n\n${shownText(m)}`],
      { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `mensagem-${index}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const bgSrc = character.posterUrl
    ?? (character.mediaKind === "image" && character.mediaUrl
      ? character.mediaUrl
      : null);
  const baseStatusText = chat.generating
    ? bridge
      ? chat.bridgeStatus === "claimed" ? "Digitando…" : "Na fila — aguardando o Muse…"
      : demo ? "Gerando demonstração…" : "Gerando…"
    : chat.hot && bridge
      ? "Chat ativo · janela de 5 min"
      : demo ? "Modo demonstração" : "";
  const statusText = [autoOn ? "Modo automático ligado" : "", baseStatusText]
    .filter(Boolean).join(" · ");

  return (
    <section aria-label={`Conversa com ${character.name}`} className="relative flex min-h-0 flex-1 flex-col">
      {/* Fundo: imagem do personagem desfocada atrás dos painéis */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {bgSrc && (/\.gif(\?|$)/i.test(bgSrc)
          ? <StillFrame src={bgSrc} kind="gif" alt="" className="h-full w-full scale-110 object-cover opacity-45 blur-md" />
          : <img src={bgSrc} alt="" className="h-full w-full scale-110 object-cover opacity-45 blur-md" />)}
        <div className="absolute inset-0 bg-black/55" />
      </div>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {/* TOPO */}
        <div className="topo">
          <div className="container-topo">
            <button type="button" className="capsular" aria-pressed={sidebarOpen}
              aria-label={sidebarOpen ? "Esconder barra lateral" : "Mostrar barra lateral"}
              title="Barra lateral" onClick={onToggleSidebar}><Icon name="menu" /></button>
            {/* Ícone de fala: popup com Novo chat no personagem aberto */}
            <div className="relative">
              <button type="button" data-menu-btn className="capsular" aria-label="Opções de chat"
                aria-haspopup="menu" aria-expanded={speechMenu} title="Novo chat"
                onClick={() => setSpeechMenu((v) => !v)}><Icon name="chats" /></button>
              {speechMenu && (
                <div className="menu-mensagem" role="menu" aria-label="Opções de chat"
                  style={{ position: "absolute", top: "calc(100% + 6px)", left: 0 }}>
                  <button type="button" disabled={creatingChat}
                    onClick={() => { setSpeechMenu(false); onCreateChat(); }}>
                    <Icon name="plus" /> {creatingChat ? "Criando…" : "Novo chat"}
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="container-topo">
            <button type="button" className="capsular" aria-label={`Configurações do chat com ${character.name}`}
              title={chat.title} onClick={() => setChatSettings(true)}>
              <CharacterMedia character={character} variant="chip" />
              <span className="max-w-36 truncate font-semibold">{names.chars[0] ?? character.name}</span>
              {chat.hot && bridge && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-label="Chat ativo" />
              )}
            </button>
          </div>
          <div className="container-topo">
            <button type="button" className="capsular" aria-label="Memória deste chat"
              title={`Memória deste chat${chat.memoryCounts.pinned ? ` · ${chat.memoryCounts.pinned} decorado(s)` : ""}${chat.memoryCounts.candidates ? ` · ${chat.memoryCounts.candidates} candidato(s)` : ""}`}
              onClick={() => setMemoryOpen(true)}><Icon name="memory" /></button>
            <SystemMenu onOpenImport={onOpenImport} onOpenMaster={onOpenMaster}
              onOpenSettings={onOpenSettings} onOpenBackup={onOpenBackup}
              onOpenArchived={onOpenArchived}
              onOpenChatSettings={() => setChatSettings(true)} />
          </div>
        </div>

        {/* CONVERSA */}
        <div ref={conversaRef} className="conversa" aria-label="Mensagens">
          <div ref={contentRef}>
            {chat.outdated && !outdatedDismissed && (
              <div className="mx-auto mb-2.5 flex flex-wrap items-center gap-3 rounded-[10px] border border-[var(--border)] bg-[rgba(31,31,31,0.88)] p-3"
                style={{ width: "var(--largura)" }}>
                <p className="flex-1 text-sm">Há uma versão nova do contexto de {character.name}. Este chat continua na versão em que começou.</p>
                <button type="button" className={btnPrimary}
                  onClick={() => simple.mutate(async () => { await api.upgradeChat({ chatId: chat.id }); setNotice("Contexto atualizado."); })}>
                  Atualizar
                </button>
                <button type="button" className={btn} onClick={() => setOutdatedDismissed(true)}>Agora não</button>
              </div>
            )}
            {chat.messages.length === 0 && (
              <p className="mx-auto py-10 text-center text-[var(--dim)]" style={{ width: "var(--largura)" }}>
                A cena está vazia. Escreva a primeira mensagem — texto puro já é sua fala, <em>*ação*</em> e ((fora de cena)) são formatados, e :: marca narrador até o fim da linha, no começo ou depois da ação/fala — na tela o narrador sempre começa em linha nova (Ctrl+Enter volta ao normal). Para falar com o diretor, ligue o megafone na caixa de texto (ou use linha /direção, que pode ir junto da fala; ordem executa em silêncio na cena, pergunta o diretor responde).
              </p>
            )}
            {chat.messages.map((m, i) => (
              <MessageBubble key={m.id} m={m} index={i} character={character} names={names}
                typeMode={typeModeRef.current?.get(m.id) ?? "off"} typingSecs={typingSecs}
                narratorStyle={narratorStyle}
                surge={effectiveAnim !== "off" && animMsgIds.has(m.id) ? effectiveAnim : null}
                onSurgeEnd={() => endSurge(m.id)}
                modelLabel={chat.modelLabel} busy={busy} bridge={bridge} branchEdit={branchEdit}
                isLastAssistant={m.id === lastAssistantId}
                pairFirst={Boolean(m.groupId) && chat.messages[i + 1]?.groupId === m.groupId}
                isLastMessage={i === chat.messages.length - 1}
                editing={editing === m.id} editText={editText} setEditText={setEditText}
                onEdit={() => {
                  setEditing(m.id);
                  // Marcador de narrador é interno: nem na edição ele
                  // aparece cru para o dono.
                  setEditText(m.role === "assistant" ? stripNarratorMarkers(m.text) : m.text);
                }}
                onCancelEdit={() => setEditing(null)}
                onSaveEdit={() => { setAutoOn(false); setEditing(null); if (m.role === "user") followScrollRef.current = Date.now(); generate.mutate({ action: "edit", text: editText, messageId: m.id }); }}
                onMenu={(el) => openMenu(m, el)}
                onVariant={(id) => {
                  setAutoOn(false);
                  // Trocar de variante não é mensagem nova: não anima
                  // nem re-digita o texto que já existia.
                  seenMsgIdsRef.current?.add(id);
                  typeModeRef.current?.delete(id);
                  followScrollRef.current = Date.now();
                  simple.mutate(() => api.selectVariant({ chatId: chat.id, messageId: id }));
                }}
                onRegenerate={() => { setAutoOn(false); generate.mutate({ action: "regenerate", messageId: m.id }); }}
                onContinue={() => { setAutoOn(false); generate.mutate({ action: "continue", messageId: m.id }); }}
                onRetry={() => { setAutoOn(false); simple.mutate(async () => { await api.retryBridgeJob({ chatId: chat.id, messageId: m.id }); setNotice("De volta à fila — aguardando o Muse…"); }); }} />
            ))}
          </div>
        </div>

        {/* Estado discreto (altura reservada: nunca empurra a conversa) */}
        <div className="mx-auto flex h-6 shrink-0 items-center justify-between gap-3 px-1 text-xs text-[var(--dim)]"
          style={{ width: "var(--largura-topo)" }} role="status">
          <span className="truncate">{genError ? "" : statusText}</span>
          <span className="flex shrink-0 items-center gap-3">
            {draft !== "" && draftSaveState === "saved" && (
              <span title={`Rascunho deste chat salvo neste aparelho e no Space (${character.name} · ${chat.title}). Se desconectar, desligar ou a página atualizar, ele volta aqui ao reabrir o chat.`}>
                Rascunho salvo
              </span>
            )}
            {draft !== "" && draftSaveState === "failed" && (
              <span className="text-[var(--danger)]"
                title="O navegador não deixou salvar o rascunho neste aparelho. O texto continua na caixa, mas pode se perder se fechar.">
                Rascunho não salvo
              </span>
            )}
            {director && (
              <span className="font-semibold text-[var(--dim)]">
                Modo diretor ligado
              </span>
            )}
          </span>
        </div>
        {genError && (
          <p role="alert" className="mx-auto mb-1 shrink-0 rounded-lg bg-[rgba(31,31,31,0.92)] px-3 py-2 text-sm text-[var(--danger)]"
            style={{ width: "var(--largura-topo)" }}>{genError} Sua mensagem foi preservada.</p>
        )}

        {/* CAIXA DE DIGITAR */}
        <form className={`caixa-digitar ${director ? "modo-diretor-ativo" : ""}`}
          onSubmit={(e) => { e.preventDefault(); send(); }}>
          <div className="container-dialogo relative">
            <button type="button" data-menu-btn className="capsular" aria-label="Opções do chat"
              aria-expanded={composerMenu} title="Opções"
              onClick={() => setComposerMenu((v) => !v)}><Icon name="dotsV" /></button>
            {composerMenu && (
              <div className="menu-mensagem" role="menu" aria-label="Opções do chat"
                style={{ position: "absolute", bottom: "calc(100% + 8px)", left: 0, top: "auto" }}>
                <label>
                  <input type="checkbox" aria-label="Editar minha mensagem cria ramificação" checked={branchEdit} onChange={(e) => {
                    setBranchEdit(e.target.checked);
                    try { localStorage.setItem("rp-branch-edit", e.target.checked ? "1" : "0"); } catch { /* segue */ }
                  }} />
                  Editar minha mensagem cria ramificação
                </label>
                <button type="button" onClick={() => { setComposerMenu(false); setMemoryOpen(true); }}>
                  <Icon name="memory" /> Memória deste chat
                  {chat.memoryCounts.candidates > 0 ? ` (${chat.memoryCounts.candidates} p/ revisar)` : ""}
                </button>
                <button type="button" onClick={() => { setComposerMenu(false); setChatSettings(true); }}>
                  <Icon name="gear" /> Nomes, motor e imagem
                </button>
                <button type="button" onClick={() => { setComposerMenu(false); onOpenSettings(); }}>
                  <Icon name="chats" /> Modo de resposta / API
                </button>
                <button type="button" onClick={() => { setComposerMenu(false); onOpenBackup(); }}>
                  <Icon name="download" /> Backup
                </button>
              </div>
            )}
          </div>
          <div className="container-dialogo escrever">
            <textarea ref={draftRef} {...FIELDS.generate.text} aria-label={director ? "Mensagem para o diretor" : "Sua mensagem"}
              placeholder={director
                ? "Direção ao diretor: ordem executa em silêncio na cena; pergunta ele responde..."
                : "Digite algo para começar…"}
              title="Enter envia · Ctrl+Enter quebra linha · /c vira {char} e /u vira {user} (Enter ou Tab aceita a sugestão; ::/ch também)"
              aria-expanded={slash !== null}
              aria-controls={slash ? "slash-sugestoes" : undefined}
              aria-activedescendant={slash
                ? `slash-opcao-${slash.options[slash.selected] ?? slash.options[0]}` : undefined}
              value={draft}
              onChange={(e) => {
                const value = e.target.value;
                updateDraft(value);
                refreshSlash(value, e.target.selectionStart ?? value.length);
              }}
              onSelect={(e) => {
                refreshSlash(draft, e.currentTarget.selectionStart ?? draft.length);
              }}
              onBlur={() => {
                setSlash(null);
                if (draftValueRef.current) {
                  persistDraft(draftValueRef.current, directorRef.current,
                    { quiet: true, immediate: true });
                }
              }}
              onKeyDown={(e) => {
                // Composição IME: teclas confirmam o caractere, não agem.
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (slash) {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    const delta = e.key === "ArrowDown" ? 1 : -1;
                    setSlash((prev) => prev ? {
                      ...prev,
                      selected: (prev.selected + delta + prev.options.length)
                        % prev.options.length,
                    } : prev);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    slashDismissedRef.current = `${slash.start}:${slash.query}`;
                    setSlash(null);
                    return;
                  }
                  if ((e.key === "Enter" || e.key === "Tab")
                    && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                    // Enter e Tab aceitam a sugestão destacada, sem
                    // enviar e sem tirar o foco do campo (o Tab não
                    // pula para o próximo botão): o / some e entra
                    // {char} ou {user} no lugar. Sem sugestão visível,
                    // Tab continua navegando como sempre.
                    e.preventDefault();
                    const token = slash.options[slash.selected] ?? slash.options[0];
                    if (token) acceptSlash(token);
                    return;
                  }
                }
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
                  // Ctrl+Enter (e Shift+Enter): quebra linha no cursor.
                  const el = e.currentTarget;
                  const start = el.selectionStart ?? draft.length;
                  const end = el.selectionEnd ?? start;
                  setSlash(null);
                  updateDraft(draft.slice(0, start) + "\n" + draft.slice(end));
                  requestAnimationFrame(() => {
                    el.focus();
                    el.setSelectionRange(start + 1, start + 1);
                  });
                } else {
                  send();
                }
              }} />
            {slash && (
              <div className="slash-sugestoes" role="listbox" id="slash-sugestoes"
                aria-label="Sugestões de nome no RP">
                {slash.options.map((token, i) => (
                  <button key={token} type="button" role="option"
                    id={`slash-opcao-${token}`}
                    aria-selected={i === slash.selected}
                    aria-label={`Inserir {${token}} — ${token === "char"
                      ? (names.chars[0] ?? character.name) : names.user}`}
                    className={i === slash.selected ? "ativa" : ""}
                    onMouseDown={(e) => { e.preventDefault(); acceptSlash(token); }}
                    onMouseEnter={() => setSlash((prev) => prev
                      ? { ...prev, selected: i } : prev)}>
                    <span className="slash-token">{`{${token}}`}</span>
                    <span className="slash-nome">
                      {token === "char" ? (names.chars[0] ?? character.name) : names.user}
                    </span>
                    {i === slash.selected && <span className="slash-enter">Enter/Tab</span>}
                  </button>
                ))}
              </div>
            )}
            <div className="acoes-texto">
              <button type="button" className={director ? "ativo" : ""} aria-pressed={director}
                aria-label={director ? "Desligar modo diretor" : "Ligar modo diretor"}
                title={director ? "Modo diretor ligado — clique para desligar" : "Direção ao diretor (sem precisar de /): ordem executa na cena, pergunta ele responde"}
                onClick={toggleDirector}><Icon name="megaphone" /></button>
              <button type="button" className={autoOn ? "automatico-ativo" : ""}
                aria-pressed={autoOn}
                title={autoOn
                  ? "Modo automático ligado — clique para parar"
                  : `Modo automático: ${names.chars[0] ?? character.name} continua a cena sozinho, decidindo pela ficha dele, até você parar`}
                aria-label={autoOn ? "Desligar modo automático" : "Ligar modo automático"}
                onClick={toggleAuto}><Icon name="sparkles" /></button>
            </div>
          </div>
          <div className="container-dialogo">
            {chat.generating || generate.isPending ? (
              <button type="button" className="capsular enviar parar"
                aria-label={bridge ? "Parar e cancelar a resposta" : "Parar a geração"}
                title="Parar" onClick={stop}><Icon name="stop" /></button>
            ) : (
              <button type="submit" className="capsular enviar" disabled={!canSend}
                aria-label={director ? "Enviar para o diretor" : "Enviar mensagem"}
                title="Enviar (Enter) · Ctrl+Enter quebra linha"><Icon name="send" /></button>
            )}
            <button type="button" className="capsular"
              title={personas.length === 0
                ? "Criar sua persona — ficha do jogador guardada fora do chat"
                : chat.persona
                  ? `Sua persona neste chat: ${chat.persona.name} — trocar ou editar a ficha guardada`
                  : "Escolher a persona deste chat"}
              aria-label={personas.length === 0
                ? "Criar sua persona"
                : chat.persona
                  ? `Sua persona neste chat — ${chat.persona.name}`
                  : "Escolher a persona deste chat"}
              onClick={() => setPersonaOpen(true)}>
              <span className="flex h-full w-full items-center justify-center text-xl font-semibold text-white"
                style={{ background: "linear-gradient(160deg, #7c3aed, #2e1065)" }} aria-hidden="true">
                {personas.length === 0
                  ? "+"
                  : (chat.persona?.name ?? names.user).slice(0, 1).toUpperCase()}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* MENU DOS 3 PONTINHOS (um só, usado por todas as mensagens) */}
      {menuMsg && menuTarget && (
        <div className="menu-mensagem" role="menu" aria-label="Opções da mensagem"
          style={{ top: menuMsg.top, left: menuMsg.left }}>
          <button type="button" onClick={() => void copyMessage(menuTarget)}>
            <Icon name="copy" /> Copiar texto da mensagem
          </button>
          <button type="button"
            disabled={generate.isPending
              || menuTarget.status === "pending"
              || menuTarget.status === "streaming"
              || menuTarget.status === "error"}
            title={menuTarget.status === "pending" || menuTarget.status === "streaming"
              ? "Espere esta resposta terminar para ramificar a partir dela"
              : menuTarget.status === "error"
                ? "Mensagem com erro não ramifica"
                : `Criar ramificação a partir daqui — chat novo “${character.name} fork #${menuIndex}” com a conversa até esta mensagem; o original fica intacto`}
            onClick={() => {
              const target = menuTarget;
              setAutoOn(false);
              setMenuMsg(null);
              generate.mutate({ action: "branch", messageId: target.id });
            }}>
            <Icon name="branch" /> Criar ramificação
          </button>
          <button type="button" onClick={() => exportMessage(menuTarget, menuIndex)}>
            <Icon name="download" /> Exportar
          </button>
          <button type="button" title="Apagar esta mensagem de verdade"
            onClick={() => { setMenuMsg(null); setDeleteAfter(false); setConfirmDeleteMsg(menuTarget); }}>
            <Icon name="trash" /> Apagar mensagem
          </button>
        </div>
      )}

      {confirmDeleteMsg && (
        <Modal title="Apagar mensagem?" onClose={() => setConfirmDeleteMsg(null)}>
          <p className="mb-3 text-sm">
            Apagar de verdade, sem volta: ela some deste chat e do contexto
            que {names.chars[0] ?? character.name} recebe nas próximas
            respostas.
            {confirmDeleteMsg.siblingCount > 1
              ? ` Todas as ${confirmDeleteMsg.siblingCount} variantes desta mensagem são apagadas juntas, não só a escolhida no paginador.`
              : ""}
            {confirmDeleteMsg.groupId
              ? " Este turno é em dois cards (narrador + personagem): os dois cards são apagados juntos, com as variantes do turno."
              : ""}
            {" "}O que ela causou na memória deste chat também é
            desfeito — fato decorado/extraído de qualquer variante sai
            junto com a confirmação “Guardado: …”, e valor que ela tinha
            substituído volta a valer.
            {deleteAfter
              ? " As mensagens depois desta também são apagadas, com todas as variantes e a memória derivada delas."
              : " As outras mensagens ficam, na mesma ordem."}
            {chat.generating
              ? " A geração em andamento neste chat será interrompida."
              : ""}
          </p>
          <blockquote className="mb-4 max-h-32 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface2)] px-3 py-2 text-sm text-[var(--dim)]">
            {shownText(confirmDeleteMsg).slice(0, 280) || "(mensagem vazia)"}
            {shownText(confirmDeleteMsg).length > 280 ? "…" : ""}
          </blockquote>
          <label className="mb-4 flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" checked={deleteAfter}
              aria-label="Também apagar as mensagens depois desta"
              onChange={(e) => setDeleteAfter(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Também apagar as mensagens depois desta
              <span className="block text-xs text-[var(--dim)]">
                Apaga esta mensagem, todas as variantes dela e tudo que
                veio depois no caminho ativo, com a mesma limpeza de
                memória. Desmarcado, apaga só esta posição.
              </span>
            </span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn}
              onClick={() => setConfirmDeleteMsg(null)}>
              Cancelar
            </button>
            <button type="button" aria-label="Confirmar apagar mensagem"
              className="rounded-lg bg-[var(--danger)] px-3 py-1.5 text-sm font-semibold text-white"
              onClick={() => {
                const target = confirmDeleteMsg;
                setAutoOn(false);
                setConfirmDeleteMsg(null);
                if (editing === target.id) setEditing(null);
                simple.mutate(async () => {
                  const r = await api.deleteMessage({ chatId: chat.id, messageId: target.id, deleteAfter });
                  const extras = [
                    r.deletedMessages > 1
                      ? `${r.deletedMessages} mensagens apagadas no total` : "",
                    r.deletedMemories > 0
                      ? `${r.deletedMemories} registro(s) de memória dela removido(s)` : "",
                    r.deletedConfirmations > 0 ? "confirmação removida junto" : "",
                    r.restoredMemories > 0
                      ? `${r.restoredMemories} registro(s) anterior(es) restaurado(s)` : "",
                  ].filter(Boolean).join("; ");
                  setNotice(extras ? `Mensagem apagada (${extras}).` : "Mensagem apagada.");
                });
              }}>
              Apagar de verdade
            </button>
          </div>
        </Modal>
      )}

      {memoryOpen && (
        <MemoryPanel chat={chat} onClose={() => setMemoryOpen(false)}
          onChanged={onChanged} setNotice={setNotice} />
      )}
      {personaOpen && (
        <PersonaDialog chat={chat} personas={personas}
          onClose={() => setPersonaOpen(false)}
          onChanged={onChanged} setNotice={setNotice} />
      )}
      {chatSettings && (
        <ChatSettingsDialog chat={chat} chats={chats} names={names} branchEdit={branchEdit}
          settings={settings}
          onOpenChat={onOpenChat}
          onOpenMemory={() => { setChatSettings(false); setMemoryOpen(true); }}
          setBranchEdit={(v) => {
            setBranchEdit(v);
            try { localStorage.setItem("rp-branch-edit", v ? "1" : "0"); } catch { /* segue */ }
          }}
          onClose={() => setChatSettings(false)} onChanged={onChanged}
          onDeleted={() => { chatDeletedRef.current = true; onDeleted(); }}
          onOpenSettings={onOpenSettings} onOpenBackup={onOpenBackup} setNotice={setNotice}
          setError={setGenError} simple={simple} />
      )}
    </section>
  );
}

interface MessageBubbleProps {
  m: Msg; index: number; character: Character; names: ChatNames; modelLabel: string;
  surge: "suave" | "normal" | null; onSurgeEnd: () => void;
  typeMode: TypeMode; typingSecs: number | null; narratorStyle: NarratorStyle;
  busy: boolean; bridge: boolean; branchEdit: boolean; isLastAssistant: boolean;
  isLastMessage: boolean; pairFirst: boolean;
  editing: boolean; editText: string; setEditText: (s: string) => void;
  onEdit: () => void; onCancelEdit: () => void; onSaveEdit: () => void;
  onMenu: (el: HTMLElement) => void; onVariant: (id: string) => void;
  onRegenerate: () => void; onContinue: () => void; onRetry: () => void;
}
function MessageBubbleInner({ m, index, character, names, modelLabel, busy, bridge, branchEdit,
  surge, onSurgeEnd, typeMode, typingSecs, narratorStyle,
  isLastAssistant, isLastMessage, pairFirst, editing, editText, setEditText, onEdit, onCancelEdit, onSaveEdit,
  onMenu, onVariant, onRegenerate, onContinue, onRetry }: MessageBubbleProps) {
  const mine = m.role === "user";
  const agent = m.kind === "agent";
  const narratorKind = m.kind === "narrator";
  const charName = names.chars[0] ?? character.name;
  const displayName = agent
    ? (mine ? `${names.user} → Diretor` : "Diretor")
    : mine ? names.user : charName;
  const editRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!editing) return;
    const el = editRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
    el.focus({ preventScroll: true });
  }, [editing]);
  // Paginador em todo ponto de ramificação (mensagem com variantes) e
  // na última resposta do bot mesmo 1/1, pois o › gera uma variante
  // nova. É ele que troca entre a ramificação nova e a conversa
  // original guardada, em qualquer altura do chat.
  // Turno em dois cards: paginador só no último card do par (ele
  // troca o turno inteiro); o primeiro card não duplica o controle.
  const showPaginator = !pairFirst
    && (m.siblingCount > 1 || (isLastMessage && isLastAssistant));
  const nextIsGenerate = !m.nextSiblingId && isLastAssistant;
  const canRetry = !mine && bridge
    && (m.status === "error" || m.jobStatus === "cancelled" || m.jobStatus === "superseded");
  // Direção pura: mostra só o texto, sem a barra.
  const agentShown = agent && mine
    ? splitUserSegments(m.text).filter((s) => s.kind === "agent").map((s) => s.text).join("\n")
    : m.text;
  // Digitação só na exibição da resposta do personagem/diretor que
  // surge durante o uso; confirmação de memória aparece direto.
  const isConfirmation = !mine && agent
    && /^(Guardado|Corrigido|Esquecido):/.test(m.text.trim());
  // Nomes resolvidos antes de digitar, para {char} não aparecer cru
  // letra a letra; o texto gravado continua com os placeholders.
  const typewriter = useTypewriter(
    resolvePlaceholders(agent ? agentShown : m.text, names),
    mine || isConfirmation ? "off" : typeMode, typingSecs, m.status);
  const statusSuffix = m.status === "pending" && !typewriter.typing ? " · na fila"
    : m.status === "streaming" || typewriter.typing
      ? (m.text.trim() ? " · digitando…" : " · preparando…")
    : m.status === "interrupted" ? " · interrompida"
    : m.status === "error" ? " · falhou" : "";
  // Durante o streaming/digitação, formatação provisória só na
  // exibição (*ação cortada, (( aberto, pedaço de marcador no fim) —
  // o texto gravado continua sendo só os trechos reais.
  const provisional = m.status === "streaming" || typewriter.typing;
  const shownText = provisional ? provisionalStreamingText(typewriter.shown) : typewriter.shown;
  const shownAgent = shownText;

  const editBar = (
    <div className="barra-edicao">
      <button type="button" className="cancelar" onClick={onCancelEdit}>Cancelar</button>
      <button type="button" className="salvar" disabled={!editText.trim() || busy} onClick={onSaveEdit}>Salvar</button>
    </div>
  );

  const editForm = (
    <div className="mensagem-edicao">
      <p className="pt-1 text-xs text-[var(--dim)]">
        {!mine
          ? "Salvar edita esta mensagem no lugar."
          : branchEdit
            ? "Salvar cria uma ramificação nova e regenera a resposta seguinte; a original continua guardada."
            : "Salvar edita aqui mesmo e regenera a resposta seguinte."}
      </p>
      {editBar}
      <textarea ref={editRef} {...FIELDS.generate.text} aria-label="Editar mensagem"
        value={editText} onChange={(e) => setEditText(e.target.value)} />
      {editBar}
    </div>
  );
  // Paginador de variantes/ramificações: ‹ › troca o caminho inteiro a
  // partir desta mensagem; › na última variante da última resposta gera
  // uma nova (é o regenerar escondido, sem botão separado).
  const paginator = showPaginator && !editing ? (
    <div className="paginacao" aria-label="Variantes desta mensagem">
      <button type="button" aria-label="Variante anterior" title="Variante anterior"
        disabled={!m.prevSiblingId || busy}
        onClick={() => m.prevSiblingId && onVariant(m.prevSiblingId)}>‹</button>
      <span aria-label={`Variante ${m.siblingIndex + 1} de ${m.siblingCount}`}>
        {m.siblingIndex + 1}/{m.siblingCount}
      </span>
      <button type="button"
        aria-label={nextIsGenerate ? "Gerar nova variante" : "Próxima variante"}
        title={nextIsGenerate ? "Gerar nova variante" : "Próxima variante"}
        disabled={busy || (!m.nextSiblingId && !nextIsGenerate)}
        onClick={() => {
          if (m.nextSiblingId) onVariant(m.nextSiblingId);
          else if (nextIsGenerate) onRegenerate();
        }}>›</button>
    </div>
  ) : null;

  // Balões discretos: direção do dono (registro fora de cena, sem retrato
  // grande), confirmação de memória e narrador sem nome e sem foto.
  // Ordem não ganha resposta do diretor: quem aparece é a cena
  // executando.
  // Narração sem dono (kind=narrator, pedida ao diretor pelos dois
  // lados) é balão discreto DESDE A FILA: pending/streaming/digitação
  // incluídos, sem foto do personagem piscando nem troca de dono no
  // meio — o dono já está decidido antes do primeiro trecho.
  // Já o bloco de narrador sozinho numa resposta normal só vira balão
  // discreto com a resposta FINAL: durante a geração/digitação o
  // primeiro trecho costuma ser só narrador e a fala vem depois —
  // trocar de balão no meio fazia a foto sumir e voltar. Em andamento,
  // resposta normal é sempre a mensagem dele, foto estável.
  const discreet = mine && agent ? "direcao"
    : !mine && agent && /^(Guardado|Corrigido|Esquecido):/.test(m.text.trim()) ? "confirmacao"
    : narratorKind ? "narrador"
    : !mine && !agent && isNarratorOnly(m.text)
      && m.status !== "pending" && m.status !== "streaming" && !typewriter.typing
      ? "narrador"
    : null;
  if (discreet) {
    return (
      <article data-msg-id={m.id}
        onAnimationEnd={(e) => { if (e.target === e.currentTarget) onSurgeEnd(); }}
        className={`mensagem-discreta mensagem-${discreet}${surge ? ` surge-${surge}` : ""}`}
        style={showPaginator ? { paddingBottom: 34 } : undefined}
        aria-label={discreet === "direcao" ? "Sua direção ao diretor, fora de cena"
          : discreet === "confirmacao" ? "Confirmação de memória" : "Narração"}>
        <div className="discreta-cabecalho">
          {discreet !== "narrador" && (
            <span className="discreta-rotulo">
              {discreet === "direcao" ? "/ direção · fora de cena" : "✓ memória"}
            </span>
          )}
          <span className="numero">#{index}</span>
          <span className="data">{formatDateTime(m.createdAt)}{statusSuffix}</span>
          <span className="mensagem-opcoes">
            <button type="button" aria-label={`Editar mensagem #${index}`} title="Editar"
              disabled={busy} onClick={onEdit}><Icon name="edit" /></button>
            {discreet === "narrador" && isLastAssistant && (
              <button type="button" aria-label="Continuar esta narração em card novo" title="Continuar em card novo"
                disabled={busy} onClick={onContinue}><Icon name="continue" /></button>
            )}
            <button type="button" data-menu-btn aria-label={`Mais opções da mensagem #${index}`}
              title="Mais opções" onClick={(e) => onMenu(e.currentTarget)}><Icon name="dots" /></button>
          </span>
        </div>
        {m.status === "error" && m.bridgeError && (
          <p role="alert" className="mt-1 text-sm text-[var(--danger)]">
            O Muse não conseguiu responder: {m.bridgeError}
          </p>
        )}
        {editing ? editForm : (
          <div className="discreta-texto">
            {discreet === "narrador"
              ? <RpText text={splitNarrator(shownText).map((x) => x.text).join("\n\n") || "…"}
                  color={character.color} names={names} />
              : <RpText text={discreet === "direcao" ? agentShown : shownText}
                  color="#ff7a1a" names={names} />}
          </div>
        )}
        {canRetry && !editing && (
          <button type="button" disabled={busy} onClick={onRetry}
            className="mt-1 min-h-6 text-xs font-semibold text-[var(--diretor)] underline">
            Tentar de novo
          </button>
        )}
        {paginator}
      </article>
    );
  }

  return (
    <article data-msg-id={m.id}
      onAnimationEnd={(e) => { if (e.target === e.currentTarget) onSurgeEnd(); }}
      className={`mensagem ${mine ? "mensagem-player" : ""} ${agent ? "mensagem-diretor" : ""}${surge ? ` surge-${surge}` : ""}`}
      style={showPaginator ? { paddingBottom: 34 } : undefined}
      aria-label={agent ? (mine ? "Sua mensagem para o diretor" : "Resposta do diretor")
        : mine ? "Sua mensagem" : `Mensagem de ${charName}`}>
      {agent && !mine ? <AgentPortrait />
        : mine ? <PlayerPortrait name={names.user} />
        : <CharacterMedia character={character} variant="portrait" />}

      <div className="mensagem-cabecalho">
        <div className="mensagem-info">
          <span className="nome" style={!mine && !agent ? { color: character.color } : undefined}>{displayName}</span>
          <span className="numero">#{index}</span>
          <span className="data">{formatDateTime(m.createdAt)}</span>
          {!mine && <span className="modelo">{agent ? "fora de cena" : modelLabel}</span>}
          {statusSuffix && <span className="data">{statusSuffix}</span>}
        </div>
        <div className="mensagem-opcoes">
          <button type="button" aria-label={`Editar mensagem #${index}`} title="Editar"
            disabled={busy} onClick={onEdit}><Icon name="edit" /></button>
          {isLastAssistant && (
            <button type="button" aria-label="Continuar esta resposta em card novo" title="Continuar em card novo"
              disabled={busy} onClick={onContinue}><Icon name="continue" /></button>
          )}
          <button type="button" data-menu-btn aria-label={`Mais opções da mensagem #${index}`}
            title="Mais opções" onClick={(e) => onMenu(e.currentTarget)}><Icon name="dots" /></button>
        </div>
      </div>

      {m.status === "error" && m.bridgeError && (
        <p role="alert" className="mx-2.5 mt-2 text-sm text-[var(--danger)]">
          O Muse não conseguiu responder: {m.bridgeError}
        </p>
      )}

      {editing ? editForm : (
        <div className="mensagem-texto">
          {mine && !agent
            ? <SegmentedText text={m.text} color={character.color} names={names}
                narratorStyle={narratorStyle} />
            : agent
              ? <RpText text={shownAgent || (m.status === "streaming" || m.status === "pending" ? "…" : "")}
                  color="#ff7a1a" names={names} />
              : <SceneText text={shownText || (m.status === "streaming" || m.status === "pending" ? "…" : "")}
                  color={character.color} names={names} narratorStyle={narratorStyle} />}
        </div>
      )}

      {canRetry && !editing && (
        <button type="button" disabled={busy} onClick={onRetry}
          className="absolute bottom-1 left-2.5 min-h-6 text-xs font-semibold text-[var(--diretor)] underline">
          Tentar de novo
        </button>
      )}

      {paginator}
    </article>
  );
}
// Card memoizado por VALOR (não por identidade): digitar no campo e o
// polling da geração re-renderizam o ChatPane, mas os cards que não
// mudaram não re-renderizam nem re-tokenizam o texto — era isso que
// fazia o campo travar/perder tecla durante a geração em chat longo.
// Callbacks são ignorados na comparação: eles fecham sobre a mesma
// mensagem (id/texto/status iguais = mesmo comportamento) e sobre
// estado estável do pai; editText só conta no card em edição.
const MessageBubble = memo(MessageBubbleInner, (a, b) =>
  a.index === b.index && a.modelLabel === b.modelLabel
  && a.surge === b.surge && a.typeMode === b.typeMode
  && a.typingSecs === b.typingSecs && a.narratorStyle === b.narratorStyle
  && a.busy === b.busy && a.bridge === b.bridge && a.branchEdit === b.branchEdit
  && a.isLastAssistant === b.isLastAssistant && a.isLastMessage === b.isLastMessage
  && a.pairFirst === b.pairFirst && a.editing === b.editing
  && (!a.editing || a.editText === b.editText)
  && a.names.user === b.names.user
  && a.names.chars.join("\0") === b.names.chars.join("\0")
  && a.character.id === b.character.id && a.character.name === b.character.name
  && a.character.color === b.character.color
  && a.character.mediaUrl === b.character.mediaUrl
  && a.character.mediaKind === b.character.mediaKind
  && a.character.posterUrl === b.character.posterUrl
  && a.character.customMedia === b.character.customMedia
  && a.character.bundledMedia === b.character.bundledMedia
  && a.m.id === b.m.id && a.m.role === b.m.role && a.m.kind === b.m.kind
  && a.m.text === b.m.text && a.m.status === b.m.status
  && a.m.createdAt === b.m.createdAt
  && a.m.siblingIndex === b.m.siblingIndex && a.m.siblingCount === b.m.siblingCount
  && a.m.prevSiblingId === b.m.prevSiblingId && a.m.nextSiblingId === b.m.nextSiblingId
  && a.m.groupId === b.m.groupId && a.m.jobStatus === b.m.jobStatus
  && a.m.bridgeError === b.m.bridgeError);

// Biblioteca de personas do jogador: fichas guardadas fora do chat
// (apagar um chat não limpa a ficha), abertas pelo botão ao lado do
// enviar ou pelo Criar → Persona da barra lateral. Sem nenhuma ficha,
// o estado vazio mostra o botão de + para criar a primeira. Campos do
// dono: nome, persona, aparência, gosta, não gosta e extra/especial —
// rótulos neutros, servindo solo e grupo. Com chat aberto, dá para
// escolher qual persona vale nele e trocar depois; editar a ficha
// guardada vale para os chats que usam ela, sem apagar chat nenhum.
function PersonaDialog({ chat, personas, onClose, onChanged, setNotice }: {
  chat: ChatView | null; personas: Persona[];
  onClose: () => void; onChanged: () => void; setNotice: (s: string) => void;
}) {
  // editing: null = lista; "new" = criando; senão o id da ficha editada.
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "", persona: "", appearance: "", likes: "", dislikes: "", extra: "",
  });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [localError, setLocalError] = useState("");
  const currentId = chat?.personaId ?? null;

  const startNew = () => {
    setForm({ name: "", persona: "", appearance: "", likes: "", dislikes: "", extra: "" });
    setLocalError("");
    setEditing("new");
  };
  const startEdit = (p: Persona) => {
    setForm({
      name: p.name, persona: p.persona, appearance: p.appearance,
      likes: p.likes, dislikes: p.dislikes, extra: p.extra,
    });
    setLocalError("");
    setEditing(p.id);
  };
  const save = async () => {
    if (!form.name.trim()) {
      setLocalError("O nome da persona não pode ficar vazio.");
      return;
    }
    setSaving(true);
    setLocalError("");
    try {
      const creating = editing === "new";
      await api.savePersonaCard({
        ...(creating ? {} : { id: editing ?? undefined }),
        // Ficha nova criada de dentro de um chat já entra valendo nele.
        ...(creating && chat ? { chatId: chat.id } : {}),
        name: form.name.trim(), persona: form.persona.trim(),
        appearance: form.appearance.trim(), likes: form.likes.trim(),
        dislikes: form.dislikes.trim(), extra: form.extra.trim(),
      });
      setNotice(creating
        ? (chat
          ? `Persona “${form.name.trim()}” criada e valendo neste chat — guardada fora dele, apagar o chat não limpa a ficha.`
          : `Persona “${form.name.trim()}” criada e guardada na biblioteca.`)
        : `Persona “${form.name.trim()}” salva — vale nas próximas respostas dos chats que usam ela.`);
      onChanged();
      setEditing(null);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Falha ao salvar a persona.");
    } finally {
      setSaving(false);
    }
  };
  const choose = async (persona: Persona | null) => {
    if (!chat) return;
    setBusyId(persona?.id ?? "none");
    setLocalError("");
    try {
      await api.setChatPersona({ chatId: chat.id, personaId: persona?.id ?? null });
      setNotice(persona
        ? `Persona “${persona.name}” valendo neste chat.`
        : "Este chat ficou sem persona.");
      onChanged();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Falha ao escolher a persona.");
    } finally {
      setBusyId(null);
    }
  };
  const remove = async (persona: Persona) => {
    setBusyId(persona.id);
    setLocalError("");
    try {
      await api.deletePersonaCard({ id: persona.id });
      setNotice(`Persona “${persona.name}” apagada da biblioteca. Chats que usavam ela ficaram sem persona, sem apagar mensagem nenhuma.`);
      setConfirmDeleteId(null);
      onChanged();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "Falha ao apagar a persona.");
    } finally {
      setBusyId(null);
    }
  };

  if (editing !== null) {
    const creating = editing === "new";
    const field = (
      key: keyof typeof form, label: string, rows: number, placeholder: string,
    ) => (
      <>
        <label className="mb-1 block text-sm font-semibold" htmlFor={`persona-${key}`}>
          {label}
        </label>
        <textarea {...FIELDS.savePersonaCard[key]} id={`persona-${key}`}
          aria-label={label} className={`${inputCls} mb-3`} rows={rows}
          placeholder={placeholder}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      </>
    );
    return (
      <Modal title={creating ? "Nova persona" : `Editar persona — ${form.name || "ficha guardada"}`}
        onClose={onClose}>
        <p className="mb-3 text-xs text-[var(--dim)]">
          Ficha do jogador guardada fora dos chats: apagar um chat não limpa
          a persona. Quem está na cena recebe estes campos nas respostas dos
          chats que usam ela; campo vazio não entra.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className="mb-1 block text-sm font-semibold" htmlFor="persona-name">
            Nome
          </label>
          <input {...FIELDS.savePersonaCard.name} id="persona-name"
            aria-label="Nome da persona" className={`${inputCls} mb-3`}
            placeholder="Como esta persona se chama na história"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
          {field("persona", "Persona", 3,
            "Quem é esta persona: jeito, papel na história, manias…")}
          {field("appearance", "Aparência", 3,
            "Como esta persona é por fora: altura, cabelo, roupa, marcas…")}
          {field("likes", "Gosta", 2,
            "O que esta persona gosta, na cena e fora dela…")}
          {field("dislikes", "Não gosta", 2,
            "O que esta persona não gosta, não quer ou não aceita…")}
          {field("extra", "Extra/especial", 2,
            "Qualquer outra coisa que quem está na cena deva saber…")}
          {localError && <p role="alert" className="mb-2 text-sm text-[var(--danger)]">{localError}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={btnPrimary} disabled={saving}>
              {saving ? "Salvando…" : creating ? "Criar persona" : "Salvar persona"}
            </button>
            <button type="button" className={btn} disabled={saving}
              onClick={() => setEditing(null)}>Voltar</button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal title="Suas personas" onClose={onClose}>
      <p className="mb-3 text-xs text-[var(--dim)]">
        Fichas do jogador guardadas fora dos chats — apagar um chat não
        limpa a persona.
        {chat
          ? " Escolha qual persona vale neste chat; dá para trocar depois."
          : " Ao criar um chat novo com mais de uma ficha, você escolhe qual persona usar."}
      </p>
      {personas.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-sm text-[var(--dim)]">
            Nenhuma persona guardada ainda.
          </p>
          <button type="button" aria-label="Criar persona" title="Criar persona"
            className="flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-3xl font-semibold text-[var(--text)]"
            onClick={startNew}>
            <span className="[&_svg]:h-8 [&_svg]:w-8"><Icon name="plus" /></span>
          </button>
          <button type="button" className={btnPrimary} onClick={startNew}>
            Criar persona
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {personas.map((p) => {
              const active = chat !== null && p.id === currentId;
              const summary = [p.persona, p.appearance].filter(Boolean).join(" · ");
              return (
                <div key={p.id}
                  className="rounded-[10px] border border-[var(--border)] bg-[var(--painel)] px-3 py-2.5"
                  style={active ? { borderColor: "var(--selecao)" } : undefined}>
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-base font-semibold text-white"
                      style={{ background: "linear-gradient(160deg, #7c3aed, #2e1065)" }}
                      aria-hidden="true">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">
                        {p.name}
                        {active ? <span className="ml-2 text-xs font-normal text-[var(--dim)]">neste chat</span> : null}
                      </span>
                      {summary && (
                        <span className="block truncate text-xs text-[var(--dim)]">{summary}</span>
                      )}
                    </span>
                  </div>
                  {confirmDeleteId === p.id ? (
                    <div className="mt-2">
                      <p className="mb-2 text-sm">
                        Apagar a persona “{p.name}” da biblioteca? Chats que
                        usam ela ficam sem persona, sem apagar mensagem nenhuma.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={busyId === p.id}
                          className="rounded-lg bg-[var(--danger)] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
                          onClick={() => void remove(p)}>
                          {busyId === p.id ? "Apagando…" : "Confirmar exclusão"}
                        </button>
                        <button type="button" className={btn} disabled={busyId === p.id}
                          onClick={() => setConfirmDeleteId(null)}>Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {chat && !active && (
                        <button type="button" className={btnPrimary} disabled={busyId !== null}
                          aria-label={`Usar a persona ${p.name} neste chat`}
                          onClick={() => void choose(p)}>
                          {busyId === p.id ? "Escolhendo…" : "Usar neste chat"}
                        </button>
                      )}
                      <button type="button" className={btn} disabled={busyId !== null}
                        aria-label={`Editar a persona ${p.name}`}
                        onClick={() => startEdit(p)}>
                        Editar
                      </button>
                      <button type="button" className={btn} disabled={busyId !== null}
                        aria-label={`Apagar a persona ${p.name}`}
                        onClick={() => setConfirmDeleteId(p.id)}>
                        Apagar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={btnPrimary} onClick={startNew}>
              <span className="inline-flex items-center gap-1.5">
                <span className="[&_svg]:h-4 [&_svg]:w-4"><Icon name="plus" /></span>
                Nova persona
              </span>
            </button>
            {chat && currentId && (
              <button type="button" className={btn} disabled={busyId !== null}
                onClick={() => void choose(null)}>
                {busyId === "none" ? "Tirando…" : "Sem persona neste chat"}
              </button>
            )}
            <button type="button" className={btn} onClick={onClose}>Fechar</button>
          </div>
        </>
      )}
      {localError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{localError}</p>}
    </Modal>
  );
}

// Escolha da persona ao criar um chat novo (só aparece com mais de uma
// ficha na biblioteca; com uma só, ela entra sem fricção).
function PersonaPickDialog({ personas, characterName, onPick, onCancel }: {
  personas: Persona[]; characterName: string;
  onPick: (personaId: string | null) => void; onCancel: () => void;
}) {
  return (
    <Modal title="Escolha a persona" onClose={onCancel}>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Qual persona você vai usar no chat novo com {characterName}?
      </p>
      <div className="flex flex-col gap-2">
        {personas.map((p) => {
          const summary = [p.persona, p.appearance].filter(Boolean).join(" · ");
          return (
            <button key={p.id} type="button"
              aria-label={`Usar a persona ${p.name} no chat novo`}
              className="flex items-center gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--painel)] px-3 py-2.5 text-left"
              onClick={() => onPick(p.id)}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-base font-semibold text-white"
                style={{ background: "linear-gradient(160deg, #7c3aed, #2e1065)" }}
                aria-hidden="true">
                {p.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                {summary && (
                  <span className="block truncate text-xs text-[var(--dim)]">{summary}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={() => onPick(null)}>
          Criar sem persona
        </button>
        <button type="button" className={btn} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </Modal>
  );
}

function ChatSettingsDialog({ chat, chats, names, branchEdit, setBranchEdit, onClose, onChanged,
  onDeleted, onOpenSettings, onOpenBackup, onOpenMemory, setNotice, setError, simple, onOpenChat,
  settings }: {
  chat: ChatView; chats: State["chats"]; names: ChatNames;
  settings: State["settings"] | null;
  branchEdit: boolean; setBranchEdit: (v: boolean) => void;
  onOpenChat: (id: string) => void;
  onOpenMemory: () => void;
  onClose: () => void; onChanged: () => void; onDeleted: () => void;
  onOpenSettings: () => void; onOpenBackup: () => void;
  setNotice: (s: string) => void; setError: (s: string) => void;
  simple: { mutate: (fn: () => Promise<unknown>) => void };
}) {
  const character = chat.character;
  const [userName, setUserName] = useState(chat.userName);
  const [participantNames, setParticipantNames] = useState<string[]>(chat.participants.map((p) => p.name));
  const [title, setTitle] = useState(chat.title);
  // Comprimento deste chat: estado local para a escolha aparecer na
  // hora (select controlado direto do polling voltava sozinho e
  // parecia travado). "" = herdando do personagem/padrão do Space.
  const [replyStyleChoice, setReplyStyleChoice] = useState<string>(chat.chatReplyStyle ?? "");
  const [replyStyleSaving, setReplyStyleSaving] = useState(false);
  useEffect(() => {
    if (!replyStyleSaving) setReplyStyleChoice(chat.chatReplyStyle ?? "");
  }, [chat.id, chat.chatReplyStyle, replyStyleSaving]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localError, setLocalError] = useState("");
  const [worldForm, setWorldForm] = useState({
    local: chat.world.local.value ?? "",
    time: chat.world.time.value ?? "",
    specialRules: chat.world.specialRules.value ?? "",
    publicFacts: chat.world.publicFacts.join("\n"),
    pending: chat.world.pending.join("\n"),
  });
  const [forkMode, setForkMode] = useState<"solo" | "clone" | "transplant" | "visitor">(
    chat.importMode === "solo" ? "transplant" : "solo");
  const [forkHost, setForkHost] = useState("");

  const onMediaFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { dataBase64 } = await fileToBase64(file);
      await api.setMedia({ characterId: character.id, dataBase64 });
      setNotice("Imagem trocada.");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha no upload da imagem.");
    }
  };

  return (
    <Modal title="Configurações do chat" onClose={onClose}>
      {/* Nomes no RP: só o nome do play é editável; tag + nome do sistema
          ficam em cinza apagado, somente leitura. */}
      <h3 className="mb-1 text-sm font-bold">Nomes no RP</h3>
      <p className="mb-3 text-xs text-[var(--dim)]">
        Renomear vale só para o play, neste chat — não muda o nome real no sistema.
      </p>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!userName.trim() || participantNames.some((n) => !n.trim())) {
          setLocalError("Nenhum nome pode ficar vazio.");
          return;
        }
        simple.mutate(() => api.patchChat({
          chatId: chat.id, userName: userName.trim(),
          participantNames: participantNames.map((n) => n.trim()),
        }));
        setNotice("Nomes atualizados neste chat.");
        onClose();
      }}>
        <div className="mb-2 flex items-center gap-3">
          <span className="w-36 shrink-0 text-sm text-[var(--dim)] opacity-70">{"{user}"} · você</span>
          <input {...FIELDS.patchChat.userName} aria-label="Seu nome no RP" className={inputCls}
            value={userName} onChange={(e) => setUserName(e.target.value)} />
        </div>
        {chat.participants.map((p, i) => (
          <div key={p.characterId} className="mb-2 flex items-center gap-3">
            <span className="w-36 shrink-0 truncate text-sm text-[var(--dim)] opacity-70"
              title={`{char${i === 0 ? "" : i + 1}} · ${p.systemName}`}>
              {"{char"}{i === 0 ? "" : i + 1}{"}"} · {p.systemName}
            </span>
            <input {...FIELDS.patchChat.participantNames} className={inputCls}
              aria-label={`Nome no RP de ${p.systemName}`}
              value={participantNames[i] ?? ""}
              onChange={(e) => setParticipantNames((prev) => prev.map((n, j) => (j === i ? e.target.value : n)))} />
          </div>
        ))}
        {localError && <p role="alert" className="mb-2 text-sm text-[var(--danger)]">{localError}</p>}
        <button type="submit" className={btnPrimary}>Salvar nomes</button>
      </form>

      <hr className="my-4 border-[var(--border)]" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" aria-label="Editar minha mensagem cria ramificação" checked={branchEdit} onChange={(e) => setBranchEdit(e.target.checked)} />
        Editar minha mensagem cria ramificação
      </label>
      <p className="mb-3 mt-1 text-xs text-[var(--dim)]">
        Desligado: editar corrige no mesmo caminho e regenera a resposta seguinte.
      </p>

      {settings && <MsgAnimSetting settings={settings} onSaved={onChanged} />}

      <label className="mb-1 block text-sm" htmlFor="chat-engine">Motor deste chat</label>
      <select id="chat-engine" aria-label="Motor de resposta deste chat" className={`${inputCls} mb-1`}
        value={chat.engine ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          simple.mutate(() => api.patchChat({
            chatId: chat.id,
            engine: v === "" ? null : (v as "bridge" | "demo" | "api"),
          }));
        }}>
        <option value="">Padrão global</option>
        <option value="bridge">Muse (ponte)</option>
        <option value="demo">Demonstração</option>
        <option value="api">API externa</option>
      </select>
      <p className="mb-3 text-xs text-[var(--dim)]">Respondendo agora: {chat.modelLabel}. Sem troca silenciosa de motor.</p>

      <label className="mb-1 block text-sm" htmlFor="reply-style">Comprimento das respostas neste chat</label>
      <select id="reply-style" aria-label="Comprimento das respostas neste chat" className={`${inputCls} mb-1`}
        value={replyStyleChoice} disabled={replyStyleSaving}
        onChange={(e) => {
          const v = e.target.value;
          const previous = replyStyleChoice;
          setReplyStyleChoice(v);
          setReplyStyleSaving(true);
          void (async () => {
            try {
              await api.patchChat({
                chatId: chat.id,
                replyStyle: v === "" ? null
                  : (v as "padrao" | "ficha" | "curto" | "longo"),
              });
              setNotice(v === ""
                ? "Comprimento deste chat voltou a herdar do personagem/padrão."
                : "Comprimento salvo neste chat — vale já na próxima resposta.");
              onChanged();
            } catch (err) {
              setReplyStyleChoice(previous);
              setError(err instanceof Error ? err.message : "Falha ao salvar o comprimento.");
            } finally {
              setReplyStyleSaving(false);
            }
          })();
        }}>
        <option value="">Herdar do personagem/padrão do Space</option>
        <option value="padrao">Padrão do Space — 4 a 7 parágrafos</option>
        <option value="ficha">Como a ficha/diretor pedirem</option>
        <option value="curto">Curto — 1 a 3 parágrafos</option>
        <option value="longo">Longo — 6 a 10 parágrafos</option>
      </select>
      <p className="mb-3 text-xs text-[var(--dim)]">
        {replyStyleSaving ? "Salvando…" : "Vale só neste chat, já na próxima resposta; padrão global, outros chats e a ficha do personagem não são alterados."}
      </p>

      <h3 className="mb-1 text-sm font-bold">Modo e mundo deste chat</h3>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Modo fixo: <strong>{MODE_LABEL[chat.importMode]}</strong>. Mudar de modo é
        forkar para um chat novo; este continua como está. Arquivo mestre neste
        chat: v{chat.masterVersion}
        {chat.currentMasterVersion > chat.masterVersion
          ? ` (atual: v${chat.currentMasterVersion} — obrigatórias novas já valem, as outras esperam você atualizar)`
          : " (atual)"}.
      </p>
      {chat.currentMasterVersion > chat.masterVersion && (
        <button type="button" className={`${btn} mb-3`}
          onClick={() => simple.mutate(async () => {
            const r = await api.updateChatMaster({ chatId: chat.id });
            setNotice(`Arquivo mestre atualizado para a v${r.version} neste chat.`);
          })}>
          Atualizar arquivo mestre neste chat
        </button>
      )}
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm" htmlFor="world-local">
            Local atual {chat.world.local.value ? "" : "(não definido)"}
          </label>
          <input {...FIELDS.updateWorld.local} id="world-local" aria-label="Local atual do mundo" className={inputCls}
            placeholder="Não definido" value={worldForm.local}
            onChange={(e) => setWorldForm({ ...worldForm, local: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="world-time">
            Hora/tempo {chat.world.time.value ? "" : "(não definido)"}
          </label>
          <input {...FIELDS.updateWorld.time} id="world-time" aria-label="Hora atual do mundo" className={inputCls}
            placeholder="Não definido" value={worldForm.time}
            onChange={(e) => setWorldForm({ ...worldForm, time: e.target.value })} />
        </div>
      </div>
      <label className="mb-1 block text-sm" htmlFor="world-rules">Regras especiais deste mundo</label>
      <textarea {...FIELDS.updateWorld.specialRules} id="world-rules" aria-label="Regras especiais do mundo"
        className={`${inputCls} mb-2`} rows={2} placeholder="Não definido"
        value={worldForm.specialRules}
        onChange={(e) => setWorldForm({ ...worldForm, specialRules: e.target.value })} />
      <div className="mb-2 grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm" htmlFor="world-facts">Fatos públicos (um por linha)</label>
          <textarea id="world-facts" aria-label="Fatos públicos do mundo"
            className={inputCls} rows={2} value={worldForm.publicFacts}
            onChange={(e) => setWorldForm({ ...worldForm, publicFacts: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="world-pending">Pendências do mundo (uma por linha)</label>
          <textarea id="world-pending" aria-label="Pendências do mundo"
            className={inputCls} rows={2} value={worldForm.pending}
            onChange={(e) => setWorldForm({ ...worldForm, pending: e.target.value })} />
        </div>
      </div>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Campo vazio = não definido explícito: o personagem pode estranhar e
        perguntar, mas não fixa fato do mundo sozinho nem preenche com a origem.
        Origem dos campos: local {chat.world.local.origin}, hora {chat.world.time.origin},
        regras {chat.world.specialRules.origin}.
      </p>
      <button type="button" className={`${btn} mb-3`}
        onClick={() => simple.mutate(async () => {
          await api.updateWorld({
            chatId: chat.id,
            local: worldForm.local.trim() || null,
            time: worldForm.time.trim() || null,
            specialRules: worldForm.specialRules.trim() || null,
            publicFacts: worldForm.publicFacts.split("\n").map((x) => x.trim()).filter(Boolean),
            pending: worldForm.pending.split("\n").map((x) => x.trim()).filter(Boolean),
          });
          setNotice("Estado do mundo atualizado neste chat.");
        })}>
        Salvar estado do mundo
      </button>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="text-sm" htmlFor="fork-mode">Forkar para o modo</label>
        <select id="fork-mode" aria-label="Modo do fork" className={`${inputCls} w-auto`}
          value={forkMode} onChange={(e) => setForkMode(e.target.value as typeof forkMode)}>
          {Object.entries(MODE_LABEL).filter(([value]) => value !== chat.importMode)
            .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {forkMode === "visitor" && (
          <select aria-label="Chat anfitrião do fork" className={`${inputCls} w-auto`}
            value={forkHost} onChange={(e) => setForkHost(e.target.value)}>
            <option value="">Mundo anfitrião…</option>
            {chats.filter((c) => c.id !== chat.id).map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        )}
        <button type="button" className={btn}
          disabled={(forkMode === "visitor" && !forkHost)
            || ((forkMode === "transplant" || forkMode === "visitor")
              && character.imported
              && character.contraRegraStatus !== "approved")}
          onClick={() => simple.mutate(async () => {
            const created = await api.forkChatMode({
              chatId: chat.id, mode: forkMode,
              ...(forkMode === "visitor" && forkHost ? { hostChatId: forkHost } : {}),
            });
            setNotice(`Fork criado em modo ${MODE_LABEL[forkMode]}.`);
            onClose();
            onOpenChat(created.id);
          })}>
          Criar fork
        </button>
        {(forkMode === "transplant" || forkMode === "visitor")
          && character.imported
          && character.contraRegraStatus !== "approved" && (
          <p className="w-full text-xs text-[#ffb27a]">
            Aprove primeiro a separação do Contra-regra no pacote de {character.name}
            (fica na casa / vai na mala / nos dois lugares). No solo não precisa.
          </p>
        )}
      </div>

      <h3 className="mb-1 text-sm font-bold">Memória deste chat</h3>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Cópia viva que evolui só aqui: {chat.memoryCounts.pinned} decorado(s) que não decaem,{" "}
        {chat.memoryCounts.pending} pendência(s) aberta(s), {chat.memoryCounts.total} registro(s) vigente(s)
        {chat.memoryCounts.candidates > 0 ? `, ${chat.memoryCounts.candidates} candidato(s) para revisar` : ""}.
        {chat.memoryStale ? " Memória atrasada — recalcule no painel." : ""}
        {" "}Para gravar sem depender do modelo: <code>{"/decorar: rótulo = valor"}</code>
      </p>
      <button type="button" className={`${btn} mb-3`} onClick={onOpenMemory}>Abrir memória deste chat</button>

      <h3 className="mb-2 text-sm font-bold">Imagem de {character.name}</h3>
      <div className="mb-3 flex flex-wrap gap-2">
        <label className={`${btn} cursor-pointer`} aria-label="Trocar imagem do personagem">
          Trocar imagem
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm"
            className="sr-only" aria-label="Enviar imagem ou vídeo" onChange={onMediaFile} />
        </label>
        {character.customMedia && (
          <button type="button" className={btn}
            onClick={() => simple.mutate(() => api.restoreMedia({ characterId: character.id }))}>
            Restaurar padrão
          </button>
        )}
      </div>

      {chat.outdated && (
        <div className="mb-3 rounded-lg border border-[var(--border)] bg-[var(--surface2)] p-3">
          <p className="mb-2 text-sm">Há uma versão nova do contexto de {character.name}.</p>
          <button type="button" className={btnPrimary}
            onClick={() => simple.mutate(async () => { await api.upgradeChat({ chatId: chat.id }); setNotice("Contexto atualizado."); })}>
            Atualizar contexto
          </button>
        </div>
      )}
      {chat.hot && (
        <p className="mb-3 text-xs text-[var(--dim)]">
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500 align-middle" />
          Chat ativo — janela quente de 5 minutos, respostas despachadas na hora.
        </p>
      )}

      <hr className="my-4 border-[var(--border)]" />
      <h3 className="mb-2 text-sm font-bold">Chat</h3>
      <form className="mb-3 flex gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) { setLocalError("O título não pode ficar vazio."); return; }
        simple.mutate(() => api.patchChat({ chatId: chat.id, title: title.trim() }));
        setNotice("Chat renomeado.");
      }}>
        <input {...FIELDS.patchChat.title} aria-label="Título do chat" className={inputCls} value={title}
          onChange={(e) => setTitle(e.target.value)} />
        <button type="submit" className={btn}>Renomear</button>
      </form>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} aria-pressed={chat.pinned}
          onClick={() => simple.mutate(() => api.patchChat({ chatId: chat.id, pinned: !chat.pinned }))}>
          {chat.pinned ? "Desfixar" : "Fixar"}
        </button>
        {confirmDelete ? (
          <>
            <button type="button" className="rounded-lg bg-[var(--danger)] px-3 py-1.5 text-sm font-semibold text-white"
              onClick={() => simple.mutate(async () => {
                await api.deleteChat({ chatId: chat.id });
                // Chat apagado não deixa rascunho órfão neste aparelho.
                removeDraftBackup(chat.id);
                try { localStorage.removeItem(`rp-director-${chat.id}`); } catch { /* segue */ }
                onDeleted();
              })}>
              Confirmar exclusão
            </button>
            <button type="button" className={btn} onClick={() => setConfirmDelete(false)}>Cancelar</button>
          </>
        ) : (
          <button type="button" className={btn} onClick={() => setConfirmDelete(true)}>Excluir chat</button>
        )}
        <button type="button" className={btn} onClick={() => { onClose(); onOpenSettings(); }}>Modo de resposta / API</button>
        <button type="button" className={btn} onClick={() => { onClose(); onOpenBackup(); }}>Backup</button>
      </div>
      <p className="mt-3 text-xs text-[var(--dim)]">Persona atual: {names.user} · Personagem: {names.chars[0] ?? character.name}</p>
    </Modal>
  );
}

const MEMORY_KIND_LABEL: Record<string, string> = {
  pinned: "Decorados (não decaem)",
  state: "Estado atual",
  delta: "Mudanças do personagem neste chat",
  fact: "Fatos",
  relation: "Relações",
  pending: "Pendências abertas",
  timeline: "Linha do tempo",
  episode: "Episódios",
  candidate: "Candidatos para revisar",
};
const MEMORY_ORIGIN_LABEL: Record<string, string> = {
  base: "base", learned: "aprendido da cena",
  director: "diretor", inferred: "inferido",
};

function MemoryPanel({ chat, onClose, onChanged, setNotice }: {
  chat: ChatView; onClose: () => void; onChanged: () => void;
  setNotice: (s: string) => void;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ kind: "pinned", label: "", value: "", aliases: "", scope: "chat", locked: false });
  const [formError, setFormError] = useState("");
  const panel = useQuery({
    queryKey: ["memory", chat.id, q],
    queryFn: () => api.getMemoryPanel({ chatId: chat.id, q }),
    placeholderData: keepPreviousData,
  });
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["memory", chat.id] });
    onChanged();
  }, [qc, chat.id, onChanged]);
  const act = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => { await fn(); },
    onSuccess: refresh,
    onError: (e) => setFormError(e instanceof Error ? e.message : "Algo falhou."),
  });
  const save = () => {
    if (!form.label.trim() || !form.value.trim()) {
      setFormError("Rótulo e valor são obrigatórios.");
      return;
    }
    setFormError("");
    act.mutate(async () => {
      await api.upsertMemory({
        chatId: chat.id,
        ...(editingId ? { id: editingId } : {}),
        kind: form.kind as "pinned",
        label: form.label.trim(), value: form.value.trim(),
        aliases: form.aliases.split(",").map((a) => a.trim()).filter(Boolean),
        scope: form.scope as "chat", locked: form.locked,
      });
      setNotice(editingId ? "Registro atualizado neste chat." : `Guardado: ${form.label.trim()} = ${form.value.trim()}`);
      setEditingId(null);
      setForm({ kind: "pinned", label: "", value: "", aliases: "", scope: "chat", locked: false });
    });
  };
  const startEdit = (item: MemoryItem) => {
    setEditingId(item.id);
    setForm({
      kind: item.kind === "candidate" || item.kind === "episode" ? "fact" : item.kind,
      label: item.label, value: item.value,
      aliases: item.aliases.join(", "), scope: item.scope, locked: item.locked,
    });
  };
  const data = panel.data;
  const kinds = ["candidate", "pinned", "pending", "state", "delta", "fact", "relation", "timeline", "episode"];
  return (
    <Modal title="Memória deste chat" onClose={onClose} wide>
      <p className="mb-3 text-sm text-[var(--dim)]">
        A cópia viva de {chat.character.name} <strong>neste chat</strong>: o preset base continua
        imutável e nada daqui vaza para outros chats. Decorado com{" "}
        <code>{"/decorar: rótulo = valor"}</code> é gravado pelo servidor e não decai —
        nem por janela, nem por resumo. Corrigir: <code>{"/corrigir: rótulo = novo valor"}</code>;
        esquecer: <code>{"/esquecer: rótulo"}</code>.
      </p>
      {data?.stale && (
        <p role="alert" className="mb-3 rounded-lg border border-[var(--diretor)] px-3 py-2 text-sm text-[#ffb27a]">
          Memória atrasada: a extração falhou ou uma edição invalidou derivados.
          A janela maior continua valendo; recalcule quando quiser.
        </p>
      )}
      {data?.pinnedOverflow && (
        <p className="mb-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--dim)]">
          Muitos decorados: acima do teto reservado (~2.000 tokens), os que casam com a
          pergunta entram inteiros e o resto vai como índice de rótulos.
        </p>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        <input {...FIELDS.getMemoryPanel.q} aria-label="Buscar na memória deste chat" placeholder="Buscar na memória…"
          className={`${inputCls} min-w-48 flex-1`} value={q}
          onChange={(e) => setQ(e.target.value)} />
        <button type="button" className={btn} disabled={act.isPending}
          onClick={() => act.mutate(async () => {
            const r = await api.extractMemoryNow({ chatId: chat.id });
            setNotice(`Memória recalculada: ${r.created} registro(s), ${r.candidates} candidato(s).`);
          })}>
          Recalcular memória
        </button>
        <button type="button" className={btn} disabled={act.isPending}
          onClick={() => act.mutate(async () => {
            const r = await api.undoMemory({ chatId: chat.id });
            setNotice(r.undone ? `Desfeito: ${r.undone}.` : "Nada para desfazer.");
          })}>
          Desfazer última mudança
        </button>
      </div>

      {panel.isPending && !data && <p>Carregando memória…</p>}
      {panel.error && !data && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          Falha ao abrir a memória: {panel.error instanceof Error ? panel.error.message : "erro de conexão"}
        </p>
      )}
      {data && data.items.length === 0 && (
        <p className="mb-4 text-sm text-[var(--dim)]">
          Nada guardado ainda neste chat. Mande <code>{"/decorar: código = 4821"}</code> no
          modo diretor, ou adicione abaixo — promessas, direções e fatos explícitos da cena
          também são aprendidos automaticamente, com origem.
        </p>
      )}
      {data && kinds.map((kind) => {
        const items = data.items.filter((i) => i.kind === kind
          && (kind === "candidate" ? i.status === "candidate" : i.status !== "candidate"));
        if (items.length === 0) return null;
        return (
          <section key={kind} className="mb-4" aria-label={MEMORY_KIND_LABEL[kind]}>
            <h3 className="mb-2 text-sm font-bold">{MEMORY_KIND_LABEL[kind]} ({items.length})</h3>
            <div className="flex flex-col gap-2">
              {items.map((item) => (
                <article key={item.id}
                  className={`rounded-lg border px-3 py-2 ${item.status === "candidate" ? "border-[var(--diretor)]" : "border-[var(--border)]"} ${item.visible || item.status === "candidate" ? "" : "opacity-55"}`}>
                  <p className="text-sm">
                    <strong>{item.label}</strong>: {item.value}
                    {item.locked && <span className="ml-2 text-xs text-[var(--dim)]">travado</span>}
                  </p>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    {MEMORY_ORIGIN_LABEL[item.origin] ?? item.origin}
                    {item.scope === "branch" ? " · só nesta ramificação" : " · chat inteiro"}
                    {item.status !== "active" ? ` · ${item.status}` : ""}
                    {!item.visible && item.status === "active" ? " · fora do caminho atual" : ""}
                    {item.sourceIndex !== null ? ` · origem: mensagem #${item.sourceIndex}` : ""}
                    {item.saidBy ? ` · dito por ${item.saidBy}` : ""}
                    {item.aliases.length > 0 ? ` · apelidos: ${item.aliases.join(", ")}` : ""}
                  </p>
                  {item.evidence && (
                    <p className="mt-1 text-xs italic text-[var(--dim)]">“{item.evidence}”</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.status === "candidate" ? (
                      <>
                        <button type="button" className={btn} disabled={act.isPending}
                          aria-label={`Aprovar candidato ${item.label}`}
                          onClick={() => act.mutate(() => api.decideCandidate({ chatId: chat.id, id: item.id, approve: true }))}>
                          Aprovar e guardar
                        </button>
                        <button type="button" className={btn} disabled={act.isPending}
                          aria-label={`Rejeitar candidato ${item.label}`}
                          onClick={() => act.mutate(() => api.decideCandidate({ chatId: chat.id, id: item.id, approve: false }))}>
                          Rejeitar
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className={btn} disabled={act.isPending}
                          aria-label={`Editar ${item.label}`} onClick={() => startEdit(item)}>
                          Editar
                        </button>
                        <button type="button" className={btn} disabled={act.isPending}
                          aria-label={`${item.locked ? "Destravar" : "Travar"} ${item.label}`}
                          onClick={() => act.mutate(() => api.setMemoryLocked({ chatId: chat.id, id: item.id, locked: !item.locked }))}>
                          {item.locked ? "Destravar" : "Travar"}
                        </button>
                        <button type="button" className={btn} disabled={act.isPending}
                          aria-label={`Esquecer ${item.label}`}
                          onClick={() => act.mutate(async () => {
                            await api.forgetMemory({ chatId: chat.id, id: item.id });
                            setNotice(`Esquecido: ${item.label}.`);
                          })}>
                          Esquecer
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}

      <hr className="my-4 border-[var(--border)]" />
      <h3 className="mb-2 text-sm font-bold">{editingId ? "Editar registro" : "Guardar na memória deste chat"}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm" htmlFor="mem-kind">Tipo</label>
          <select id="mem-kind" aria-label="Tipo do registro" className={inputCls}
            value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="pinned">Decorado (não decai)</option>
            <option value="fact">Fato</option>
            <option value="state">Estado atual</option>
            <option value="relation">Relação</option>
            <option value="pending">Pendência/promessa</option>
            <option value="timeline">Linha do tempo</option>
            <option value="delta">Mudança do personagem</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="mem-scope">Escopo</label>
          <select id="mem-scope" aria-label="Escopo do registro" className={inputCls}
            value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })}>
            <option value="chat">Chat inteiro</option>
            <option value="branch">Só nesta ramificação</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="mem-label">Rótulo</label>
          <input {...FIELDS.upsertMemory.label} id="mem-label" className={inputCls}
            placeholder="código da porta" value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="mem-aliases">Apelidos (separados por vírgula)</label>
          <input id="mem-aliases" aria-label="Apelidos do registro" className={inputCls}
            placeholder="senha, número" value={form.aliases}
            onChange={(e) => setForm({ ...form, aliases: e.target.value })} />
        </div>
      </div>
      <label className="mb-1 mt-2 block text-sm" htmlFor="mem-value">Valor exato</label>
      <textarea {...FIELDS.upsertMemory.value} id="mem-value" aria-label="Valor do registro"
        className={`${inputCls} mb-2`} rows={2} value={form.value}
        onChange={(e) => setForm({ ...form, value: e.target.value })} />
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" aria-label="Travar registro" checked={form.locked}
          onChange={(e) => setForm({ ...form, locked: e.target.checked })} />
        Travado (extração não sobrescreve)
      </label>
      {formError && <p role="alert" className="mb-2 text-sm text-[var(--danger)]">{formError}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={act.isPending} onClick={save}>
          {editingId ? "Salvar registro" : "Guardar"}
        </button>
        {editingId && (
          <button type="button" className={btn} onClick={() => {
            setEditingId(null);
            setForm({ kind: "pinned", label: "", value: "", aliases: "", scope: "chat", locked: false });
          }}>Cancelar edição</button>
        )}
      </div>

      {data && (
        <>
          <hr className="my-4 border-[var(--border)]" />
          <h3 className="mb-2 text-sm font-bold">Arquivos deste chat</h3>
          {data.files.map((f) => (
            <details key={f.name} className="mb-2 rounded-lg border border-[var(--border)] px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">{f.name}</summary>
              <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-xs text-[var(--dim)]">{f.content}</pre>
            </details>
          ))}
          {data.lastPacket && (
            <>
              <h3 className="mb-2 mt-4 text-sm font-bold">O que a última resposta consultou</h3>
              <p className="mb-2 text-xs text-[var(--dim)]">
                Motor {data.lastPacket.engine} · {formatDateTime(data.lastPacket.createdAt)} ·{" "}
                {Object.entries(data.lastPacket.metrics)
                  .map(([k, v]) => `${k}: ~${v.tokens} tokens (${v.included} dentro${v.cut ? `, ${v.cut} cortado(s)` : ""})`)
                  .join(" · ")}
              </p>
              {data.lastPacket.consulted.length > 0 ? (
                <ul className="mb-2 list-disc pl-5 text-xs text-[var(--dim)]">
                  {data.lastPacket.consulted.map((c, i) => (
                    <li key={`${c.id}-${i}`}>{c.label} — {c.why}</li>
                  ))}
                </ul>
              ) : <p className="text-xs text-[var(--dim)]">Nenhum registro de memória entrou no último pacote.</p>}
              {data.lastPacket.compiled && (
                <>
                  <h4 className="mb-1 mt-3 text-sm font-semibold">Log do contexto compilado</h4>
                  <p className="mb-2 text-xs text-[var(--dim)]">
                    Modo {MODE_LABEL[data.lastPacket.compiled.mode] ?? data.lastPacket.compiled.mode} ·
                    olhando: {data.lastPacket.compiled.viewerId} ·
                    arquivo mestre v{data.lastPacket.compiled.masterVersion}
                    {data.lastPacket.compiled.currentMaster > data.lastPacket.compiled.masterVersion
                      ? ` (atual v${data.lastPacket.compiled.currentMaster})` : ""}
                    {data.lastPacket.compiled.loreTriggered.length > 0
                      ? ` · lore acionado: ${data.lastPacket.compiled.loreTriggered.join(", ")}` : ""}
                    {data.lastPacket.compiled.contraRegraStatus
                      ? ` · Contra-regra ${data.lastPacket.compiled.contraRegraStatus === "approved" ? "aprovado" : "proposto"}` : ""}
                  </p>
                  <p className="mb-2 text-xs text-[var(--dim)]">
                    Ficha do jogador: {data.lastPacket.compiled.persona.included
                      ? `entrou no pacote (${data.lastPacket.compiled.persona.fields
                          .map((f) => ({ who: "sobre mim (aparência e jeito)", relation: "relação com quem está na cena", limits: "limites e gostos" } as Record<string, string>)[f] ?? f)
                          .join(", ")})`
                      : "não entrou (campos vazios)"}
                  </p>
                  {Object.keys(data.lastPacket.compiled.layerMetrics).length > 0 && (
                    <p className="mb-2 text-xs text-[var(--dim)]">
                      Camadas do personagem: {Object.entries(data.lastPacket.compiled.layerMetrics)
                        .map(([k, v]) => `${k}: ~${v.tokens} tokens (${v.included} dentro${v.cut ? `, ${v.cut} cortado(s)` : ""})`)
                        .join(" · ")}
                    </p>
                  )}
                  {data.lastPacket.compiled.loreChain.length > 0 && (
                    <p className="mb-2 text-xs text-[var(--dim)]">
                      Cadeia de lore: {data.lastPacket.compiled.loreChain.join(" → ")}
                      {data.lastPacket.compiled.loreActivated.length > 0
                        ? ` · ${data.lastPacket.compiled.loreActivated
                          .map((a) => `${a.name} [${a.position}, priority ${a.priority}, ~${a.tokens} tokens${a.probabilityRoll !== null ? `, rolagem ${a.probabilityRoll}` : ""}]`)
                          .join("; ")}` : ""}
                    </p>
                  )}
                  {data.lastPacket.compiled.macroRemovals.length > 0 && (
                    <p className="mb-2 text-xs text-[var(--dim)]">
                      Macros desconhecidas fora do pacote: {data.lastPacket.compiled.macroRemovals.join(", ")}
                    </p>
                  )}
                  <ul className="mb-2 list-disc pl-5 text-xs text-[var(--dim)]">
                    {data.lastPacket.compiled.rules.map((r, i) => (
                      <li key={`${r.ruleId}-${i}`}>
                        {r.outcome === "venceu" ? "✓" : "✗"} {r.ruleId}
                        {" "}({STRENGTH_LABEL[r.strength] ?? r.strength}, {r.layer}, {r.source}) — {r.reason}
                      </li>
                    ))}
                  </ul>
                  {data.lastPacket.compiled.included.length > 0 && (
                    <p className="mb-1 text-xs text-[var(--dim)]">
                      Dentro do pacote: {data.lastPacket.compiled.included
                        .map((item) => `${item.label} (${item.why})`).join("; ")}
                    </p>
                  )}
                  {data.lastPacket.compiled.cut.length > 0 && (
                    <p className="text-xs text-[var(--dim)]">
                      Fora do pacote: {data.lastPacket.compiled.cut
                        .map((item) => `${item.label} (${item.why})`).join("; ")}
                    </p>
                  )}
                </>
              )}
            </>
          )}
          {data.events.length > 0 && (
            <>
              <h3 className="mb-2 mt-4 text-sm font-bold">Histórico de mudanças</h3>
              <p className="text-xs text-[var(--dim)]">
                {data.events.map((e) => `${e.op} (${MEMORY_ORIGIN_LABEL[e.origin] ?? e.origin}, ${formatDateTime(e.createdAt)})`).join(" · ")}
              </p>
            </>
          )}
        </>
      )}
    </Modal>
  );
}

const MODE_LABEL: Record<string, string> = {
  solo: "Solo na origem",
  clone: "Clone limpo",
  transplant: "Transplantado com memória",
  visitor: "Visitante (mundo emprestado)",
};
const STRENGTH_LABEL: Record<string, string> = {
  obrigatoria: "Obrigatória",
  padrao_forte: "Padrão forte",
  padrao_fraco: "Padrão fraco",
  opcional: "Opcional (pode ignorar)",
};

const PILE_LABEL: Record<string, string> = {
  casa: "Fica na casa",
  mala: "Vai na mala",
  ambos: "Nos dois lugares",
};
const COLOR_SOURCE_LABEL: Record<string, string> = {
  manual: "escolhida manualmente",
  "manual-preservada": "manual preservada",
  favorita: "cor favorita da ficha",
  imagem: "predominante da imagem",
  padrao: "padrão",
  muse: "restaurada da exportação do Space",
};

function ImportDialog({ characters, initialCharacterId, onRequestCreateChat, onClose, onImported, onCreatedChat }: {
  characters: Character[]; initialCharacterId: string | null;
  // Criar chat passa pela escolha de persona quando há mais de uma ficha.
  onRequestCreateChat: (
    characterId: string,
    mode: "solo" | "clone" | "transplant" | "visitor",
  ) => Promise<string | null>;
  onClose: () => void; onImported: () => void; onCreatedChat: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [nameOverride, setNameOverride] = useState("");
  const [color, setColor] = useState("#9d6bff");
  const [colorManual, setColorManual] = useState(false);
  const [result, setResult] = useState<ApiResponse<typeof api, "importCharacter"> | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(initialCharacterId);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"solo" | "clone" | "transplant" | "visitor">("solo");
  const [piles, setPiles] = useState<Record<string, "casa" | "mala" | "ambos">>({});
  const info = useQuery({
    queryKey: ["import-info", reviewId],
    queryFn: () => api.getImportInfo({ characterId: reviewId ?? "" }),
    enabled: Boolean(reviewId),
    placeholderData: keepPreviousData,
  });
  const data = info.data;
  // Pilhas locais espelham o servidor ao trocar de personagem/decisão;
  // mover um bloco aqui não altera texto nenhum, só a etiqueta.
  const contraKey = data?.contraRegra
    ? `${data.characterId}:${data.contraRegra.status}:${data.contraRegra.approvedAt ?? ""}:${data.contraRegra.groups.map((g) => `${g.id}=${g.pile}`).join(",")}`
    : "";
  const lastContraKey = useRef("");
  const packageRef = useRef<HTMLElement | null>(null);
  const scrolledFor = useRef<string | null>(null);
  // Abrir pelo botão Pacote/Contra-regra cai direto no pacote,
  // sem obrigar a rolar pelo formulário de importação.
  useEffect(() => {
    if (!initialCharacterId || data?.characterId !== initialCharacterId) return;
    if (scrolledFor.current === initialCharacterId) return;
    scrolledFor.current = initialCharacterId;
    packageRef.current?.scrollIntoView({ block: "start" });
  }, [initialCharacterId, data]);
  useEffect(() => {
    if (!data?.contraRegra || lastContraKey.current === contraKey) return;
    lastContraKey.current = contraKey;
    setPiles(Object.fromEntries(
      data.contraRegra.groups.map((g) => [g.id, g.pile])));
  }, [contraKey, data]);
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["import-info"] });
    onImported();
  }, [qc, onImported]);
  const importMut = useMutation({
    mutationFn: (args: { text?: string; fileBase64?: string; fileName?: string }) =>
      api.importCharacter({
        ...args, color, colorManual,
        ...(nameOverride.trim() ? { nameOverride: nameOverride.trim() } : {}),
      }),
    onSuccess: (r) => { setResult(r); setReviewId(r.characterId); setError(""); refresh(); },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao importar."),
  });
  const act = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => { await fn(); },
    onSuccess: refresh,
    onError: (e) => setError(e instanceof Error ? e.message : "Algo falhou."),
  });
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { dataBase64 } = await fileToBase64(file);
      importMut.mutate({ fileBase64: dataBase64, fileName: file.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao ler o arquivo.");
    }
  };
  const report = result?.report;
  const contra = data?.contraRegra ?? null;
  const pileCount = (pile: string) => contra
    ? contra.groups.filter((g) => (piles[g.id] ?? g.pile) === pile).length : 0;
  return (
    <Modal title="Importar personagem" onClose={onClose} wide>
      <p className="mb-3 text-sm text-[var(--dim)]">
        No Wyvern, baixe o personagem pelos botões <strong>Download PNG</strong>,{" "}
        <strong>Download CharX</strong> ou <strong>Download JSON</strong> abaixo da foto
        dele e envie o arquivo aqui — CharX e PNG já trazem a foto junto, JSON vem sem
        foto. O pacote <strong>Muse Model (.muse)</strong> exportado daqui também
        entra e restaura arquivos, cor, aberturas e mídia sem perda. Também dá
        para colar um card padrão ou texto com seções, ou enviar .json/.txt/.md. No <strong>solo</strong>, a ficha entra inteira em toda resposta,
        como no site de origem — sem fila de classificação. O <strong>Contra-regra</strong>{" "}
        só organiza (nunca altera a ficha): separa nas três pilhas para
        transplante/visitante e busca a cor favorita ou a predominante da foto.
        Instruções do card (system_prompt, post_history_instructions,
        depth_prompt) entram automaticamente como padrão forte do
        personagem — sem quarentena nem aprovação; nunca obrigatórias
        nem acima do arquivo mestre ou do diretor {"/"}.
      </p>
      <label className="mb-1 block text-sm" htmlFor="import-text">Card colado (JSON ou texto)</label>
      <textarea {...FIELDS.importCharacter.text} id="import-text" aria-label="Card colado" className={`${inputCls} mb-3`} rows={7}
        placeholder={'{"spec":"chara_card_v2","data":{"name":"…","description":"…","first_mes":"…"}}'}
        value={text} onChange={(e) => setText(e.target.value)} />
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm" htmlFor="import-name">Nome no Space (opcional; vazio usa o do card)</label>
          <input {...FIELDS.importCharacter.nameOverride} id="import-name" aria-label="Nome do personagem" className={inputCls}
            value={nameOverride} onChange={(e) => setNameOverride(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="import-color">
            Cor do personagem (automática se não marcar manual)
          </label>
          <div className="flex items-center gap-2">
            <input id="import-color" aria-label="Cor manual do personagem" type="color"
              className="h-10 w-20 rounded-lg border border-[var(--border)] bg-[#1b1b1b] px-2"
              value={color} disabled={!colorManual}
              onChange={(e) => setColor(e.target.value)} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" aria-label="Usar cor manual nesta importação"
                checked={colorManual}
                onChange={(e) => setColorManual(e.target.checked)} />
              Usar esta cor manualmente
            </label>
          </div>
          <p className="mt-1 text-xs text-[var(--dim)]">
            Sem manual: cor favorita declarada na ficha; se não houver (ou for
            preto/branco), a predominante da foto ignorando preto/branco/cinza.
            Cor manual anterior nunca é sobrescrita.
          </p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={importMut.isPending || !text.trim()}
          onClick={() => {
            if (!text.trim()) { setError("Cole o card ou envie o arquivo."); return; }
            importMut.mutate({ text });
          }}>
          Importar card colado
        </button>
        <label className={`${btn} cursor-pointer`}>
          Enviar arquivo (JSON, CharX, PNG ou Muse .muse)…
          <input type="file" accept=".json,.charx,.muse,.txt,.md,image/png,application/json"
            className="sr-only" aria-label="Arquivo do card" onChange={onFile} />
        </label>
        <select aria-label="Abrir pacote de personagem importado" className={`${inputCls} w-auto`}
          value={reviewId ?? ""} onChange={(e) => setReviewId(e.target.value || null)}>
          <option value="">Abrir pacote importado…</option>
          {characters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.importedInstructions > 0
                ? ` (${c.importedInstructions} instrução(ões) do card)` : ""}
              {c.imported ? ` · Contra-regra ${c.contraRegraStatus === "approved" ? "aprovado" : "proposto"}` : ""}
            </option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-[var(--danger)]">{error}</p>}
      {notice && <p role="status" className="mb-3 text-sm text-emerald-300">{notice}</p>}
      {result && report && (
        <section aria-label="Relatório de conversão" className="mb-4 rounded-xl bg-[var(--surface2)] p-3 text-sm">
          <p className="mb-2">
            <strong style={{ color: result.color }}>{result.name}</strong> importado ({result.format})
            {result.reimported ? " — reimportação em três vias, versão nova imutável" : ""}.{" "}
            {result.importedInstructions > 0
              ? `${result.importedInstructions} instrução(ões) do card entraram automaticamente como padrão forte do personagem.`
              : "Sem instruções do card."}{" "}
            Contra-regra {result.contraRegraStatus === "approved" ? "aprovado" : "proposto"}
            {" "}({result.contraRegraGroups} bloco(s); só exigido para transplante/visitante).{" "}
            Cor <span style={{ color: result.color }}>{result.color}</span>
            {" "}({COLOR_SOURCE_LABEL[result.colorSource] ?? result.colorSource}).{" "}
            <span className="text-[var(--dim)]">hash do original: {result.originalHash.slice(0, 16)}…</span>
          </p>
          {([
            ["Mapeado", report.mapped],
            ["Transformado", report.transformed],
            ["Excluído do modelo", report.excluded],
            ["Não suportado (preservado inativo)", report.unsupported],
            ["Suspeita de injeção (relatada, ficha intacta)", report.injectionSuspects],
            ["Conflito com o arquivo mestre", report.conflictsWithMaster],
            ["Não classificado (estado interno, não é pendência)", report.unclassified],
            ["Notas", report.notes],
          ] as [string, string[]][]).filter(([, list]) => list.length > 0).map(([label, list]) => (
            <div key={label} className="mb-2">
              <p className="font-semibold">{label}</p>
              <ul className="list-disc pl-5 text-[var(--dim)]">
                {list.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          ))}
          <p className="text-xs text-[var(--dim)]">
            Tamanho por camada: {Object.entries(report.layerSizes)
              .map(([k, v]) => `${k} ${v} caracteres`).join(" · ")}
          </p>
          {report.threeWay && (
            <p className="mt-1 text-xs text-[var(--dim)]">
              Três vias: {report.threeWay.preservedApprovals} aprovação(ões) local(is) preservada(s);
              campos mudados: {report.threeWay.changedFields.join(", ") || "nenhum"};
              conflitos: {report.threeWay.conflicts.join("; ") || "nenhum"}.
            </p>
          )}
        </section>
      )}
      {reviewId && data && (
        <section aria-label="Pacote do personagem importado" ref={packageRef}>
          <h3 className="mb-2 text-sm font-bold">
            Pacote de <span style={{ color: data.color }}>{data.name}</span>
            {data.format ? ` · ${data.format}` : ""}
            {data.originalHash ? ` · original ${data.originalHash.slice(0, 12)}…` : ""}
            {data.colorSource
              ? ` · cor ${data.color} (${COLOR_SOURCE_LABEL[data.colorSource] ?? data.colorSource})`
              : ` · cor ${data.color}`}
          </h3>
          {!data.imported && (
            <p className="mb-3 text-sm text-[var(--dim)]">
              Personagem de preset clássico, sem pacote importado.
            </p>
          )}
          {data.personaSuggestion && (
            <p className="mb-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--dim)]">
              Persona importada (sugestão, não aplicada): {data.personaSuggestion}
            </p>
          )}

          {contra && (
            <section aria-label="Contra-regra" className="mb-5">
              <h4 className="mb-1 text-sm font-semibold">
                Contra-regra — {contra.status === "approved" ? "aprovado" : "proposta aguardando sua aprovação única"}
              </h4>
              <p className="mb-3 text-xs text-[var(--dim)]">
                Quem organiza o que entra e o que sai de cena quando ele muda de casa.
                Ele <strong>nunca altera a ficha</strong>: só separa os blocos literais em
                fica na casa ({pileCount("casa")}), vai na mala ({pileCount("mala")}) e
                nos dois lugares ({pileCount("ambos")}). Só é exigido para
                transplante/visitante; no solo a ficha entra inteira e nem separar
                precisa. Proposta determinística agrupada por parágrafo — o agente
                semântico é o próximo passo, ainda não existe.
              </p>
              <div className="grid gap-3 lg:grid-cols-3">
                {(["casa", "mala", "ambos"] as const).map((pile) => (
                  <div key={pile} className="rounded-xl border border-[var(--border)] p-2">
                    <h5 className="mb-2 text-sm font-semibold">
                      {PILE_LABEL[pile]} ({pileCount(pile)})
                    </h5>
                    <p className="mb-2 text-xs text-[var(--dim)]">
                      {pile === "casa"
                        ? "Se ele for embora, vira lembrança do passado — não verdade atual."
                        : pile === "mala"
                          ? "Núcleo portátil: jeito de falar, medos, habilidades, manias."
                          : "Ele lembra mesmo longe: conhecimento e relações dos dois lugares."}
                    </p>
                    <div className="flex flex-col gap-2">
                      {contra.groups
                        .filter((g) => (piles[g.id] ?? g.pile) === pile)
                        .map((g) => (
                          <article key={g.id} className="rounded-lg bg-[var(--surface2)] px-3 py-2">
                            <p className="text-xs font-semibold">
                              {g.title} · {g.source} · confiança {g.confidence}%
                            </p>
                            <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm">
                              {g.text}
                            </p>
                            <p className="mt-1 text-xs text-[var(--dim)]">{g.reason}</p>
                            <label className="mt-2 block text-xs text-[var(--dim)]">
                              Pilha deste bloco
                              <select aria-label={`Pilha de ${g.title}`}
                                className={`${inputCls} mt-1 w-full`}
                                value={piles[g.id] ?? g.pile}
                                onChange={(e) => setPiles((prev) => ({
                                  ...prev,
                                  [g.id]: e.target.value as "casa" | "mala" | "ambos",
                                }))}>
                                {Object.entries(PILE_LABEL).map(([value, label]) => (
                                  <option key={value} value={value}>{label}</option>
                                ))}
                              </select>
                            </label>
                          </article>
                        ))}
                      {pileCount(pile) === 0 && (
                        <p className="text-xs text-[var(--dim)]">Nenhum bloco nesta pilha.</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} disabled={act.isPending}
                  onClick={() => act.mutate(async () => {
                    await api.approveContraRegra({
                      characterId: reviewId,
                      groups: contra.groups.map((g) => ({
                        id: g.id, pile: piles[g.id] ?? g.pile,
                      })),
                    });
                    setNotice("Contra-regra aprovado. Transplante e visitante liberados; a ficha continua intacta.");
                  })}>
                  Aprovar as três pilhas de uma vez
                </button>
                <button type="button" className={btn}
                  disabled={act.isPending || !contra.canUndo}
                  onClick={() => act.mutate(async () => {
                    await api.undoContraRegra({ characterId: reviewId });
                    setNotice("Última decisão do Contra-regra desfeita.");
                  })}>
                  Desfazer última decisão
                </button>
                <button type="button" className={btn} disabled={act.isPending}
                  onClick={() => act.mutate(async () => {
                    await api.regenerateContraRegra({ characterId: reviewId });
                    setNotice("Nova proposta agrupada do Contra-regra pronta para sua aprovação.");
                  })}>
                  Refazer proposta
                </button>
              </div>
            </section>
          )}

          {data.importedInstructions.length > 0 && (
            <>
              <h4 className="mb-2 text-sm font-semibold">
                Instruções do card — ativas automaticamente ({data.importedInstructions.length})
              </h4>
              <p className="mb-2 text-xs text-[var(--dim)]">
                Bilhetes do autor original (ritmo, estilo, ponto de vista)
                entram sozinhos como padrão do personagem — sem quarentena
                nem aprovação. Nunca obrigatórios nem acima do arquivo
                mestre ou do diretor {"/"}: trecho que tentar furar a
                hierarquia perde no compilador, com log no painel de
                memória. A prévia expande {"{{original}}"} para o padrão
                equivalente; o texto bruto continua guardado.
              </p>
              <div className="mb-4 flex flex-col gap-2">
                {data.importedInstructions.map((instruction) => (
                  <article key={instruction.id} className="rounded-lg border border-[var(--border)] px-3 py-2">
                    <p className="whitespace-pre-wrap text-sm">{instruction.previewText || instruction.text}</p>
                    {instruction.previewText && instruction.previewText !== instruction.text && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-[var(--dim)]">
                          Texto bruto da instrução
                        </summary>
                        <p className="mt-1 whitespace-pre-wrap text-xs text-[var(--dim)]">{instruction.text}</p>
                      </details>
                    )}
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      {instruction.source} · {(STRENGTH_LABEL[instruction.strength] ?? instruction.strength).toLowerCase()} do personagem
                      {instruction.suspect ? " · suspeita de injeção relatada como informação (ficha intacta)" : ""}
                    </p>
                  </article>
                ))}
              </div>
            </>
          )}

          {data.rejectedInstructions.length > 0 && (
            <p className="mb-4 text-xs text-[var(--dim)]">
              {data.rejectedInstructions.length} instrução(ões) rejeitada(s) por você
              antes continuam fora ({data.rejectedInstructions.map((i) => i.source).join(", ")}).
            </p>
          )}

          {data.imported && (
            <details className="mb-4 rounded-lg border border-[var(--border)] px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">
                Blocos fiéis e lorebook ({data.blocks.length} bloco(s) · {data.loreCount} entrada(s) de lore)
              </summary>
              <p className="mt-2 text-xs text-[var(--dim)]">
                {data.internalAssertions} afirmação(ões) atômica(s) guardadas por dentro
                para proveniência/diff — classificação não é pendência e não entra no selo.
                {data.loreSettings
                  ? ` Lorebook: scan_depth ${data.loreSettings.scanDepth}, token_budget ${data.loreSettings.tokenBudget}, recursão ${data.loreSettings.recursiveScanning ? `até ${data.loreSettings.maxRecursionPasses} passes` : "desligada"}; priority maior entra primeiro.`
                  : ""}
              </p>
              <div className="mt-2 flex flex-col gap-2">
                {data.blocks.map((b) => (
                  <article key={b.id} className="rounded-lg bg-[var(--surface2)] px-3 py-2">
                    <p className="text-xs font-semibold">{b.title} · {b.source} · {b.role}</p>
                    <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap text-sm">{b.text}</p>
                  </article>
                ))}
                {data.lorebook.map((e) => (
                  <article key={e.id} className="rounded-lg bg-[var(--surface2)] px-3 py-2">
                    <p className="text-xs font-semibold">
                      Lore: {e.name} · {e.position} · priority {e.priority}
                      {e.constant ? " · constante" : ` · chaves: ${e.keys.join(", ") || "—"}`}
                      {e.selective ? ` · seletivo ${e.selectiveLogic} (${e.secondaryKeys.join(", ")})` : ""}
                      {e.probability < 100 ? ` · probability ${e.probability}%` : ""}
                    </p>
                    <p className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap text-sm">{e.content}</p>
                    {e.unsupported.length > 0 && (
                      <p className="mt-1 text-xs text-[var(--dim)]">
                        Preservado inativo: {e.unsupported.join(", ")}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </details>
          )}

          {data.imported && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm" htmlFor="import-mode">Criar chat em modo</label>
              <select id="import-mode" aria-label="Modo do novo chat" className={`${inputCls} w-auto`}
                value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                {Object.entries(MODE_LABEL).filter(([value]) => value !== "visitor")
                  .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <button type="button" className={btnPrimary}
                disabled={act.isPending
                  || (mode === "transplant" && contra?.status !== "approved")}
                onClick={() => act.mutate(async () => {
                  const id = await onRequestCreateChat(reviewId ?? "", mode);
                  if (id) onCreatedChat(id);
                })}>
                Criar chat com {data.name}
              </button>
              <span className="text-xs text-[var(--dim)]">
                {mode === "transplant" && contra?.status !== "approved"
                  ? "Aprove o Contra-regra acima para transplantar. "
                  : ""}
                Visitante se cria forkando um chat nas configurações dele, escolhendo o mundo anfitrião.
              </span>
            </div>
          )}
        </section>
      )}
    </Modal>
  );
}

function MasterDialog({ characters, chats, onClose, onChanged }: {
  characters: Character[];
  chats: State["chats"];
  onClose: () => void; onChanged: () => void;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({
    slot: "", text: "", strength: "padrao_fraco", appliesWhen: "sempre",
    allowOptOut: true, verifyHow: "",
  });
  const [optOut, setOptOut] = useState({ ruleId: "", scope: "", reason: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedRuleId, setSavedRuleId] = useState<string | null>(null);
  const master = useQuery({
    queryKey: ["master"], queryFn: () => api.getMaster({}),
    placeholderData: keepPreviousData,
  });
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["master"] });
    onChanged();
  }, [qc, onChanged]);
  const act = useMutation({
    mutationFn: async (fn: () => Promise<unknown>) => { await fn(); },
    onSuccess: refresh,
    onError: (e) => setError(e instanceof Error ? e.message : "Algo falhou."),
  });
  const data = master.data;
  const save = () => {
    if (!form.slot.trim() || !form.text.trim()) {
      setError("Slot e texto da regra são obrigatórios.");
      return;
    }
    setError("");
    act.mutate(async () => {
      const r = await api.saveMasterRule({
        ...(editing ? { ruleId: editing } : {}),
        slot: form.slot.trim(), text: form.text.trim(),
        strength: form.strength as "padrao_fraco",
        appliesWhen: form.appliesWhen.trim() || "sempre",
        allowOptOut: form.allowOptOut, verifyHow: form.verifyHow.trim(),
      });
      setNotice(`Arquivo mestre v${r.version} gravado. Obrigatórias valem já para todos; as outras, nos chats ao atualizar.`);
      setSavedRuleId(r.ruleId);
      setEditing(null);
      setForm({ slot: "", text: "", strength: "padrao_fraco", appliesWhen: "sempre", allowOptOut: true, verifyHow: "" });
    });
  };
  // Editar abre o formulário dentro da própria regra (abaixo), não no fim
  // do painel: com várias regras longas, o formulário no fim ficava fora
  // da tela e o botão parecia não fazer nada.
  useEffect(() => {
    if (!editing) return;
    const el = document.getElementById("master-text");
    el?.scrollIntoView({ block: "center" });
    el?.focus({ preventScroll: true });
  }, [editing]);
  // Depois de salvar, o formulário fecha e a lista encolhe: traz a regra
  // salva (com o aviso) de volta pra tela.
  useEffect(() => {
    if (!savedRuleId || editing) return;
    document.getElementById(`master-rule-${savedRuleId}`)
      ?.scrollIntoView({ block: "center" });
  }, [savedRuleId, editing, data]);
  const cancelEdit = () => {
    setEditing(null);
    setError("");
    setForm({ slot: "", text: "", strength: "padrao_fraco", appliesWhen: "sempre", allowOptOut: true, verifyHow: "" });
  };
  const ruleForm = (
    <div className={editing ? "mt-3 border-t border-[var(--border)] pt-3" : ""}>
      <h3 className="mb-2 text-sm font-bold">{editing ? `Editar regra ${editing}` : "Nova regra geral"}</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm" htmlFor="master-slot">Slot (conflito é por slot)</label>
          <input {...FIELDS.saveMasterRule.slot} id="master-slot" aria-label="Slot da regra" className={inputCls}
            placeholder="comprimento" value={form.slot}
            onChange={(e) => setForm({ ...form, slot: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="master-strength">Força</label>
          <select id="master-strength" aria-label="Força da regra" className={inputCls}
            value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })}>
            {Object.entries(STRENGTH_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="master-applies">Quando aplica</label>
          <input {...FIELDS.saveMasterRule.appliesWhen} id="master-applies" aria-label="Quando a regra aplica" className={inputCls}
            value={form.appliesWhen} onChange={(e) => setForm({ ...form, appliesWhen: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="master-verify">Como verificar</label>
          <input {...FIELDS.saveMasterRule.verifyHow} id="master-verify" aria-label="Como verificar a regra" className={inputCls}
            value={form.verifyHow} onChange={(e) => setForm({ ...form, verifyHow: e.target.value })} />
        </div>
      </div>
      <label className="mb-1 mt-2 block text-sm" htmlFor="master-text">Texto da regra</label>
      <textarea {...FIELDS.saveMasterRule.text} id="master-text" aria-label="Texto da regra" className={`${inputCls} mb-2`} rows={6}
        value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
      <label className="mb-3 flex items-center gap-2 text-sm">
        <input type="checkbox" aria-label="Permite opt-out" checked={form.allowOptOut}
          disabled={form.strength === "obrigatoria"}
          onChange={(e) => setForm({ ...form, allowOptOut: e.target.checked })} />
        Permite opt-out por personagem/chat (obrigatória nunca)
      </label>
      {error && <p role="alert" className="mb-2 text-sm text-[var(--danger)]">{error}</p>}
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={act.isPending} onClick={save}>
          {editing ? "Salvar nova versão" : "Adicionar regra"}
        </button>
        {editing && (
          <button type="button" className={btn} onClick={cancelEdit}>Cancelar edição</button>
        )}
      </div>
    </div>
  );
  return (
    <Modal title="Arquivo mestre" onClose={onClose} wide>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Regras muito gerais, poucas e com força: obrigatória vale sempre; padrão forte
        cede só para regra mais específica de mesma força ou maior; padrão fraco é
        tendência; opcional o personagem usa quando for conveniente e pode ignorar.
        O servidor resolve os conflitos e o modelo recebe só as vencedoras.
        {data ? ` Versão atual: v${data.version}.` : ""}
      </p>
      {notice && <p role="status" className="mb-3 text-sm">{notice}</p>}
      {error && <p role="alert" className="mb-3 text-sm text-[var(--danger)]">{error}</p>}
      {master.isPending && !data && <p>Carregando arquivo mestre…</p>}
      {data && ["obrigatoria", "padrao_forte", "padrao_fraco", "opcional"].map((strength) => {
        const rules = data.rules.filter((r) => r.strength === strength);
        if (rules.length === 0) return null;
        return (
          <section key={strength} className="mb-4" aria-label={STRENGTH_LABEL[strength]}>
            <h3 className="mb-2 text-sm font-bold">{STRENGTH_LABEL[strength]} ({rules.length})</h3>
            <div className="flex flex-col gap-2">
              {rules.map((rule) => (
                <article key={rule.ruleId} id={`master-rule-${rule.ruleId}`} className="rounded-lg border border-[var(--border)] px-3 py-2">
                  <p className="text-sm">{rule.text}</p>
                  <p className="mt-1 text-xs text-[var(--dim)]">
                    slot {rule.slot} · camada {rule.layer} · aplica: {rule.appliesWhen}
                    {rule.allowOptOut ? " · permite opt-out" : " · sem opt-out"}
                    {rule.verifyHow ? ` · verificar: ${rule.verifyHow}` : ""}
                    {!rule.active ? " · inativa" : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={btn} disabled={act.isPending}
                      aria-label={`Editar regra ${rule.ruleId}`}
                      onClick={() => {
                        setError("");
                        setNotice("");
                        setSavedRuleId(null);
                        setEditing(rule.ruleId);
                        setForm({
                          slot: rule.slot, text: rule.text, strength: rule.strength,
                          appliesWhen: rule.appliesWhen, allowOptOut: rule.allowOptOut,
                          verifyHow: rule.verifyHow,
                        });
                      }}>
                      Editar
                    </button>
                    <button type="button" className={btn} disabled={act.isPending}
                      aria-label={`Remover regra ${rule.ruleId}`}
                      onClick={() => act.mutate(async () => {
                        const r = await api.deleteMasterRule({ ruleId: rule.ruleId });
                        setNotice(`Regra removida na v${r.version}; versões antigas continuam para chats presos.`);
                      })}>
                      Remover
                    </button>
                  </div>
                  {editing === rule.ruleId && ruleForm}
                  {savedRuleId === rule.ruleId && editing !== rule.ruleId && notice && (
                    <p role="status" className="mt-2 text-sm">{notice}</p>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {!editing && (
        <>
          <hr className="my-4 border-[var(--border)]" />
          {ruleForm}
        </>
      )}
      <hr className="my-4 border-[var(--border)]" />
      <h3 className="mb-2 text-sm font-bold">Opt-out com motivo</h3>
      {data && data.optOuts.length > 0 && (
        <ul className="mb-2 list-disc pl-5 text-sm text-[var(--dim)]">
          {data.optOuts.map((o) => (
            <li key={o.id}>
              {o.ruleId} — {o.chatId ? `chat ${chats.find((c) => c.id === o.chatId)?.title ?? o.chatId}`
                : `personagem ${characters.find((c) => c.id === o.characterId)?.name ?? o.characterId}`}: {o.reason}
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-2 sm:grid-cols-3">
        <select aria-label="Regra do opt-out" className={inputCls} value={optOut.ruleId}
          onChange={(e) => setOptOut({ ...optOut, ruleId: e.target.value })}>
          <option value="">Regra…</option>
          {(data?.rules ?? []).filter((r) => r.allowOptOut).map((r) => (
            <option key={r.ruleId} value={r.ruleId}>{r.ruleId} ({STRENGTH_LABEL[r.strength]})</option>
          ))}
        </select>
        <select aria-label="Escopo do opt-out" className={inputCls} value={optOut.scope}
          onChange={(e) => setOptOut({ ...optOut, scope: e.target.value })}>
          <option value="">Personagem ou chat…</option>
          {characters.map((c) => (
            <option key={c.id} value={`character:${c.id}`}>Personagem: {c.name}</option>
          ))}
          {chats.map((c) => (
            <option key={c.id} value={`chat:${c.id}`}>Chat: {c.title}</option>
          ))}
        </select>
        <input {...FIELDS.setRuleOptOut.reason} aria-label="Motivo do opt-out" className={inputCls} placeholder="Motivo"
          value={optOut.reason} onChange={(e) => setOptOut({ ...optOut, reason: e.target.value })} />
      </div>
      <button type="button" className={`${btn} mt-2`} disabled={act.isPending}
        onClick={() => {
          if (!optOut.ruleId || !optOut.scope || !optOut.reason.trim()) {
            setError("Opt-out precisa de regra, personagem/chat e motivo.");
            return;
          }
          setError("");
          act.mutate(async () => {
            await api.setRuleOptOut({
              ruleId: optOut.ruleId, reason: optOut.reason.trim(),
              ...(optOut.scope.startsWith("chat:")
                ? { chatId: optOut.scope.slice(5) }
                : { characterId: optOut.scope.slice(10) }),
            });
            setNotice("Opt-out registrado com motivo.");
            setOptOut({ ruleId: "", scope: "", reason: "" });
          });
        }}>
        Registrar opt-out
      </button>
      {data && data.versions.length > 1 && (
        <p className="mt-4 text-xs text-[var(--dim)]">
          Versões: {data.versions.map((v) => `v${v.version} (${v.note})`).join(" · ")}
        </p>
      )}
    </Modal>
  );
}

// Animação de surgimento das mensagens novas: salva na hora ao trocar,
// vale para o Space inteiro e fica guardada no servidor. "Automática" =
// sem escolha do dono: normal, ou desligada se o sistema pede menos
// movimento (prefers-reduced-motion).
function MsgAnimSetting({ settings, onSaved }: {
  settings: State["settings"]; onSaved: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [choice, setChoice] = useState<string>(settings.msgAnim ?? "");
  const [msg, setMsg] = useState("");
  useEffect(() => { setChoice(settings.msgAnim ?? ""); }, [settings.msgAnim]);
  const save = useMutation({
    mutationFn: (v: string) => api.saveSettings({
      preset: settings.preset as "demo", baseUrl: settings.baseUrl,
      model: settings.model, temperature: settings.temperature,
      historyLimit: settings.historyLimit,
      msgAnim: v === "" ? null : (v as MsgAnim),
    }),
    onSuccess: () => { setMsg("Animação salva."); onSaved(); },
    onError: (e) => {
      setChoice(settings.msgAnim ?? "");
      setMsg(e instanceof Error ? e.message : "Falha ao salvar a animação.");
    },
  });
  const effective: MsgAnim = choice === ""
    ? (reducedMotion ? "off" : "normal")
    : (choice as MsgAnim);
  return (
    <div className="mb-4">
      <h3 className="mb-1 text-sm font-bold">Aparência</h3>
      <label className="mb-1 block text-sm" htmlFor="msg-anim">
        Animação das mensagens novas
      </label>
      <select id="msg-anim" aria-label="Animação das mensagens novas"
        className={`${inputCls} mb-1`} value={choice} disabled={save.isPending}
        onChange={(e) => { setChoice(e.target.value); setMsg(""); save.mutate(e.target.value); }}>
        <option value="">Automática (segue o sistema)</option>
        <option value="off">Desligada</option>
        <option value="suave">Suave — fade curto, sobe pouco</option>
        <option value="normal">Normal — fade com subida leve</option>
      </select>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Só a mensagem que surge na tela anima; as antigas, ao abrir o chat,
        aparecem direto. Na automática, se o sistema pede menos movimento,
        a animação fica desligada. Atalho da caixa de texto: Enter envia,
        Ctrl+Enter (ou Shift+Enter) quebra linha.
      </p>
      <div key={choice} aria-hidden="true"
        className={`rounded-[10px] border border-[var(--border)] bg-[var(--surface2)] px-3 py-2 text-sm${effective !== "off" ? ` surge-${effective}` : ""}`}>
        Prévia: mensagem nova surgindo na conversa
      </div>
      {msg && <p role="status" className="mt-1 text-xs text-[var(--dim)]">{msg}</p>}
      <TypingSetting settings={settings} onSaved={onSaved} />
      <NarratorStyleSetting settings={settings} onSaved={onSaved} />
    </div>
  );
}

// Estilo do trecho de narrador dentro da mensagem do personagem.
// Local oficial de escolha do estilo do narrador: a mesma mensagem de
// exemplo em cada variação, para comparar. A prévia usa a identidade
// guardada do Muse de quem roda o projeto (nome + avatar sincronizados
// pelo agente ou trocados aqui; instalação limpa cai no genérico
// "Muse"/inicial, sem dado de ninguém embutido no código) e um texto
// natural de cena. Avatar animado entra como primeiro frame parado,
// como dentro do chat. Escolher salva na
// hora e vale também para o histórico já gravado. A tag interna do
// narrador nunca aparece em nenhum dos modos. Padrão: travessão.
const NARRATOR_STYLES: { value: NarratorStyle; label: string; hint: string }[] = [
  { value: "discreto", label: "Itálico discreto", hint: "Só itálico, sem caixa nem cor própria." },
  { value: "cor", label: "Cor própria do narrador", hint: "Itálico numa cor só do narrador, diferente da ação do personagem." },
  { value: "linha", label: "Linha lateral", hint: "Barra vertical discreta à esquerda do trecho de narrador." },
  { value: "travessao", label: "Travessão na frente (padrão)", hint: "“—” abrindo o trecho de narrador, como fala de livro." },
  { value: "bloco", label: "Caixa discreta", hint: "Caixinha em volta do trecho, como aparecia antes." },
];
const NARRATOR_SAMPLE =
  "[[narrador]]A chuva começa de repente, grossa e barulhenta, e em poucos minutos a rua em frente vira um rio raso correndo entre os carros estacionados. O vento empurra as gotas de lado, contra a vidraça.[[/narrador]]\n\n"
  + "*Ele encosta na janela e olha a água subindo na calçada, rindo baixinho.* \"Pronto, agora ninguém sai daqui tão cedo. Ainda bem que a gente já estava em casa, né?\"\n\n"
  + "[[narrador]]Lá fora, um trovão rola longe e as luzes da rua piscam uma vez, refletidas no asfalto molhado. O cheiro de terra molhada entra pela fresta da porta.[[/narrador]]\n\n"
  + "*Ele puxa uma cadeira para perto e senta de frente para você.* \"Quer um chá enquanto a chuva não passa? Eu faço do jeito que você gosta.\"";
const NARRATOR_PREVIEW_COLOR = "#9d6bff";

function NarratorStyleSetting({ settings, onSaved }: {
  settings: State["settings"]; onSaved: () => void;
}) {
  const [choice, setChoice] = useState<NarratorStyle>(settings.narratorStyle);
  const [msg, setMsg] = useState("");
  useEffect(() => { setChoice(settings.narratorStyle); }, [settings.narratorStyle]);
  const save = useMutation({
    mutationFn: (narratorStyle: NarratorStyle) => api.saveSettings({
      preset: settings.preset as "demo", baseUrl: settings.baseUrl,
      model: settings.model, temperature: settings.temperature,
      historyLimit: settings.historyLimit, narratorStyle,
    }),
    onSuccess: () => { setMsg("Estilo do narrador salvo — já vale no chat e no histórico."); onSaved(); },
    onError: (e) => {
      setChoice(settings.narratorStyle);
      setMsg(e instanceof Error ? e.message : "Falha ao salvar o estilo do narrador.");
    },
  });
  return (
    <div className="mt-3">
      <h4 className="mb-1 text-sm font-semibold">Narrador dentro da mensagem</h4>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Quando a narração do ambiente vem junto da fala do personagem, ela
        aparece dentro da mensagem dele. Nas suas mensagens, :: marca
        narrador até o fim da linha — no começo ou depois da ação/fala,
        tipo *abro a janela* :: a chuva entra; na tela o narrador sempre
        começa em linha nova (Ctrl+Enter volta ao normal) e aparece no
        mesmo estilo. Compare a mesma mensagem em
        cada jeito e toque no que você preferir: salva na hora e vale
        também para as mensagens que já estão no chat.
      </p>
      <div role="radiogroup" aria-label="Estilo do narrador dentro da mensagem"
        className="flex flex-col gap-3">
        {NARRATOR_STYLES.map((opt) => (
          <div key={opt.value}>
            <button type="button" role="radio" aria-checked={choice === opt.value}
              aria-label={`Usar narrador: ${opt.label}`}
              disabled={save.isPending}
              onClick={() => { setChoice(opt.value); setMsg(""); save.mutate(opt.value); }}
              className={`flex w-full items-center gap-2 rounded-[8px] border px-3 py-2 text-left text-sm ${
                choice === opt.value
                  ? "border-[var(--selecao)] bg-[var(--selecao-transparente)]"
                  : "border-[var(--border)] bg-[var(--surface2)]"}`}>
              <span aria-hidden="true">{choice === opt.value ? "●" : "○"}</span>
              <span className="font-semibold">{opt.label}</span>
              <span className="text-xs text-[var(--dim)]">{opt.hint}</span>
            </button>
            <article aria-hidden="true" className="mensagem previa-narrador"
              style={{ width: "100%", minHeight: 0, margin: "6px 0 0" }}>
              {settings.previewMediaUrl ? (
                settings.previewMediaKind === "video"
                  || settings.previewMediaUrl.includes(".gif") ? (
                  <StillFrame src={settings.previewMediaUrl}
                    kind={settings.previewMediaKind === "video" ? "video" : "gif"}
                    className="foto-bot" alt="" />
                ) : (
                  <img className="foto-bot" src={settings.previewMediaUrl} alt=""
                    loading="eager" decoding="sync" />
                )
              ) : (
                <div className="foto-bot previa-retrato" aria-hidden="true">
                  {(settings.previewName.trim()[0] ?? "M").toUpperCase()}
                </div>
              )}
              <div className="mensagem-cabecalho">
                <div className="mensagem-info">
                  <span className="nome" style={{ color: NARRATOR_PREVIEW_COLOR }}>
                    {settings.previewName}
                  </span>
                </div>
              </div>
              <div className="mensagem-texto">
                <SceneText text={NARRATOR_SAMPLE} color={NARRATOR_PREVIEW_COLOR}
                  narratorStyle={opt.value} />
              </div>
            </article>
          </div>
        ))}
      </div>
      {msg && <p role="status" className="mt-1 text-xs text-[var(--dim)]">{msg}</p>}
      <PreviewIdentitySetting settings={settings} onSaved={onSaved} />
    </div>
  );
}

// Identidade da prévia: nome + avatar do Muse de quem roda o projeto.
// A plataforma não expõe nome/avatar do Muse ao Space, então fica
// guardada aqui: o agente sincroniza quando mudarem (action
// syncPreviewIdentity) e o dono também pode trocar na mão. Sem
// sincronizar, é o genérico "Muse" com a inicial.
function PreviewIdentitySetting({ settings, onSaved }: {
  settings: State["settings"]; onSaved: () => void;
}) {
  const [name, setName] = useState(settings.previewName);
  const [msg, setMsg] = useState("");
  useEffect(() => { setName(settings.previewName); }, [settings.previewName]);
  const sync = useMutation({
    mutationFn: (args: { name: string; mediaBase64?: string; clearMedia?: boolean }) =>
      api.syncPreviewIdentity({ name: args.name, mediaBase64: args.mediaBase64,
        clearMedia: args.clearMedia ?? false }),
    onSuccess: () => { setMsg("Identidade da prévia salva."); onSaved(); },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Falha ao salvar a identidade da prévia."),
  });
  const inputCls = "rounded-[6px] border border-[var(--border)] bg-[var(--surface2)] px-2 py-1 text-sm text-[var(--text)]";
  return (
    <div className="mt-3 border-t border-[var(--border)] pt-3">
      <h5 className="mb-1 text-sm font-semibold">Quem aparece no exemplo</h5>
      <p className="mb-2 text-xs text-[var(--dim)]">
        O exemplo usa o nome e o avatar do seu Muse. Quando você trocar
        o nome ou a aparência dele, peça para ele sincronizar aqui, ou
        troque na mão abaixo. Animação aparece parada no exemplo, como
        dentro do chat.
      </p>
      {!settings.previewSyncedAt ? (
        <p role="status" className="mb-2 rounded-[6px] border border-[var(--diretor)] px-2 py-1 text-xs text-[var(--diretor)]">
          Identidade ainda não sincronizada: o exemplo está genérico e
          não é o seu Muse de verdade. Peça para ele sincronizar, ou
          ajuste na mão abaixo.
        </p>
      ) : Date.now() - settings.previewSyncedAt > 30 * 24 * 3600_000 ? (
        <p role="status" className="mb-2 text-xs text-[var(--diretor)]">
          Última sincronização em{" "}
          {new Date(settings.previewSyncedAt).toLocaleDateString("pt-BR")} —
          se o nome ou a aparência mudaram desde então, sincronize de novo.
        </p>
      ) : (
        <p className="mb-2 text-xs text-[var(--dim)]">
          Sincronizado em{" "}
          {new Date(settings.previewSyncedAt).toLocaleDateString("pt-BR")}.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          Nome
          <input {...FIELDS.syncPreviewIdentity.name} aria-label="Nome do Muse no exemplo" className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="button" className={inputCls} disabled={sync.isPending || !name.trim()}
          onClick={() => sync.mutate({ name: name.trim() })}>
          Salvar nome
        </button>
        <label className={`${inputCls} cursor-pointer`}>
          Trocar foto/animação
          <input type="file" className="hidden" aria-label="Foto ou animação do Muse no exemplo"
            accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const { dataBase64 } = await fileToBase64(file);
              sync.mutate({ name: name.trim() || settings.previewName, mediaBase64: dataBase64 });
            }} />
        </label>
        <button type="button" className={inputCls} disabled={sync.isPending}
          onClick={() => sync.mutate({ name: "Muse", clearMedia: true })}>
          Voltar ao genérico
        </button>
      </div>
      {msg && <p role="status" className="mt-1 text-xs text-[var(--dim)]">{msg}</p>}
    </div>
  );
}

// Efeito de digitação: campo numérico digitado (sem slider), segundos
// por letra de 0,0001 até 1, com desligado separado. Salva ao sair do
// campo ou apertar Enter; valor fora da faixa mostra o erro e não salva.
function TypingSetting({ settings, onSaved }: {
  settings: State["settings"]; onSaved: () => void;
}) {
  const formatSecs = (n: number) => String(n).replace(".", ",");
  const [enabled, setEnabled] = useState(settings.typingSecs !== null);
  const [value, setValue] = useState(() =>
    formatSecs(settings.typingSecs ?? 0.015));
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  // Sem sincronizar de volta a cada salvamento: o estado local já nasce
  // da preferência ao abrir e é quem manda enquanto o dono mexe —
  // sincronizar sobrescrevia o liga/desliga no meio do salvamento.
  const save = useMutation({
    mutationFn: (typingSecs: number | null) => api.saveSettings({
      preset: settings.preset as "demo", baseUrl: settings.baseUrl,
      model: settings.model, temperature: settings.temperature,
      historyLimit: settings.historyLimit, typingSecs,
    }),
    onSuccess: (_r, typingSecs) => {
      setError("");
      setMsg(typingSecs === null
        ? "Digitação desligada: os blocos aparecem inteiros, como antes."
        : `Digitação salva: ${formatSecs(typingSecs)} segundo(s) por letra.`);
      onSaved();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Falha ao salvar a digitação."),
  });
  const parsed = Number(value.trim().replace(",", "."));
  const valid = Number.isFinite(parsed) && parsed >= 0.0001 && parsed <= 1;
  const commit = () => {
    if (!enabled) return;
    if (!valid) {
      setMsg("");
      setError("Digite um número de 0,0001 até 1 (segundos por letra). Exemplos: 0,015 rápido, 0,2 lento, 1 uma letra por segundo.");
      return;
    }
    if (parsed !== settings.typingSecs) save.mutate(parsed);
  };
  const paragraphSecs = valid ? Math.round(parsed * 400) : null;
  return (
    <div className="mt-4">
      <label className="mb-1 block text-sm" htmlFor="typing-secs">
        Efeito de digitação da resposta
      </label>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Quando um bloco da resposta fica pronto, em vez de o parágrafo
        aparecer inteiro de uma vez, as letras surgem uma atrás da outra
        neste ritmo. Desligado, os blocos aparecem inteiros, como antes.
      </p>
      <label className="mb-2 flex items-center gap-2 text-sm">
        <input type="checkbox" aria-label="Ligar o efeito de digitação"
          checked={enabled} disabled={save.isPending}
          onChange={(e) => {
            const on = e.target.checked;
            setEnabled(on);
            setMsg("");
            if (!on) { setError(""); save.mutate(null); }
            else if (valid) save.mutate(parsed);
            else setError("Digite um número de 0,0001 até 1 (segundos por letra) para ligar a digitação.");
          }} />
        Digitar letra a letra
      </label>
      <div className="flex items-center gap-2">
        <input {...FIELDS.saveSettings.typingSecs} type="text" inputMode="decimal"
          id="typing-secs" aria-label="Segundos por letra da digitação"
          className={`${inputCls} max-w-36`} value={value} disabled={!enabled || save.isPending}
          onChange={(e) => { setValue(e.target.value); setError(""); setMsg(""); }}
          onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
        <span className="text-sm text-[var(--dim)]">segundo(s) por letra</span>
      </div>
      <p className="mt-1 text-xs text-[var(--dim)]">
        De 0,0001 até 1. O padrão, 0,015, é rápido e não trava a leitura;
        0,2 ou 0,5 é bem lento{paragraphSecs !== null && enabled
          ? ` — neste ritmo, um parágrafo de ~400 letras levaria ~${paragraphSecs}s para terminar de surgir`
          : ""}.
      </p>
      {error && <p role="alert" className="mt-1 text-xs text-[var(--danger)]">{error}</p>}
      {msg && <p role="status" className="mt-1 text-xs text-[var(--dim)]">{msg}</p>}
    </div>
  );
}

function SettingsDialog({ settings, onClose, onSaved }: {
  settings: State["settings"]; onClose: () => void; onSaved: () => void;
}) {
  const [preset, setPreset] = useState(settings.preset);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [model, setModel] = useState(settings.model);
  const [temperature, setTemperature] = useState(settings.temperature);
  const [historyLimit, setHistoryLimit] = useState(settings.historyLimit);
  const [userName, setUserName] = useState(settings.userName);
  const [apiKey, setApiKey] = useState("");
  const [msg, setMsg] = useState("");
  const save = useMutation({
    mutationFn: (clearKey: boolean) => api.saveSettings({
      preset: preset as "demo", baseUrl, model, temperature, historyLimit,
      ...(userName.trim() ? { userName: userName.trim() } : {}),
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}), clearKey,
    }),
    onSuccess: (r) => {
      setApiKey("");
      setMsg(r.mode === "bridge"
        ? "Salvo. Ponte Muse ativa: o próprio Muse responde como o personagem, sem chave."
        : r.demo ? "Salvo. Modo demonstração ativo (sem chave ou preset demonstração)." : "Salvo. Chave guardada no servidor.");
      onSaved();
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Falha ao salvar."),
  });
  const presetInfo = useMemo(() => PRESETS[preset], [preset]);
  return (
    <Modal title="Modo de resposta / API" onClose={onClose}>
      <label className="mb-1 block text-sm" htmlFor="preset">Quem responde</label>
      <select id="preset" className={`${inputCls} mb-3`} value={preset} onChange={(e) => {
        const p = e.target.value;
        setPreset(p);
        const info = PRESETS[p];
        if (info?.baseUrl) setBaseUrl(info.baseUrl);
      }}>
        {Object.entries(PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
      {presetInfo?.hint && <p className="mb-3 text-xs text-[var(--dim)]">{presetInfo.hint}</p>}
      {preset !== "bridge" && preset !== "demo" && (
        <>
          <label className="mb-1 block text-sm" htmlFor="baseUrl">Endereço base (compatível com OpenAI)</label>
          <input {...FIELDS.saveSettings.baseUrl} id="baseUrl" className={`${inputCls} mb-3`} value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://…" />
          <label className="mb-1 block text-sm" htmlFor="model">Modelo</label>
          <input {...FIELDS.saveSettings.model} id="model" className={`${inputCls} mb-3`} value={model}
            onChange={(e) => setModel(e.target.value)} placeholder="nome-do-modelo" />
          <label className="mb-1 block text-sm" htmlFor="apiKey">
            Chave de API {settings.hasKey ? "(já guardada — deixe vazio para manter)" : "(nenhuma guardada)"}
          </label>
          <input {...FIELDS.saveSettings.apiKey} id="apiKey" type="password" autoComplete="off" className={`${inputCls} mb-1`} value={apiKey}
            onChange={(e) => setApiKey(e.target.value)} placeholder="sk-…" />
          <p className="mb-3 text-xs text-[var(--dim)]">A chave fica só no servidor: nunca volta ao navegador nem entra no backup.</p>
        </>
      )}
      {preset === "demo" && (
        <p className="mb-3 text-xs text-[var(--dim)]">Respostas de exemplo, sem modelo nenhum — só para testar a interface.</p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-sm" htmlFor="temperature">Temperatura</label>
          <input {...FIELDS.saveSettings.temperature} id="temperature" type="number" className={inputCls}
            value={temperature} onChange={(e) => setTemperature(Number(e.target.value))} />
        </div>
        <div>
          <label className="mb-1 block text-sm" htmlFor="historyLimit">Janela literal (máx. mensagens)</label>
          <input {...FIELDS.saveSettings.historyLimit} id="historyLimit" type="number" className={inputCls}
            value={historyLimit} onChange={(e) => setHistoryLimit(Number(e.target.value))} />
        </div>
      </div>
      <label className="mb-1 block text-sm" htmlFor="defaultUserName">Seu nome padrão nos RPs ({"{user}"})</label>
      <input {...FIELDS.saveSettings.userName} id="defaultUserName" className={`${inputCls} mb-1`} value={userName}
        onChange={(e) => setUserName(e.target.value)} placeholder="Jogador" />
      <p className="mb-3 text-xs text-[var(--dim)]">Vale para chats novos; cada chat pode ter o seu em “Nomes no RP”.</p>
      <MsgAnimSetting settings={settings} onSaved={onSaved} />
      {msg && <p role="status" className="mb-3 text-sm">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate(false)}>Salvar</button>
        {settings.hasKey && (
          <button type="button" className={btn} disabled={save.isPending} onClick={() => save.mutate(true)}>Apagar chave guardada</button>
        )}
      </div>
    </Modal>
  );
}

function BackupDialog({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [report, setReport] = useState<ApiResponse<typeof api, "importBackup"> | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const exportMut = useMutation({
    mutationFn: () => api.exportBackup({}),
    onSuccess: ({ backup }) => {
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "backup-space-rp.json";
      a.click();
      URL.revokeObjectURL(url);
      setMsg("Backup exportado (sem chave de API).");
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Falha ao exportar."),
  });
  const importMut = useMutation({
    mutationFn: (args: { data: string; dryRun: boolean }) => api.importBackup(args),
    onSuccess: (r, args) => {
      setReport(r);
      if (!args.dryRun) { setPending(null); setMsg("Importação concluída."); onImported(); }
    },
    onError: (e) => setMsg(e instanceof Error ? e.message : "Falha ao importar."),
  });
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setPending(text);
    setReport(null);
    importMut.mutate({ data: text, dryRun: true });
  };
  return (
    <Modal title="Backup" onClose={onClose}>
      <p className="mb-3 text-sm text-[var(--dim)]">
        O backup leva chats (falas iniciais, nomes, mensagens, memória viva com decorados/travas, resumos, modo e estado de mundo), o arquivo mestre inteiro com opt-outs, os pacotes importados com original bruto e classificações, preferências e mídia personalizada. Nunca leva a chave de API.
        Na importação, personagem importado do backup é recriado do pacote; chat de personagem sem pacote e inexistente aqui é pulado.
      </p>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={exportMut.isPending} onClick={() => exportMut.mutate()}>
          Exportar backup
        </button>
        <label className={`${btn} cursor-pointer`}>
          Importar backup…
          <input type="file" accept="application/json,.json" className="sr-only" aria-label="Arquivo de backup" onChange={onFile} />
        </label>
      </div>
      {msg && <p role="status" className="mb-3 text-sm">{msg}</p>}
      {report && (
        <div className="rounded-xl bg-[var(--surface2)] p-3 text-sm" aria-label="Relatório de importação">
          <p><strong>{pending ? "Prévia" : "Resultado"}:</strong> {report.imported.length} novo(s), {report.copied.length} cópia(s), {report.skipped.length} pulado(s).</p>
          {report.skipped.map((s, i) => (
            <p key={i} className="text-[var(--dim)]">Pulado: “{s.title}” (personagem “{s.character}” não existe aqui)</p>
          ))}
          {report.versionReplaced.length > 0 && (
            <p className="text-[var(--dim)]">Contexto substituído pela versão atual em: {report.versionReplaced.join(", ")}</p>
          )}
          {!pending && report.mediaRestored > 0 && <p>Mídias restauradas: {report.mediaRestored}</p>}
          {!pending && (report.masterRestored > 0 || report.packagesRestored > 0 || report.worldsRestored > 0) && (
            <p>Arquivo mestre: {report.masterRestored} versão(ões) nova(s) · pacotes importados: {report.packagesRestored} · mundos: {report.worldsRestored}</p>
          )}
          {pending && (
            <button type="button" className={`${btnPrimary} mt-3`} disabled={importMut.isPending}
              onClick={() => importMut.mutate({ data: pending, dryRun: false })}>
              Confirmar importação
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
