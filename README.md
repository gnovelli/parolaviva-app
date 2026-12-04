# Parola Viva · Quotidiano

App mobile gratuita e contemplativa che porta ogni giorno la liturgia e la Parola di Dio: letture del giorno, Bibbia Martini, calendario liturgico, Lectio Divina guidata e piani di lettura. Nessuna registrazione, nessuna pubblicità, nessun tracciamento personale.

L'app non sostituisce il sito: rimanda sempre alla fonte, [parolaviva.art](https://parolaviva.art).

## Struttura

| Percorso | Contenuto |
|---|---|
| `frontend/` | App Expo (React Native, expo-router, TypeScript) |
| `CHANGELOG.md` | Versioni dell'app |

## Servizio API

L'app usa l'API pubblica `https://api.parolaviva.art`, che fa da cache e da proxy verso parolaviva.art. Il codice del servizio non è incluso nel repository pubblico. Per usare l'app non serve avviare nessun server.

## Requisiti

- Node.js e Yarn 1

## Avvio

```bash
cd frontend
yarn
cp .env.example .env        # EXPO_PUBLIC_BACKEND_URL: per default il servizio di produzione
npx expo start
```

## Licenze

Il codice di questo repository è rilasciato sotto **GNU GPL v3.0** (vedi `LICENSE`).

I contenuti mostrati dall'app non fanno parte del codice e hanno licenze proprie:

| Contenuto | Licenza |
|---|---|
| Testo biblico (Bibbia Martini, 1769–1781) | Pubblico dominio |
| Dati strutturati e calendario liturgico di parolaviva.art | CC-BY 4.0 — Giovanni Novelli, parolaviva.art |
| Meditazioni e contenuti contemplativi | © Giovanni Novelli, tutti i diritti riservati |

L'app non riproduce le meditazioni: mostra solo titolo, riferimento, tema e link alla pagina originale. Ogni condivisione riporta l'attribuzione "Bibbia Martini — parolaviva.art".

## Privacy

Preferenze e progressi restano sul dispositivo. Le statistiche d'uso sono contatori anonimi e aggregati per tipo di azione. Informativa: https://parolaviva.art/privacy-app
