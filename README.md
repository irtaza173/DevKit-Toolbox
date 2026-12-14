# DevKit: Developer Toolbox

Everyday developer utilities in one fast, private web app. Everything runs in the browser, so tokens, payloads and test data never leave your machine.

**Live demo:** https://irtaza-devkit.vercel.app

## Tools

| Tool | What it does |
| --- | --- |
| JSON | Format, minify, sort keys and validate, with line and column for errors |
| JWT | Decode the header and payload and show `iat` / `nbf` / `exp` as readable dates, with an expiry warning |
| Encode | Unicode-safe Base64, Base64URL and URL encoding and decoding |
| Hash | SHA-1, SHA-256, SHA-384 and SHA-512 via the Web Crypto API, updated as you type |
| UUID | Bulk v4 UUIDs, optionally uppercase or without dashes |
| Timestamp | Unix seconds or milliseconds to and from local time, UTC and ISO 8601 |
| Regex | Live match highlighting with capture groups and indexes |

Each tool has a deep link, for example `/#jwt`.

## Tech

- TypeScript in strict mode with no runtime dependencies
- Vite for dev and build
- Web Crypto (`crypto.subtle`, `crypto.randomUUID`) and the Clipboard API
- Responsive dark UI written in plain CSS
- Deployed on Vercel

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check + production build to dist/
```

## License

MIT © Irtaza Nadeem
