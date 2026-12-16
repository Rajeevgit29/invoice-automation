# Invoice Automation

Take a photo of an invoice and it appears in your dashboard. AI reads the details, GST checks confirm that the numbers add up, and anything doubtful waits for a person.

![An invoice held for review because the total doesn't add up](docs/screenshots/review.png)

## How it works

1. **Upload:** take a photo on your phone, or upload an image or PDF.
2. **Read:** the AI extracts the supplier, date, invoice number, GSTINs, taxable value, taxes, total and line items.
3. **Check:** the app validates the GSTIN and confirms that the taxable value plus tax matches the total.
4. **Save or review:** invoices that pass every check are saved automatically. The rest stay in the review queue with the reasons listed.

## What this project adds to TaxHacker

This is a modified version of [TaxHacker](https://github.com/vas3k/TaxHacker) by Vasily Zubarev, which provides the base app: uploads, AI providers, transactions, dashboard and export. This version adds:

- **Automatic processing:** the AI starts right after upload, without a click
- **GST support:** invoice number, supplier and buyer GSTIN, taxable value, CGST, SGST, IGST and cess
- **Invoice checks:** GSTIN check character, tax rules and totals, in [`lib/gst.ts`](lib/gst.ts) and [`lib/invoice-review.ts`](lib/invoice-review.ts)
- **Review step:** only verified invoices are saved automatically, and problems are explained as you edit
- **Server-side AI keys:** keys are read from `.env` and never stored in the database or sent to the browser
- **Phone camera button** on the dashboard
- **Setup fixes:** database commands read `.env`, and the app starts on the documented port

## Run it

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

The AI key goes in `.env`: OpenAI, Google Gemini, Mistral or any OpenAI-compatible server, including local models. Restart the app after changing it.

To use your phone, connect it to the same Wi-Fi and open `http://<your computer's IP address>:7331`.

> **Security:** self-hosted mode has no login, so anyone on the same network can open the app. To allow only your own computer, run `npm start -- -H 127.0.0.1`.

## Limits

- Keep the review page open while invoices are being processed.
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
