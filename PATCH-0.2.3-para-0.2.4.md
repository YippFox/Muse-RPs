# Notas de patch — Space de RP 0.2.3 → 0.2.4

Pacote: `space-de-rp-projeto-sanitizado-0.2.4.zip`

Esta versão reúne tudo o que entrou no projeto desde o pacote 0.2.3. É só código do projeto, sanitizado: sem chats, mensagens, personagens, fotos, backups, banco, configurações, chaves ou segredos. Preset e mídia embutidos no código vivo foram removidos apenas do export, como nas versões anteriores.

Não há nesta versão login com conta Google nem compatibilidade/troca entre Muses. Isso foi apenas conversa de desenho e não existe no projeto.

## O que mudou

### Placeholders e texto

- Chaves duplas `{{char}}`, `{{user}}`, `{{char1}}`, `{{char2}}` e numerados funcionam igual ao formato simples `{char}`/`{user}` em aberturas, mensagens na tela, contexto compilado e macros de card importado, sem reescrever conteúdo existente.
- Parágrafo só com separador decorativo (`*.*`, `.`, `***`, `---`) renderiza como uma linha em branco comum, sem espaçamento gigante. Texto guardado não muda.

### Narrador

- O jogador escreve narrador com `::` em qualquer ponto da linha digitada, sem espaço obrigatório depois da marca: `::chuva`, `:: chuva`, `*ação*::chuva`. Narrador vai até o fim daquela linha, começa em nova linha de exibição, marcador escondido na tela e mantido no texto guardado para edição. `::` colado depois de letra ou dígito, como `12::30`, continua texto comum.
- Pedido ao diretor para narrar como narrador, falando pelos dois lados, nasce como balão de narrador sem nome e sem foto, da fila/streaming até o fim. O personagem continua sem falar pelo jogador; quem pode falar pelos dois é só o narrador quando pedido.
- Narrador como bloco próprio no começo ou no final do turno ganha card próprio sem dono, em sequência com o card do personagem. Nunca mais de 2 cards por turno: narrador no meio e narrador curto embutido continuam dentro do card do personagem. Mensagem do jogador só com `::` e narração entra como card de narrador sem dono. Paginador, apagar, ramificação e memória tratam o par como um turno só.

### Diretor

- Pergunta ao diretor terminando em `?` responde como diretor por padrão, mesmo sem palavra interrogativa e com grafia informal. Só pedido explícito de narração ou ordem de cena continua executando em silêncio. Pergunta não entra mais como direção vigente na memória.

### Composer e rascunho

- Rascunho não enviado por chat salvo dos dois lados: navegador a cada tecla e banco do Space, com o texto maior vencendo na restauração e marca de apagamento ao enviar ou limpar, para cópia velha não ressuscitar. Sobrevive a atualização de versão da página no meio da escrita.
- Autocomplete com `/` sugere `{char}` e `{user}`: uma letra filtra, Enter ou Tab aceita sem enviar, Esc fecha, comandos do diretor não mostram sugestão, funciona colado depois de `::`, e a caixinha usa as cores normais do site. Laranja continua só do diretor.

### Leitura e geração

- Sem auto-scroll durante geração, streaming e revelação letra a letra, mesmo estando no fim ao começar. O card fica onde está; texto novo cresce para baixo. Só desce sozinho ao abrir chat, enviar mensagem própria e trocar de variante.
- Comprimento das respostas por chat editável de verdade: muda na interface, salva naquele chat, persiste ao recarregar, tem opção de herdar do personagem/padrão e vale já na próxima resposta, sem alterar outros chats.

### Chats, ramificação e arquivamento

- Criar ramificação no menu de qualquer mensagem: chat novo com conversa e memória copiadas só até aquela mensagem, original intacto, abre o chat novo, e ramificar da mensagem do jogador já gera a resposta nova.
- Arquivar personagem no menu do Histórico, antes de Deletar: some dos recentes sem apagar personagem, chats ou memória. Desarquivar pela engrenagem. Chat novo com personagem arquivado pede desarquivar antes.
- Títulos: chat novo nasce com o nome do personagem; ramificação nasce como nome + `fork #número da mensagem`. Chats antigos não são renomeados.
- Logs do Chat ganharam menu de três pontinhos em cada chat, igual ao Histórico: renomear na própria linha, arquivar chat e deletar chat com confirmação. Chat arquivado sai da lista principal e fica em seção própria no fim dos Logs, onde o mesmo menu desarquiva, sem apagar mensagens nem memória.

### Apagar sem resíduo

- Apagar mensagem funciona de verdade e sem resíduo: sai de tela, histórico e contexto, e memória, confirmações, resumos e logs derivados só dela são removidos ou recalculados a partir do que restou, restaurando valor substituído e reabrindo pendência quitada.
- Apagar mensagem com variantes (`<2/2>`) apaga todas as variantes daquela posição, com limpeza da memória derivada de qualquer variante, inclusive inativa.
- A confirmação de exclusão tem checkbox “Também apagar as mensagens depois desta”, desmarcado por padrão. Marcado, apaga aquela posição, todas as variantes e tudo depois no caminho ativo, com a mesma limpeza sem resíduo.

## Instalação

Seguir o `INSTALACAO.md` dentro do zip. O checklist obrigatório de identidade da prévia continua repetido nos três lugares: sincronizar nome e foto do Muse dono, conferir a prévia, criar a rotina semanal de re-sincronização e só declarar concluído depois disso.

## Limites honestos

- Instalação limpa simulada começando vazia faz parte da verificação do pacote; instalação real em outra conta não foi verificada.
- A ponte continua sendo o motor padrão sem chave; cópia pública/compartilhada não roda respostas pela ponte para visitantes.
- API externa continua opcional e depende de chave configurada pelo dono.
