# Relatório de sanitização do pacote (versão 0.2.4)

Pacote montado por lista explícita de arquivos permitidos (allowlist):
só entra o que está listado abaixo; qualquer outro arquivo da instalação
de origem ficou de fora por construção, não por remoção posterior.
É o mesmo processo das versões anteriores, aplicado ao código atual:
o que mudou no comportamento desde a 0.2.3 está nas notas de patch do
manual (`INSTALACAO.md`, seção "Novidades da versão 0.2.4").

## Incluído (por categoria)

- Código-fonte da interface (componentes, estilos, entrada HTML).
- Código-fonte do servidor (actions, schema, compilador de contexto,
  importador de cards, memória por chat, cor, validação de provedor).
- Migrações do banco de dados, incluindo o seed de instalação do arquivo
  mestre: somente as regras atuais do projeto (texto, força, camada, slot,
  quando aplica e como verificar), como versão inicial única, mais as
  migrações seguintes do projeto (exceção do narrador pedido na regra
  obrigatória, chat arquivado nos Logs e grupo de turno dos dois cards),
  que também servem para atualizar uma instalação anterior para frente.
- Metadados do Space, manifesto de dependências e arquivo de trava de
  dependências.
- Ícone genérico da interface.
- Modelos genéricos em branco para criar personagem do zero (identidade,
  alma, ficha, memória base, falas iniciais e especificação de mídia):
  só placeholders e orientação de preenchimento, sem personagem de
  exemplo nomeado e sem mídia de personagem.
- Manual de instalação (com as notas de patch desde a versão anterior)
  e este relatório.

## Excluído (por categoria)

- Banco de dados e qualquer cópia, dump ou arquivo de trava dele.
- Armazenamento de arquivos enviados (mídia personalizada).
- Personagens em qualquer forma: fichas, presets embutidos no código,
  falas iniciais, fotos, avatares, animações, pacotes importados e
  lorebooks de personagens existentes. Preset e mídia embutidos que
  existem na instalação de origem foram removidos só desta cópia
  exportada: na cópia, sincronizar personagem exige o contexto passado
  explicitamente e nenhum personagem tem mídia embutida.
- Chats, mensagens, memória de chat, resumos, rascunhos e registros de
  pacote.
- Backups exportados e qualquer dado de uso.
- Configurações pessoais, preferências e estado da instalação de origem,
  incluindo a identidade de prévia do narrador sincronizada (nome/avatar
  do Muse de origem): a cópia nasce genérica, sem sincronização.
- Chave de API e qualquer segredo, token ou credencial.
- Histórico de versões do arquivo mestre, ajustes por personagem/chat e
  qualquer identificador pessoal ligado às regras.
- Notas de projeto, registros de desenvolvimento, capturas de auditoria,
  saídas de build, dependências instaladas e arquivos de memória/preset
  externos ao código do Space.
- Nomes e dados pessoais em comentários, textos padrão, exemplos e nomes
  de arquivo: onde o código dependia de um valor pessoal embutido, a cópia
  exportada usa um valor genérico (por exemplo, o nome padrão do jogador
  no RP) ou configuração vazia, sem mudar o comportamento do projeto.

## Verificação feita antes de fechar o pacote

- Varredura de texto em todos os arquivos exportados procurando nomes
  pessoais, referências a contas/pessoas específicas e padrões de segredo.
- Varredura dos binários incluídos e conferência da lista final de
  arquivos do zip (sem banco, sem backup, sem mídia de personagem).
- Checagem de tipos do cliente e do servidor da cópia exportada.
- Simulação de instalação limpa: migrações aplicadas num banco novo,
  resultando em tabelas de uso vazias, arquivo mestre semeado com as
  regras do projeto (incluindo a exceção do narrador pedido), motor
  padrão em modo ponte e nenhuma chave.

## Aviso ao Muse instalador (0.2.4)

Numa instalação real anterior, o instalador terminou sem sincronizar a
foto da prévia e sem criar a rotina semanal de verificação. Por isso
o manual traz esse passo como checklist obrigatório em três
lugares (início, texto pronto para colar e checklist final), com
comandos prontos e conferência de `hasMedia: true`. Instalação ou
atualização sem foto sincronizada e rotina criada NÃO está
concluída; quem instala deve reportar o que faltou.
