import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const characters = sqliteTable("characters", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  color: text("color").notNull(),
  versionId: text("version_id").notNull(),
  defaultMediaKey: text("default_media_key"),
  archived: integer("archived").notNull().default(0),
  // Comprimento/ritmo padrão do personagem (null = padrão do Space, 4–7
  // parágrafos); o chat pode sobrescrever. A ficha não é atropelada por
  // uma lei do código: "ficha" deixa o comprimento vir da ficha/diretor.
  replyStyle: text("reply_style", { enum: ["padrao", "ficha", "curto", "longo"] }),
});

export const versions = sqliteTable("versions", {
  id: text("id").primaryKey(),
  characterId: text("character_id").notNull(),
  context: text("context").notNull(),
  // Falas iniciais da versão (JSON: string[]); fazem parte do hash da versão.
  openings: text("openings").notNull().default("[]"),
  // Pacote por camadas da versão (JSON): núcleo nos 4 arquivos equivalentes,
  // instruções do card ativas automaticamente (sem quarentena), exemplos,
  // lorebook, cenários, saudações, origem, conhecimento/segredos, estilo
  // como regras e classificações. "{}" =
  // preset clássico (só contexto), compilado como solo na origem.
  packageJson: text("package_json").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Biblioteca de personas do jogador: fichas guardadas FORA do chat
// (apagar um chat não limpa a ficha). Cada chat escolhe uma persona
// (chats.persona_id) ou nenhuma; a escolhida entra no pacote de
// contexto das respostas daquele chat. Com mais de uma ficha, criar
// chat novo pede a escolha; com uma só, ela entra sem fricção.
export const personas = sqliteTable("personas", {
  id: text("id").primaryKey(),
  // Nome da persona (vira o {user} do chat ao ser escolhida).
  name: text("name").notNull(),
  // Quem é a persona do jogador (jeito, papel na história).
  persona: text("persona").notNull().default(""),
  appearance: text("appearance").notNull().default(""),
  likes: text("likes").notNull().default(""),
  dislikes: text("dislikes").notNull().default(""),
  // Extra/especial: qualquer outra coisa que quem está na cena deva saber.
  extra: text("extra").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const chats = sqliteTable("chats", {
  id: text("id").primaryKey(),
  characterId: text("character_id").notNull(),
  versionId: text("version_id").notNull(),
  title: text("title").notNull(),
  pinned: integer("pinned").notNull().default(0),
  // Arquivado pelo ... dos Logs do Chat: sai da lista principal e do
  // clique no personagem, sem apagar mensagens nem memória; volta
  // pela seção de arquivados dos Logs. Chat aberto continua utilizável.
  archived: integer("archived").notNull().default(0),
  // Nome de exibição do usuário neste chat ({user}); editável por chat.
  userName: text("user_name").notNull().default("Jogador"),
  // Persona escolhida para este chat (biblioteca `personas`, fora do
  // chat): entra no pacote de contexto das respostas deste chat.
  // Null = sem persona neste chat.
  personaId: text("persona_id"),
  // LEGADO (ficha por chat, antes da biblioteca): texto migrado para
  // `personas` na migração 0014 e mantido aqui só como cópia de
  // segurança — nada lê nem escreve mais nestas colunas.
  personaWho: text("persona_who").notNull().default(""),
  personaRelation: text("persona_relation").notNull().default(""),
  personaLimits: text("persona_limits").notNull().default(""),
  // Participantes ordenados (JSON: [{characterId, name}]); [0] é o principal
  // ({char}/{char1}), os demais são {char2}, {char3}... Vazio = só characterId.
  participants: text("participants").notNull().default("[]"),
  // Motor por chat: null = padrão global; bridge/demo/api explícito, sem fallback silencioso.
  engine: text("engine", { enum: ["bridge", "demo", "api"] }),
  // Resumo rolante do caminho ativo (invalidado ao editar/trocar ramificação).
  summary: text("summary"),
  summaryUpTo: text("summary_up_to"),
  // Janela quente de presença: até quando o chat fica "ativo" (5 min,
  // renovada ao abrir/focar/digitar/enviar e a cada resposta concluída).
  hotUntil: integer("hot_until", { mode: "timestamp_ms" }),
  // Comprimento/ritmo neste chat (null = do personagem/padrão do Space).
  replyStyle: text("reply_style", { enum: ["padrao", "ficha", "curto", "longo"] }),
  // Extração de memória: última mensagem já processada e aviso de atraso.
  memoryExtractedUpTo: text("memory_extracted_up_to"),
  memoryStale: integer("memory_stale").notNull().default(0),
  // Modo de importação/criação, fixo por chat (mudar = forkar):
  // solo na origem, clone limpo, transplantado com memória, visitante
  // (empréstimo de mundo, anfitrião não age — fase 3 parada).
  importMode: text("import_mode", { enum: ["solo", "clone", "transplant", "visitor"] }).notNull().default("solo"),
  // Versão do arquivo mestre presa ao chat (regras não obrigatórias);
  // obrigatórias novas valem para todos na hora.
  masterVersion: integer("master_version"),
  // Mundo separado do chat (estado interno obrigatório mínimo).
  worldId: text("world_id"),
  // Visitante: chat anfitrião de onde o mundo foi copiado (sem escrita de volta).
  hostChatId: text("host_chat_id"),
  // Transplantado: decisão do diretor sobre a relação com {user}.
  relationDecision: text("relation_decision"),
  // Fork de modo: chat de onde este nasceu (null = chat comum). Clicar
  // no personagem abre o último chat em que o dono escreveu; exceção: o
  // fork mais novo ainda sem escrita dele abre no lugar.
  forkedFromChatId: text("forked_from_chat_id"),
  rootId: text("root_id"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  parentId: text("parent_id"),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  // scene = em cena (personagem ouve); agent = canal / com o diretor;
  // narrator = narração sem dono pedida ao diretor (fala pelos dois
  // lados): balão sem nome e sem foto desde a fila, nunca card do
  // personagem — mesmo com fala/ação dos dois dentro da narração.
  kind: text("kind", { enum: ["scene", "agent", "narrator"] }).notNull().default("scene"),
  text: text("text").notNull(),
  // pending = aguardando o Muse pegar o trabalho da ponte; streaming =
  // trechos chegando (ponte) ou geração de API/demo em andamento.
  status: text("status", { enum: ["complete", "pending", "streaming", "interrupted", "error"] }).notNull(),
  childId: text("child_id"),
  summary: text("summary"),
  cancelRequested: integer("cancel_requested").notNull().default(0),
  // Campos reservados multi-bot (fase 3 parada): quem falou e quem pode
  // ver/ouvir. Audiência vazia = pública neste chat; filtro é antes de
  // compilar, nunca "sabe mas não use".
  participantId: text("participant_id"),
  audience: text("audience").notNull().default("[]"),
  // Turno em dois cards (narrador no começo/fim + personagem): os dois
  // cards compartilham o grupo e contam como UM turno para paginador,
  // apagar, ramificação e memória. Null = mensagem comum de um card só.
  groupId: text("group_id"),
  // Idempotência de envio: duplo clique/retry com o mesmo id não duplica.
  clientMsgId: text("client_msg_id"),
  seq: integer("seq").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const media = sqliteTable("media", {
  characterId: text("character_id").primaryKey(),
  blobKey: text("blob_key").notNull(),
  kind: text("kind").notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Ponte Muse: fila de trabalhos de resposta. Cada job é autossuficiente e
// descartável: aponta para UM chat, UMA mensagem-resposta alvo (na
// ramificação/variante certa) e um tipo de resposta (cena ou agente). O
// pacote de contexto é montado na hora a partir desse chat/versão — nada de
// outros personagens/chats/configurações entra nele.
export const bridgeJobs = sqliteTable("bridge_jobs", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  replyMessageId: text("reply_message_id").notNull(),
  userMessageId: text("user_message_id"),
  kind: text("kind", { enum: ["scene", "agent"] }).notNull().default("scene"),
  // Respondente do trabalho (reservado multi-bot): chat + respondente.
  responderId: text("responder_id"),
  // auto = modo automático: o personagem continua a cena sozinho, em
  // resposta nova (sem mensagem do jogador), decidindo pela ficha dele.
  action: text("action", { enum: ["send", "edit", "regenerate", "continue", "auto"] }).notNull().default("send"),
  status: text("status", { enum: ["pending", "claimed", "done", "failed", "cancelled", "superseded"] }).notNull().default("pending"),
  // Congelados na criação: versão do contexto e caminho ativo (ids em ordem).
  versionId: text("version_id"),
  pathIds: text("path_ids").notNull().default("[]"),
  firstChunkAt: integer("first_chunk_at", { mode: "timestamp_ms" }),
  // Texto já existente na resposta alvo (só "continue" tem); os trechos da
  // ponte são acrescentados depois dele.
  baseText: text("base_text").notNull().default(""),
  claimToken: text("claim_token"),
  claimedAt: integer("claimed_at", { mode: "timestamp_ms" }),
  claimExpiresAt: integer("claim_expires_at", { mode: "timestamp_ms" }),
  attempt: integer("attempt").notNull().default(1),
  error: text("error"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  completedAt: integer("completed_at", { mode: "timestamp_ms" }),
});

// Trechos da resposta em andamento (streaming simulado). (job, seq) é a
// chave: reenviar o mesmo seq com o mesmo texto é idempotente.
export const bridgeChunks = sqliteTable("bridge_chunks", {
  jobId: text("job_id").notNull(),
  // Fencing: trechos pertencem a uma tentativa (claim) específica.
  attempt: integer("attempt").notNull().default(1),
  seq: integer("seq").notNull(),
  text: text("text").notNull(),
}, (t) => [primaryKey({ columns: [t.jobId, t.attempt, t.seq] })]);

// ---------- memória viva por chat (fases 0–2) ----------
// Base imutável versionada (versions) + overlay vivo DESTE chat: cada
// registro é uma mudança ancorada na árvore de mensagens. Aprendizado
// nunca altera o preset nem outros chats. Escopo/audiência gravados desde
// já (um personagem só nesta fase; nada de fase 3).
export const chatMemories = sqliteTable("chat_memories", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  characterId: text("character_id").notNull(),
  // pinned = mandado decorar (não decai); state/fact/relation/pending/
  // episode/timeline/delta = memória longa; candidate = inferência fraca
  // aguardando o diretor.
  kind: text("kind", { enum: ["pinned", "state", "fact", "relation", "pending", "episode", "timeline", "delta", "candidate"] }).notNull(),
  label: text("label").notNull(),
  value: text("value").notNull(),
  // Apelidos/palavras-chave (JSON: string[]) p/ recuperação determinística.
  aliases: text("aliases").notNull().default("[]"),
  // chat = vale no chat inteiro; branch = só no caminho que contém a âncora.
  scope: text("scope", { enum: ["chat", "branch"] }).notNull().default("chat"),
  // Audiência (JSON: string[]; "character:<id>", "director", "user").
  audience: text("audience").notNull().default("[]"),
  // Dono da memória (reservado multi-bot): participante a quem ela pertence.
  ownerParticipantId: text("owner_participant_id"),
  status: text("status", { enum: ["active", "superseded", "revoked", "stale", "candidate", "closed", "forgotten"] }).notNull().default("active"),
  // Origem: base, aprendido da cena, diretor, inferido.
  origin: text("origin", { enum: ["base", "learned", "director", "inferred"] }).notNull().default("learned"),
  confidence: integer("confidence").notNull().default(100),
  locked: integer("locked").notNull().default(0),
  // Evidência literal + mensagem de origem: sem origem não vira fato.
  evidence: text("evidence"),
  sourceMessageId: text("source_message_id"),
  anchorMessageId: text("anchor_message_id"),
  saidBy: text("said_by"),
  storyDate: text("story_date"),
  validFrom: text("valid_from"),
  validTo: text("valid_to"),
  supersedesId: text("supersedes_id"),
  // Hash do valor normalizado: lápide contra ressurreição após esquecer.
  valueHash: text("value_hash").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Log append-only do overlay: desfazer = reversão acrescentada, nunca
// reescrita do passado. "esquecer" grava lápide SEM o valor.
export const memoryEvents = sqliteTable("memory_events", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  memoryId: text("memory_id"),
  op: text("op").notNull(),
  before: text("before"),
  after: text("after"),
  origin: text("origin").notNull().default("director"),
  sourceMessageId: text("source_message_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Resumos hierárquicos cena/capítulo com intervalo de origem; válidos só
// no caminho ativo. Resumir nunca apaga as mensagens originais.
export const chatSummaries = sqliteTable("chat_summaries", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  level: text("level", { enum: ["scene", "chapter"] }).notNull().default("chapter"),
  fromMessageId: text("from_message_id"),
  toMessageId: text("to_message_id"),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// O que cada resposta consultou + métricas do pacote por camada
// (caracteres/tokens aproximados, incluído/cortado) — fase 0/2.
export const packetLogs = sqliteTable("packet_logs", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  replyMessageId: text("reply_message_id"),
  jobId: text("job_id"),
  engine: text("engine").notNull().default("bridge"),
  metrics: text("metrics").notNull().default("{}"),
  consulted: text("consulted").notNull().default("[]"),
  // Log do contexto compilado: regras vencedoras/perdedoras com motivo,
  // itens incluídos/cortados, modo, mundo e quem estava olhando.
  compiled: text("compiled").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// ---------- arquivo mestre + compilador + importador ----------
// Regras muito gerais como registros editáveis pelo dono. Versões
// imutáveis: cada edição grava uma versão nova inteira (snapshot);
// obrigatória nova vale para todos os chats, as outras ficam presas
// por chat até o botão atualizar.
export const masterVersions = sqliteTable("master_versions", {
  version: integer("version").primaryKey(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const masterRules = sqliteTable("master_rules", {
  id: text("id").primaryKey(), // "<versão>:<ruleId>"
  version: integer("version").notNull(),
  ruleId: text("rule_id").notNull(),
  slot: text("slot").notNull(),
  text: text("text").notNull(),
  // obrigatoria / padrao_forte / padrao_fraco / opcional (pode ignorar
  // quando for conveniente — força própria, não padrão fraco difuso).
  strength: text("strength", { enum: ["obrigatoria", "padrao_forte", "padrao_fraco", "opcional"] }).notNull(),
  layer: text("layer").notNull().default("mestre"),
  appliesWhen: text("applies_when").notNull().default("sempre"),
  allowOptOut: integer("allow_opt_out").notNull().default(0),
  verifyHow: text("verify_how").notNull().default(""),
  active: integer("active").notNull().default(1),
});

// Opt-out por personagem/chat, só onde a regra permite, com motivo.
export const ruleOptOuts = sqliteTable("rule_optouts", {
  id: text("id").primaryKey(),
  ruleId: text("rule_id").notNull(),
  characterId: text("character_id"),
  chatId: text("chat_id"),
  reason: text("reason").notNull(),
  active: integer("active").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Estado de mundo interno obrigatório mínimo, separado do chat:
// autoria opcional (MUNDO.md reutilizável é opcional), estado não.
// Cada campo carrega a marca de origem em state_json.
export const worlds = sqliteTable("worlds", {
  id: text("id").primaryKey(),
  chatId: text("chat_id").notNull(),
  name: text("name").notNull().default(""),
  stateJson: text("state_json").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Pacote importado por versão: original bruto preservado com hash,
// manifesto, camadas e relatório de conversão. Instrução importada
// entra automaticamente como padrão do personagem, sem quarentena.
export const importPackages = sqliteTable("import_packages", {
  id: text("id").primaryKey(),
  characterId: text("character_id").notNull(),
  versionId: text("version_id").notNull(),
  format: text("format").notNull(),
  // Original bruto: texto/JSON como veio; card PNG vai em base64.
  originalText: text("original_text").notNull(),
  originalHash: text("original_hash").notNull(),
  manifestJson: text("manifest_json").notNull().default("{}"),
  layersJson: text("layers_json").notNull().default("{}"),
  reportJson: text("report_json").notNull().default("{}"),
  status: text("status", { enum: ["ready", "needs_review"] }).notNull().default("needs_review"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
