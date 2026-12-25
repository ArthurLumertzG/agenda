# Agenda (PWA para iPhone)

Lembretes rápidos, em uma tela. HTML, CSS e JavaScript puros: sem build, dependências, servidor ou login.

## Publicar

É um site estático. Publique a raiz deste projeto em qualquer hospedagem com **HTTPS** (Vercel, Netlify, Cloudflare Pages, GitHub Pages). Sem comando de build. Funciona também em subpasta.

A cada publicação, mude `VERSION` em `sw.js`. Sem isso, o iPhone continua com os arquivos antigos.

## Instalar no iPhone

Abra o endereço no Safari, toque em Compartilhar e em "Adicionar à Tela de Início". Use sempre pelo ícone.

## Como o alarme funciona

A web não tem API de alarme nem de notificação agendada no iOS. O app chama o app Atalhos por `shortcuts://run-shortcut`, passando duas linhas de texto (quando e título).

| Atalho | Quando | Entrada | Cria |
| --- | --- | --- | --- |
| Agenda Alarme | próximas 24 h | `14:30` + título | alarme no Relógio |
| Agenda Lembrete | depois disso | `2027-01-09 10:00` + título | item no Lembretes |

O passo a passo aparece no app no primeiro uso de cada um.

Limites:

- Salvar com horário abre o Atalhos. É preciso voltar para a Agenda.
- O app não consegue apagar ou alterar um alarme já criado, nem saber se o atalho funcionou. Ele avisa quando sobra um alarme.
- Os dados ficam no `localStorage` do aparelho, sem backup. Apagar o ícone apaga os dados.

## Código

- `src/parser.js`: lê "Dentista amanhã 15h" (função pura)
- `src/alarm.js`: decide quando avisar e monta a URL do atalho
- `src/store.js`: leitura, validação e gravação
- `src/dates.js`: datas no fuso local
- `src/app.js`: interface
- `sw.js`: uso sem internet

`npm test` roda os testes (Node 20+). `npm start` abre em `localhost:8080`.
