# Design do cartasparapapainoel.com.br

Resumo direto para quem (pessoa ou IA) for mexer no visual do site.

## Ideia

Uma agência de correio do Polo Norte. Fundo de papel kraft, cartas em folhas brancas levemente tortas, faixa listrada de correio aéreo (vermelho/branco/azul) no topo e na borda do formulário, e carimbos postais redondos com cidade, país e data. Nada de cartões arredondados de aplicativo: tudo deve parecer papel, carimbo e caneta.

## Onde estão os arquivos

Pasta do projeto: `C:\Users\guilh\OneDrive\Desktop\cartasparapapainoel`

Todo o visual fica em `web\` (React + Vite + TypeScript):

| Arquivo | O que tem |
|---|---|
| `web\src\styles.css` | **Todo o CSS do site, num arquivo só.** Cores e fontes ficam no `:root` no topo. Seções marcadas com comentários (abertura do mural, filtros, mural, carta, formulário, letras da carta, aviso do presente, contagem regressiva). |
| `web\src\main.tsx` | Importa as fontes (pacotes `@fontsource`, sem Google Fonts). |
| `web\src\lib\fonts.ts` | Lista das 6 letras que a pessoa escolhe para a carta (id que vai para o banco + nome na tela). |
| `web\src\components\Postmark.tsx` | O carimbo postal (SVG desenhado no código). |
| `web\src\components\LetterCard.tsx` | A carta no mural: fechada mostra carimbo, título e assinatura; clicar no título desdobra o texto. |
| `web\src\components\Layout.tsx` | Faixa de correio aéreo, cabeçalho, rodapé e a tela de Natal (25/12). |
| `web\src\components\Countdown.tsx` | Contagem regressiva até 25/12 00:00 (Brasília), pela hora do servidor. |
| `web\src\components\GiftNote.tsx` | Aviso "Dia 25 tem presente" (caixa tracejada vermelha com o pacote desenhado em SVG). |
| `web\src\components\Dialogs.tsx` | Janelas: login, apelido, Pix (QR Code), denúncia e botões de compartilhar. |
| `web\src\pages\Wall.tsx` | Página inicial: título grande, carimbo "Última coleta 24 DEZ 2026", contagem, filtros e o mural. |
| `web\src\pages\WritePage.tsx` | Formulário de escrever (escolha da letra, título, texto, país, cidade, Pix). |
| `web\src\pages\LetterPage.tsx` | Página de uma carta (link compartilhável), com o aviso verde "Sua carta foi enviada" e o X para fechar. |
| `web\src\pages\About.tsx` | "Sobre nós": por que o site existe, perfil do criador (a foto do GitHub vira um selo postal com picote, classe `.stamp`) e link do repositório. Os dados vêm da API pública do GitHub; se ela falhar, a página mostra só foto, @ e links. |
| `web\src\pages\MyLetters.tsx`, `Legal.tsx`, `NotFound.tsx` | Minhas cartas, termos/privacidade e "carta não encontrada". |
| `web\public\og.png` | Imagem que aparece ao compartilhar o link no WhatsApp etc. (1200×630). |
| `web\public\favicon.svg` | Ícone da aba. |

## Cores (variáveis no `:root` de `styles.css`)

| Variável | Cor | Uso |
|---|---|---|
| `--kraft` | `#E4CFA8` | fundo da página (com textura de fibra em SVG) |
| `--paper` | `#FFFDF7` | folhas das cartas e campos |
| `--ink` | `#2B2118` | texto |
| `--blue` | `#1D3D8F` | carimbo, assinatura, links, faixa aérea |
| `--red` | `#C4122F` | botão principal, carimbo da abertura, faixa aérea |
| `--pine` | `#1F5C46` | "Foi bonzinho" e aviso de carta enviada |
| `--night` | `#0F1D45` | resposta do Papai Noel, tela de Natal, contagem regressiva |

## Fontes

- **Young Serif**: títulos do site (`--font-display`).
- **Figtree**: textos, botões e formulários (`--font-ui`).
- **Letra da carta** (a pessoa escolhe): Caneta = Caveat, Lápis = Kalam, Caligrafia = Dancing Script, Máquina = Special Elite, Letra de forma = Patrick Hand, Natalina = Mountains of Christmas.

Como a letra funciona: cada carta recebe a classe `.font-<id>` (ex.: `.font-natal`). Essa classe só troca quatro variáveis: `--hand` (família), `--hand-scale` (tamanho relativo, para todas ocuparem mais ou menos o mesmo espaço), `--hand-weight` e `--hand-title-weight`. Tudo que é "escrito à mão" (`.handwriting`, `.letter-title`, o campo de texto) usa essas variáveis. Para adicionar uma letra: instalar o `@fontsource/...`, importar em `main.tsx`, criar a classe em `styles.css`, adicionar em `lib/fonts.ts` **e** na lista permitida do banco (`supabase/migrations`, função `create_letter` e o `check` da coluna `font`) e do Worker (`worker/src/index.ts`, `FONTS`).

## Peças principais

- **Mural**: grade de folhas brancas (`.wall` / `.letter-card`), cada uma girada de -1° a +1° (`--tilt`, calculado pelo id). A carta começa fechada; o texto abre com uma animação de altura (`.letter-fold`), desligada para quem pede menos movimento.
- **Carimbo**: SVG com cidade em cima, país embaixo, data no meio e ondas ao lado. Azul nas cartas, vermelho na abertura.
- **Formulário**: folha com borda de correio aéreo (`.airmail-paper`), texto em pauta azul clara, escolha de letra em 6 quadrinhos (`.font-picker`).
- **Contagem regressiva**: 4 blocos azul-noite (dias, horas, min, seg).
- **Tela de Natal** (a partir de 25/12): fundo azul-noite com estrelas e carimbo "Entregue 25 DEZ 2026".

## Regras para quem mexer

1. Uma folha de papel não tem cantos arredondados grandes nem sombra cinza genérica: use `--paper-shadow`.
2. Botões: vermelho só para a ação principal da tela; o resto é claro com borda preta (`.button-light`).
3. Textos curtos, em português do Brasil, falando com a pessoa ("Escrever minha carta", não "Enviar formulário").
4. Celular primeiro: teste em 390 px de largura.

## Rodar e ver na hora

```powershell
cd C:\Users\guilh\OneDrive\Desktop\cartasparapapainoel\worker
npm run dev
```
Em outro terminal:
```powershell
cd C:\Users\guilh\OneDrive\Desktop\cartasparapapainoel\web
npm run dev
```
Abra http://localhost:5173. Mudanças no CSS aparecem sem recarregar.
