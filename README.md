# H4SH — H4SH BOMB

![H4SH BOMB](public/logo.jpg?v=20260702)

> Qualità premium · Spedizione discreta · Prezzi imbattibili

Questo repository contiene il sito di H4SH BOMB. L'immagine in alto è la versione aggiornata del logo; dopo aver pushato queste modifiche su GitHub, vai su "Settings → Social preview" del repository e, se necessario, ricarica o carica manualmente l'immagine preview per forzare l'aggiornamento.

Comandi suggeriti per pubblicare le modifiche:

```bash
git add README.md
git commit -m "Add README with updated logo for GitHub preview"
git push origin main
```

Se la preview rimane vecchia: rimuovi e riaggiungi l'immagine nella sezione "Social preview" delle impostazioni del repository o attendi qualche minuto perché la cache si propaghi.

## Cloudflare Workers e Telegram Business

Il sito e il webhook Telegram vengono pubblicati dallo stesso Worker. In Cloudflare collega il repository `laruelavre17-creator/staiapazz`, con root del progetto nella radice del repository; non usare il repository Python `botpazzoide` per questo deploy.

Per una build da Cloudflare Workers Builds usa `npm run build` come build command e `npx wrangler deploy` come deploy command. In locale puoi usare `npm run deploy`.

Configura questi Worker secrets in Cloudflare:

- `BOT_TOKEN`: token del bot Telegram.
- `DATABASE_URL`: connection string del database Neon.
- `TELEGRAM_WEBHOOK_SECRET`: segreto casuale composto da lettere, numeri, `_` o `-`.

Dopo il deploy, registra il webhook Telegram all'URL `https://<dominio-worker>/api/telegram/webhook`, passando lo stesso `TELEGRAM_WEBHOOK_SECRET` nell'opzione `secret_token` e gli update `business_connection`, `business_message` e `message`. Arresta il vecchio processo Python in polling prima di attivare il webhook.

Al primo messaggio il Worker crea o aggiorna automaticamente la tabella `utenti_avvisati` su Neon. Non inserire token o connection string nei file del repository.
