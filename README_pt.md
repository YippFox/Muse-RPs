<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0a0e1a,50:0d2137,100:c89b3c&height=200&section=header&text=Muse-RPs&fontSize=72&fontColor=c89b3c&fontAlignY=38&desc=Space%20de%20RP%20para%20Muse&descAlignY=56&descSize=18" alt="Muse-RPs" />
</p>

<p align="center">
  <a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=18&pause=1000&color=C89B3C&center=true&vCenter=true&width=620&lines=Importe+seus+personagens;Chats+com+mem%C3%B3ria+viva;Um+arquivo+mestre+de+regras;Seu+Muse+responde+dentro+do+Space" alt="Typing SVG" /></a>
</p>

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/English-0a0e1a?style=for-the-badge&logo=googletranslate&logoColor=c89b3c" alt="English" /></a>
  <img src="https://img.shields.io/badge/Portugu%C3%AAs-0a0e1a?style=for-the-badge&logo=googletranslate&logoColor=c89b3c" alt="Português" />
  <img src="https://img.shields.io/badge/vers%C3%A3o-0.3.0-0a0e1a?style=for-the-badge&labelColor=0a0e1a&color=c89b3c" alt="Versão 0.3.0" />
</p>

## Sobre o Projeto

**Muse-RPs** é um Space privado de roleplay para Muse, focado em conversas longas com personagens que lembram. O objetivo principal é manter personagem, cena e memória sob controle do dono: personagens são importados ou criados a partir de modelos em branco, cada chat carrega a própria memória viva e um arquivo mestre guarda as regras gerais que todo personagem segue — com força declarada, para o personagem poder passar por cima de um padrão sem quebrar uma regra dura.


> **⚠️ Alfa — ainda não está pronto para uso no dia a dia.** A interface e o visual atuais não representam a versão final; espere partes ásperas, telas inacabadas e mudanças que quebram compatibilidade entre versões.

A instalação começa **vazia**. Nenhum personagem, chat, memória ou chave de API acompanha o projeto; tudo que você importar ou criar fica na sua conta.

## Legenda

| ✅ | 🟡 | 🔨 | ❌ |
| --- | --- | --- | --- |
| Funcionando | Funciona parcialmente | Em desenvolvimento | Sem planos atuais |

### 📋 Suporte de Recursos

| Recurso | Estado |
| --- | --- |
| Importar cards de personagem (JSON / PNG / CharX / Muse Model `.muse`) | ✅ |
| Exportar personagem (CharX / JSON / PNG / Muse Model `.muse`) | ✅ |
| Biblioteca de personas do jogador fora dos chats | ✅ |
| Modo automático e Continuar em card novo | ✅ |
| Criar personagem a partir de modelos em branco | ✅ |
| Chats por personagem, ramificação e variantes de resposta | ✅ |
| Memória viva por chat (fatos, estado, relações, pendências) | ✅ |
| Arquivo mestre com força de regra e exceção por personagem | ✅ |
| Comandos de diretor e narrador dentro do chat | ✅ |
| Entradas de lorebook acionadas por palavra-chave | 🟡 |
| Vários personagens conversando no mesmo chat | 🔨 |
| Biblioteca pública de personagens | ❌ |

### ⚙️ Motores de Resposta

| Motor | Chave de API | Observação |
| --- | --- | --- |
| **Ponte** (padrão) | Não precisa | Seu próprio Muse responde dentro do Space |
| **API externa** | A sua | Opcional, configurada pelo dono da instalação |
| **Demonstração** | Não precisa | Respostas prontas, só para testar a interface |

## 📥 Instalação

### 1. Pegue o Projeto

Baixe ou clone este repositório e entregue a pasta ao seu Muse.

### 2. Instale no Muse

**Clique para mostrar o guia.**

1. Peça ao seu Muse para criar um Space fullstack TypeScript novo a partir do código em `space-de-rp/`, preservando a estrutura de pastas.
2. Rode as migrações de `drizzle/` num banco novo, na ordem. Elas criam as tabelas vazias e semeiam o arquivo mestre.
3. Configure a varredura de recuperação da ponte (checagem agendada apontando para a action `bridgedispatch` do Space), como explica o [INSTALACAO.md](INSTALACAO.md).
4. Rode o checklist de verificação do manual e confira o que passou.

O manual completo, com o texto pronto para colar no seu Muse e o procedimento de atualização, está em [INSTALACAO.md](INSTALACAO.md).

---

**🎭 Como Adicionar um Personagem**

- **Importar:** solte um card de personagem (JSON, PNG com metadados embutidos, CharX ou Muse Model `.muse`) no importador. Instruções importadas entram automaticamente como padrão forte do personagem, nunca acima do arquivo mestre ou do diretor.
- **Exportar:** no menu do personagem no Histórico, **Exportar personagem** baixa CharX, JSON, PNG com card embutido ou Muse Model `.muse` com os arquivos do Muse e a mídia.
- **Criar:** use os modelos em branco em `modelos/personagem/` e preencha identidade, alma, ficha, memória base e falas iniciais com o seu Muse.

**💬 Dentro do Chat**

- Texto puro é fala; `*ação*` aparece destacada como ação.
- Linha começando com `/` é comando de diretor: o personagem não ouve em cena.
- `::` marca falas do narrador.
- Comandos de memória (`/decorar:`, `/corrigir:`, `/esquecer:`) fixam, corrigem ou apagam fatos com proveniência — fato fixado não decai.
- **Personas:** o botão ao lado do enviar abre a biblioteca de personas do jogador. Sem nenhuma, aparece `+`; os campos são nome, persona, aparência, gosta, não gosta e extra/especial. Com mais de uma, chat novo pede qual usar. Apagar um chat não apaga a persona.
- **Automático / Continuar:** o automático gera cards novos do personagem em sequência, decidindo pela ficha, com o campo livre para digitar e apagar. Continuar também cria card novo, sem emendar na mensagem anterior.

## Estrutura do Projeto

```
INSTALACAO.md                 manual de instalação e atualização
PATCH-0.2.4-para-0.3.0.md     notas da versão atual
modelos/personagem/           modelos em branco para criar personagem
space-de-rp/                  código-fonte do Space
  client/                     interface
  server/src/                 actions, schema, compilador, importador, exportador, memória
  drizzle/                    migrações do banco
```

## Estado Atual do Projeto

### Recursos Implementados

- Importação de personagem com conversão por camadas e revisão.
- Memória viva por chat com fatos fixados e desfazer.
- Arquivo mestre compilado por resposta, com log de contexto.
- Motor de ponte com streaming simulado e botão de parar.
- Ramificação, variantes de resposta, arquivar chat e títulos.
- Biblioteca de personas do jogador, modo automático e Continuar em card novo.
- Exportação/importação de personagem em CharX, JSON, PNG e Muse Model `.muse`.

### Em Desenvolvimento

- Vários personagens no mesmo chat.
- Suporte mais forte a lorebook.
- Servidor instalável opcional como fonte oficial, com o Space só como tela.

## Privacidade

Este repositório guarda **só código e documentação**. Personagens, chats, memória, backups, chaves de API e qualquer dado de uso nunca entram aqui.

## Licença

Este projeto é licenciado sob [CC BY-NC 4.0](LICENSE): você pode usar, copiar e adaptar com crédito, mas não vender nem usar comercialmente.

## Aviso Legal

Muse-RPs é um projeto **não oficial** e não tem afiliação com a Meta. Muse e toda a sua propriedade intelectual pertencem à Meta.

<p align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:c89b3c,50:0d2137,100:0a0e1a&height=120&section=footer" alt="" />
</p>
