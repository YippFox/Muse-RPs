# Muse RP

Space de RP para Muse: conversas de roleplay com personagens importados ou criados do zero, chats salvos por personagem, memória viva por chat e arquivo mestre de regras.

## O que é

- Personagens importados de cards (JSON, PNG com metadados, CharX) ou criados a partir de modelos em branco.
- Chats por personagem, com ramificação, variantes de resposta e arquivamento.
- Memória por chat: fatos decorados, estado, relações, pendências e resumos, com proveniência e desfazer.
- Arquivo mestre de regras gerais com força declarada e exceção por personagem.
- Diretor fora de cena, narrador e comandos de memória dentro do próprio chat.
- Três motores de resposta: ponte com o próprio Muse (padrão, sem chave de API), API externa opcional com chave do dono da instalação, ou modo demonstração.

A instalação começa vazia: nenhum personagem, chat, memória ou chave acompanha o projeto. Cada instalação importa ou cria os próprios personagens e os dados ficam na conta de quem instalou.

## Instalação

O manual completo é o [INSTALACAO.md](INSTALACAO.md). Resumo: entregue a pasta do projeto ao seu Muse, peça a criação de um Space fullstack TypeScript a partir do código, rode as migrações em banco novo e siga o checklist de verificação do manual, incluindo a sincronização da identidade da prévia do narrador e a rotina semanal de verificação.

## Estrutura

```
INSTALACAO.md                 manual de instalação e atualização
RELATORIO-SANITIZACAO.md      o que entra e o que fica fora do pacote
PATCH-0.2.3-para-0.2.4.md    notas da versão atual
modelos/personagem/           modelos em branco para criar personagem
space-de-rp/                  código-fonte do Space
  client/                     interface
  server/src/                 actions, schema, compilador, importador, memória
  drizzle/                    migrações do banco
```

## Privacidade

Este repositório guarda só código e documentação. Personagens, chats, memória, backups, chaves de API e qualquer dado de uso não entram aqui.

## Estado

Versão atual: **0.2.4**. Projeto em desenvolvimento ativo; multi-personagem em um mesmo chat ainda não está ligado.

## Sistemas e rumo

O projeto é um conjunto de sistemas que se alimentam, não uma lista de telas soltas:

- **Personagem** — ficha, voz, foto, falas iniciais e regras próprias. Nasce importado de card ou criado do zero; o Contra-regra só organiza o que veio, nunca reescreve a ficha. Falta: criar/editar/duplicar dentro do site, galeria de imagens e lore ativável por palavra-chave também para personagem criado.
- **Chat** — a conversa com um personagem, com ramificação, variantes, arquivar, renomear e apagar sem deixar resíduo na memória. Falta: escrever pelo jogador, árvore de ramificações visível e exportação legível da conversa.
- **Memória viva** — cada chat tem uma cópia do personagem que evolui só ali: fatos decorados que não decaem, estado, relações, pendências e resumos com origem. É o diferencial do projeto. Falta: promover aprendizado do chat para o personagem na mão, extração mais esperta e o estado de relação, que muda devagar com evidência acumulada sem quebrar traço forte da ficha — "não gosta" pode amolecer, "nunca faz" o sistema não move.
- **Diretor e narrador** — comandos fora de cena com uma barra, direção silenciosa, narrador com card próprio no começo ou no fim, no máximo dois cards por turno. Falta pouco: só lapidar a leitura de pergunta contra ordem.
- **Arquivo mestre** — regras gerais com força declarada, acima da ficha e abaixo só do dono. Falta: confirmação ao remover regra e tela para tirar exceção de personagem.
- **Mundo e Persona** — hoje o mundo é estado interno de cada chat e a Persona é só o nome. Falta: mundos reutilizáveis com lore própria, página de Persona que o personagem conhece e escolha de modo ao abrir chat: solo, clone limpo, transplantado ou visitante.
- **Interface** — desenho do dono: sidebar esquerda, retratos grandes, botões discretos, escuro sempre. Falta: sidebar direita, painéis sobrepostos, coleções funcionando (favoritos, criações), Navegar, busca com lugar na tela e o fluxo completo de Criar.
- **Motor de resposta** — hoje ponte com o próprio Muse, API externa opcional ou demonstração. Falta: provar a API externa com chave real, custo e uso visíveis e, mais adiante, vários motores/Muses respondendo pelo mesmo servidor, cada um só com o pacote do chat dele.
- **Distribuição** — pacote sanitizado só com código, instalação vazia, atualização com notas de versão. Falta: backup completo do projeto, atualização no lugar e fechar o retorno de instalação em outra conta.

Fora de escopo por enquanto, por decisão do dono: vários personagens interagindo no mesmo chat e convidar outra pessoa. A base e as janelas vêm primeiro; o resto se conecta nela.

## Sistemas e rumo

O projeto é um conjunto de sistemas que se alimentam, não uma lista de telas soltas:

- **Personagem** — ficha, voz, foto, falas iniciais e regras próprias. Nasce importado de card ou criado do zero; o Contra-regra só organiza o que veio, nunca reescreve a ficha. Falta: criar/editar/duplicar dentro do site, galeria de imagens e lore ativável por palavra-chave também para personagem criado.
- **Chat** — a conversa com um personagem, com ramificação, variantes, arquivar, renomear e apagar sem deixar resíduo na memória. Falta: escrever pelo jogador, árvore de ramificações visível e exportação legível da conversa.
- **Memória viva** — cada chat tem uma cópia do personagem que evolui só ali: fatos decorados que não decaem, estado, relações, pendências e resumos com origem. É o diferencial do projeto. Falta: promover aprendizado do chat para o personagem na mão, extração mais esperta e o estado de relação, que muda devagar com evidência acumulada sem quebrar traço forte da ficha — "não gosta" pode amolecer, "nunca faz" o sistema não move.
- **Diretor e narrador** — comandos fora de cena com uma barra, direção silenciosa, narrador com card próprio no começo ou no fim, no máximo dois cards por turno. Falta pouco: só lapidar a leitura de pergunta contra ordem.
- **Arquivo mestre** — regras gerais com força declarada, acima da ficha e abaixo só do dono. Falta: confirmação ao remover regra e tela para tirar exceção de personagem.
- **Mundo e Persona** — hoje o mundo é estado interno de cada chat e a Persona é só o nome. Falta: mundos reutilizáveis com lore própria, página de Persona que o personagem conhece e escolha de modo ao abrir chat: solo, clone limpo, transplantado ou visitante.
- **Interface** — desenho do dono: sidebar esquerda, retratos grandes, botões discretos, escuro sempre. Falta: sidebar direita, painéis sobrepostos, coleções funcionando (favoritos, criações), Navegar, busca com lugar na tela e o fluxo completo de Criar.
- **Motor de resposta** — hoje ponte com o próprio Muse, API externa opcional ou demonstração. Falta: provar a API externa com chave real, custo e uso visíveis e, mais adiante, vários motores/Muses respondendo pelo mesmo servidor, cada um só com o pacote do chat dele.
- **Distribuição** — pacote sanitizado só com código, instalação vazia, atualização com notas de versão. Falta: backup completo do projeto, atualização no lugar e fechar o retorno de instalação em outra conta.

Fora de escopo por enquanto, por decisão do dono: vários personagens interagindo no mesmo chat e convidar outra pessoa. A base e as janelas vêm primeiro; o resto se conecta nela.
