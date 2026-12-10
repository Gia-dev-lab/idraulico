# Idraulica Bertolino

Sito Astro per Idraulica Bertolino di Marco Bertolino, con pagine statiche, API server-side per le richieste di preventivo e contenuti modificabili in JSON.

## Avvio locale

```sh
npm install
npm run dev
```

Il sito è disponibile su `http://localhost:4321`. Per provare l'invio email, copia `.env.example` in `.env` e sostituisci tutti i valori di esempio con quelli reali; senza configurazione l'API risponde con un errore esplicito, non invia email.

## Controlli e build

```sh
npm run check
SITE_URL=https://www.tuo-dominio.it npm run build
```

Con `SITE_URL` configurato, Astro genera sitemap e URL canonici. Senza un dominio reale le pagine includono `noindex, nofollow`; sostituisci il dominio di esempio prima della pubblicazione.

Per avviare il server Node prodotto dalla build:

```sh
HOST=0.0.0.0 PORT=4321 node ./dist/server/entry.mjs
```

Il progetto usa l'adapter Node standalone. Il provider di hosting deve supportare un processo Node persistente o un runtime server compatibile e consentire la configurazione delle variabili d'ambiente. Configura `SITE_URL`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL` e `QUOTE_TO_EMAIL` nel pannello del provider, senza inserirle nel repository.

L'API applica validazione server, controllo dell'origine, campo honeypot e limiti su dimensione e formato delle foto. Prima di aprire il modulo al traffico pubblico, configura anche rate limiting o protezione anti-spam sul provider/reverse proxy.

### Deploy su GitHub Pages

Il workflow `.github/workflows/deploy.yml` pubblica il sito su `https://gia-dev-lab.github.io/idraulico/` a ogni push su `main`. GitHub Pages è solo statico: la build usa `STATIC_DEPLOY=1` (output statico, base `/idraulico`, niente adapter Node) e l'endpoint `/api/quote` non viene pubblicato. In questa modalità il modulo, dopo la validazione, apre WhatsApp con il testo della richiesta precompilato se in `site.json` è configurato il numero, altrimenti un'email precompilata all'indirizzo configurato; la foto selezionata non può essere allegata automaticamente e va inviata nella conversazione. Per l'invio email via Resend resta necessaria la modalità server descritta sopra.

## Contenuti da completare prima della pubblicazione

- `src/data/site.json`: numero, WhatsApp in formato internazionale senza `+`, email, indirizzo e link Google. Gli orari sono una lista settimanale con giorno `0` domenica–`6` sabato e orari `HH:MM`, per esempio `{ "day": 1, "opens": "08:00", "closes": "18:00" }`.
- `src/data/site.json` → `metrics`: inserisci solo anni, interventi e valutazioni documentabili; i contatori non appaiono finché i dati sono `null`.
- `src/data/zones.json`: verifica e aggiorna le località effettivamente coperte.
- `src/data/reviews.json`: aggiungi solo recensioni autentiche, con consenso, autore e valutazione verificabili. Le recensioni strutturate vengono incluse solo quando questo file contiene dati.
- `public/og-idraulica-bertolino.svg`: immagine social sostituibile con una fotografia autorizzata.
- `public/images/`: foto stock WebP da mantenere dichiarate come illustrative. Non usarle come portfolio o per suggerire che ritraggano Marco; sostituirle con immagini originali autorizzate quando disponibili.
- Le foto stock provengono da Pexels (foto 33388390, 35290675, 7859953, 6471911, 40701259, 6957081, 8488035 e 8488058). Consulta la [licenza Pexels](https://www.pexels.com/license/). Per il sito sono state convertite in WebP e compresse.
- I filmati di interventi reali non sono ancora inclusi: aggiungerli solo dopo aver ricevuto clip originali autorizzate, con poster, controlli accessibili e caricamento non bloccante.
- `src/pages/privacy.astro` e `src/pages/cookie.astro`: completa i dati del titolare e fai verificare i testi in base ai trattamenti effettivi.
- Configura e verifica il dominio mittente Resend; verifica il recapito per gli avvisi di nuove richieste.
- Sostituisci le foto stock illustrative con immagini e filmati originali autorizzati; aggiorna alt text, didascalie e attribuzioni. Non pubblicare immagini di repertorio come se fossero lavori realizzati.

Il sito non integra analytics o pixel pubblicitari. Il banner salva localmente le preferenze e non attiva strumenti facoltativi non configurati.

## Struttura

- `src/pages/`: home, pagine informative, servizi, zone locali e API.
- `src/components/`: layout modulare, schede, FAQ, slider e form.
- `src/data/`: dati aziendali, servizi, FAQ, zone e recensioni in JSON.
- `src/styles/global.css`: token Tailwind v4 e stili del design system.
- `src/scripts/interactions.ts`: menu mobile, stato orari, slider, form, cookie, reveal Motion e contatori; reinizializza gli elementi dopo le navigazioni Astro.
