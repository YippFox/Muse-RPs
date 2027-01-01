# AVATAR.md — especificação de mídia do personagem (preencher e apagar os comentários)

<!--
  O QUE É: a especificação escrita da imagem/animação do personagem.
  Este arquivo NÃO entra no contexto da cena: ele serve para o dono e
  para o Muse dele gerarem, escolherem e reaplicarem a mídia sem
  depender de memória. Nenhuma imagem de personagem vem no pacote —
  a mídia é gerada ou fornecida na conta do dono.

  COMO A MÍDIA SE COMPORTA NO SPACE:
  - Formatos aceitos: imagem PNG, JPG, GIF ou WebP (até 8 MB) e vídeo
    MP4 ou WebM (até 20 MB). O tipo é conferido pelo conteúdo do
    arquivo, não pela extensão.
  - Mídia animada (vídeo/GIF) se mexe FORA do chat (barra lateral,
    seleção, topo). DENTRO do chat, o retrato de cada mensagem é o
    primeiro quadro parado — leitura não compete com animação.
  - O retrato da mensagem é vertical e grande, com degradê fundindo no
    painel: enquadre o personagem em retrato vertical, com o rosto e o
    corpo visíveis na metade esquerda do quadro.
  - Sem foto nenhuma, o personagem aparece com a inicial do nome sobre
    a cor dele. Funciona, mas perde presença.
  - Trocar a imagem: nas configurações do chat, "Trocar imagem" aplica
    uma mídia personalizada; "Restaurar padrão" volta para a mídia
    padrão (a sincronizada/importada). Trocar mídia não muda ficha,
    versão nem chats.
  - Cor do personagem: na importação, vale a cor favorita declarada na
    ficha; sem favorita utilizável (preta/branca/cinza ou ilegível no
    tema escuro), a cor predominante saturada da imagem, com
    luminosidade ajustada mantendo o matiz. Cor escolhida manualmente
    pelo dono nunca é sobrescrita em reimportação. Na sincronização de
    personagem criado do zero, a cor vai explícita no campo próprio —
    mantenha a mesma nas sincronizações seguintes, salvo pedido do dono.
-->

## Aparência para gerar a imagem
- **Quem:** [idade adulta quando for o caso, espécie/tipo, corpo, altura
  aparente]
- **Cabelo:** [cor, comprimento, estilo, detalhes assimétricos]
- **Olhos e rosto:** [cor de cada olho — esquerda/direita DO PERSONAGEM,
  não de quem olha —, expressão típica, marcas]
- **Roupa:** [peças, cores exatas, acessórios que são assinatura dele]
- **Detalhes que não podem errar:** [lista curta do que conferir antes
  de apresentar a imagem: lados, cores, quantidades, símbolos]

## Estilo e enquadramento
- **Estilo:** [ex.: ilustração, pintura, 3D, foto — e referências de
  clima, sem copiar personagem de outra pessoa]
- **Enquadramento:** retrato vertical, personagem ocupando a metade
  esquerda, fundo simples ou desfocado que não brigue com o tema escuro.
- **Animação (opcional):** [movimento idle curto e em loop: respiração,
  piscar, balanço leve; nada que mude a aparência entre quadros]

## Arquivos finais (preencher depois de escolher)
- **Imagem escolhida:** [nome do arquivo guardado pelo dono]
- **Animação escolhida:** [nome do arquivo, se houver]
- **Cor do personagem:** [hexadecimal usado nas mensagens dele e de onde
  veio: favorita declarada, predominante da imagem ou manual]

## Roteiro de geração (para o Muse do dono)
1. Gere a partir desta especificação, sem inventar detalhe que ela não
   pede; o que ela não define, pergunte ou ofereça como opção.
2. Confira a imagem contra a lista de "detalhes que não podem errar",
   prestando atenção em esquerda/direita, cores e aparência adulta
   quando especificada. Descarte a que contradiz a especificação.
3. Ofereça opções para o dono escolher; só aplique a escolhida.
4. Registre os arquivos finais e a cor neste AVATAR.md, para a próxima
   sincronização reaplicar a mesma mídia sem refazer do zero.
