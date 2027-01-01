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
