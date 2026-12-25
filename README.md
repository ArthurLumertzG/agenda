# Agenda (PWA para iPhone)

Lembretes rápidos, em uma tela. HTML, CSS e JavaScript puros: sem build, dependências, servidor ou login.

## Publicar

É um site estático. Publique a raiz deste projeto em qualquer hospedagem com **HTTPS** (Vercel, Netlify, Cloudflare Pages, GitHub Pages). Sem comando de build. Funciona também em subpasta.

A cada publicação, mude `VERSION` em `sw.js`. Sem isso, o iPhone continua com os arquivos antigos.

## Instalar no iPhone

Abra o endereço no Safari, toque em Compartilhar e em "Adicionar à Tela de Início". Use sempre pelo ícone.

## Como o alarme funciona

A web não tem API de alarme no iOS. A cada mudança, o app chama o atalho **Agenda** por `shortcuts://run-shortcut` com a lista completa em JSON, separada por dia:

```json
{ "2027-01-04": [{ "hora": "2027-01-04 14:30", "nome": "Agenda: Dentista às 15:00" }] }
```

O atalho guarda a lista (Storage, iOS 27), apaga os alarmes com `Agenda:` no nome e recria os do dia. Uma automação roda o mesmo atalho às 00:01, sem entrada, e usa a lista guardada. O passo a passo está no app, no botão de ajustes, no topo.

O Relógio só guarda a hora, não a data. Por isso, ao salvar, entram os alarmes das próximas 24 horas; o resto entra na virada do dia.

Limites:

- Salvar com horário abre o Atalhos. É preciso voltar para a Agenda.
- O alarme que tocou sai do Relógio na próxima vez que o atalho rodar.
- Se o iPhone estiver desligado às 00:01, a virada não roda. No botão de ajustes, "Está pronto, enviar alarmes" refaz tudo.
- O armazenamento do atalho pode sincronizar pelo iCloud.
- Os dados ficam no `localStorage` do aparelho, sem backup. Apagar o ícone apaga os dados.

## Código

- `src/parser.js`: lê "Dentista amanhã 15h" (função pura)
- `src/alarm.js`: decide quando avisar e monta a URL do atalho
- `src/store.js`: leitura, validação e gravação
- `src/dates.js`: datas no fuso local
- `src/app.js`: interface
- `sw.js`: uso sem internet

`npm test` roda os testes (Node 20+). `npm start` abre em `localhost:8080`.
