# Invoice Automation

Take a photo of an invoice and it appears in your dashboard. AI reads the details, GST checks confirm that the numbers add up, and anything doubtful waits for a person.

![Dashboard with monthly income and expenses, a breakdown by category, and totals in rupees](docs/screenshots/dashboard.png)

*All screenshots use made-up sample data.*

## How it works

1. **Upload:** take a photo on your phone, or upload an image or PDF.
2. **Read:** the AI extracts the supplier, date, invoice number, GSTINs, taxable value, taxes, total and line items.
3. **Check:** the app validates the GSTIN and confirms that the taxable value plus tax matches the total.
4. **Save or review:** invoices that pass every check are saved automatically. The rest stay in the review queue with the reasons listed.

## Screenshots

**Review:** the app explains why an invoice was held. Here the AI misread the total.

![An invoice held for review because the taxable value plus tax doesn't match the total](docs/screenshots/review.png)

**Transactions:** every saved invoice, with search, filters and CSV export.

![Transactions table with supplier, date, category, total and invoice number](docs/screenshots/transactions.png)

**Phone:** open the camera straight from the dashboard.

<img src="docs/screenshots/phone.png" alt="Phone dashboard with a button to take a photo of an invoice" width="300">

## Architecture

![Architecture diagram. The browser uploads an invoice to the Next.js server, which stores the file and adds it to a Redis queue. A background worker takes it from the queue, asks the AI service to read it and checks the details. Invoices that pass are saved to PostgreSQL automatically, and the rest go to a person for review. The worker also writes a daily summary.](docs/architecture.png)

| Part | Code |
|---|---|
| Upload action | `app/(app)/files/actions.ts` |
| Redis queue | `lib/invoice-queue.ts` |
| Background worker | `worker/index.ts` and `lib/process-invoice.ts` |
| Recovery of missed invoices | `lib/requeue-invoices.ts` |
| Daily summary | `lib/daily-summary.ts` |
| Reading with AI | `ai/` |
| AI providers and keys | `lib/llm-config.ts` |
| Invoice checks | `lib/gst.ts` and `lib/invoice-review.ts` |
| Review page | `components/unsorted/analyze-form.tsx` |
| Save action | `app/(app)/unsorted/actions.ts` |
| Database | `prisma/schema.prisma` |

The diagram shows the main path only. Email import and currency conversion, which come from TaxHacker, are left out.

### How background processing works

1. An upload is stored, marked `queued` in PostgreSQL and added to a Redis queue.
2. The worker takes it from the queue, so it's processed even if the page is closed.
3. If the AI service is busy, the worker waits and tries again, up to 6 times. Other errors aren't retried, because each attempt costs money.
4. An invoice that passes every check is saved. Otherwise it waits for a person, with the reason.

PostgreSQL is the source of truth, and Redis only decides what runs next. Every minute the worker looks for invoices that should be in the queue but aren't, so nothing is lost if Redis or the worker stops. A status change is a single database update, so a person and the worker can't both save the same invoice.

To edit it, open [`docs/architecture.excalidraw`](docs/architecture.excalidraw) at [excalidraw.com](https://excalidraw.com), then export it as `docs/architecture.png`.

## What this project adds to TaxHacker

This is a modified version of [TaxHacker](https://github.com/vas3k/TaxHacker) by Vasily Zubarev, which provides the base app: uploads, AI providers, transactions, dashboard and export. This version adds:

- **Automatic processing:** the AI starts right after upload, without a click
- **Background worker:** invoices are read from a Redis queue, so you can close the page
- **Daily summary:** a scheduled job counts the invoices waiting for review and shows them on the dashboard
- **Docker setup:** one command starts the app, worker, Redis and PostgreSQL
- **GST support:** invoice number, supplier and buyer GSTIN, taxable value, CGST, SGST, IGST and cess
- **Invoice checks:** GSTIN check character, tax rules and totals, in [`lib/gst.ts`](lib/gst.ts) and [`lib/invoice-review.ts`](lib/invoice-review.ts)
- **Review step:** only verified invoices are saved automatically, and problems are explained as you edit
- **Server-side AI keys:** keys are read from `.env` and never stored in the database or sent to the browser
- **Phone camera button** on the dashboard
- **Indian number format:** rupees are shown in lakhs and crores
- **Setup fixes:** database commands read `.env`, and the app starts on the documented port

## Run it with Docker

You need Docker with Compose.

```bash
cp .env.example .env        # then set POSTGRES_PASSWORD, BETTER_AUTH_SECRET and one AI key
docker compose up -d --build
```

Open http://localhost:7331. The first build takes a few minutes. Use letters and numbers in `POSTGRES_PASSWORD`, because it becomes part of a web-style address. If port 7331 is in use, set `APP_PORT` in `.env`.

Your data is kept in the `data` and `pgdata` folders. To stop everything, run `docker compose down`. To see what the worker is doing, run `docker compose logs -f worker`.

## Run it without Docker

You need Node.js 26 and PostgreSQL 17 or later. To read PDFs, also install Ghostscript and GraphicsMagick (`brew install ghostscript graphicsmagick`).

```bash
npm install
cp .env.example .env        # then set DATABASE_URL, BETTER_AUTH_SECRET and one AI key
createdb taxhacker          # use the same name as in DATABASE_URL
npx prisma generate
npm run build
npm start
```

Open http://localhost:7331.

For background processing, install Redis (`brew install redis`), set `REDIS_URL="redis://localhost:6379"` in `.env`, and run these in two more terminals:

```bash
redis-server
npm run worker
```

Without `REDIS_URL` the app still works, but keep the review page open while invoices are being processed.

The AI key goes in `.env`: OpenAI, Google Gemini, Mistral or any OpenAI-compatible server, including local models. Restart the app after changing it.

To use your phone, connect it to the same Wi-Fi and open `http://<your computer's IP address>:7331`.

> **Security:** self-hosted mode has no login, so anyone on the same network can open the app. To allow only your own computer, run `npm start -- -H 127.0.0.1`. The Docker setup does this by default, so a phone can't connect to it.

## Limits

- If Redis is down during an upload, the upload takes a few seconds longer and processing starts within about two minutes.
- The daily summary is shown on the dashboard. It isn't sent by email.
- AI can misread an invoice. The checks catch numbers that don't add up, but not a wrong supplier name, for example.
- Invoices are sent to the AI provider you choose. Use a local model for confidential documents.
- Only regular taxpayer GSTINs are recognised. Other types, such as UIN holders, go to review.

## Tests

```bash
npm test
npm run lint
npx tsc --noEmit
```

## License

[MIT](LICENSE). The original TaxHacker code is copyright (c) 2025 Vasily Zubarev.
