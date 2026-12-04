# Changelog

Versioni pubbliche. Formato ispirato a [Keep a Changelog](https://keepachangelog.com/it/1.1.0/).

## [1.0.3] - 2026-12-04

### Aggiunto
- Licenze e privacy: nuova sezione "Codice sorgente" (software libero e open source, GNU GPL versione 3) con il link a questo repository.

### Corretto
- Licenze e privacy: "Open Data e API" apriva la home di parolaviva.art; ora apre la pagina Open Data.

### Modificato
- Versione 1.0.3.

## [1.0.2] - 2026-12-04

Il servizio API entra nel repository. Il codice dell'app è identico alla 1.0.1.

### Aggiunto
- `worker/`: il servizio API dell'app, un Cloudflare Worker che inoltra le richieste alle API pubbliche di parolaviva.art, le conserva in cache e conta in forma anonima e aggregata alcune azioni. Con i test di routing (`npm test`).
- `worker/wrangler.example.toml`: configurazione di esempio, da copiare e completare con i propri identificativi.
- `README.md`: sezione sul servizio API con i comandi per provarlo.

### Modificato
- Versione 1.0.2.

## [1.0.1] - 2026-12-04

Prima versione pubblicata in questo repository.

### Aggiunto
- App Parola Viva · Quotidiano: liturgia del giorno, Bibbia Martini con ricerca, calendario liturgico 2020–2030, Esplora, Lectio Divina guidata, piani di lettura e card condivisibili.
- `README.md` con avvio, struttura e licenze.

### Modificato
- Nessuna fotografia di terzi: onboarding, riquadro "Vangelo del giorno" e tema "Luce" delle card usano colori e sfumature del tema. Il riquadro del Vangelo prende il colore liturgico del giorno. L'app non scarica più immagini da servizi esterni.
- Versione 1.0.1.
