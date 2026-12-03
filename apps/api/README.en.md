# Local demo backend (API)

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

The backend supplies order, stock and inspection records to the web app and Android handheld. It uses Node.js, Prisma 6 and SQLite. The first installation requires the npm packages and the Prisma engines for your computer. If they are not already cached, you will need an internet connection to download them. After installation and setup of the sample data, the calculations can run offline on your computer.

## First-time setup

From the project root, run these commands to prepare the database, check the examples and start the backend.

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm --workspace apps/api run verify:demo
npm run dev:api
```

Next time, run `npm run dev:api` to restart the backend. In a second terminal, run `npm run dev:web` from the same folder to start the web app.

## Connect and sign in

The API address is `http://127.0.0.1:3001/api/v1`. The service accepts connections only from the computer running it. Run `npm run dev:lan` for the steps to connect an Android emulator or a physical handheld. A physical device can connect by USB.

The web app defaults to the viewer account `viewer@example.test`, with demo password `portfolio-demo`. This account can view records and estimate purchase quantities. To save or confirm documents, use `editor@example.test`. To test the editor, set the `PORTFOLIO_EDITOR_PASSWORD` environment variable in the terminal where you start the backend. Choose a password different from the viewer password. Each time the backend starts, it generates a new key for validating sign-in sessions.

## Follow one order through its records

| Example records | What to check |
| --- | --- |
| Order `DEMO-ORDER-01` and handbook `DEMO-MAN-01` | Find the NCM-D01 cathode order. Check its customs handbook, raw materials, stock and quantity delivered. |
| Subcontract order `DEMO-OUT-01` and production order `DEMO-PROD-01` | Follow the raw materials sent to the partner plant, the intermediate product it returned, the material used in production, and the finished goods received into stock and dispatched. |
| Raw material `DEMO-RAW-02` and inspection report `DEMO-QC-02` | Compare two versions of unit consumption, the amount of this raw material needed per unit of finished product. Check the actual material input, the composition measured on the material as received, and the quantities still in production, recovered, confirmed as losses or awaiting investigation. |
| Supplier label `DEMO-SUP-LABEL-01` and the internal QR code | Start with the label on the supplier's packaging. Trace the incoming batch, replacement label, on-site scans and linked work request. |

`verify:demo` temporarily starts a backend that is accessible only on the local computer. It checks viewer permissions, raw material consumption, the inspection reports linked to each production batch and each material's stock. It closes the port when finished. Local logs record successful and failed demo sign-ins.

## Demo data

SQLite stores the database in `apps/api/prisma/dev.db`. No database address is required. The first `npm run db:seed` creates the sample records. Running it again on a prepared database preserves earlier demo activity.

The default sample date is the UTC date when the database is first prepared. To reproduce the dates and QR codes in another new database, set `PORTFOLIO_DEMO_DATE=2026-11-30` before the first seed. The new database generates its own internal record IDs and keeps the same business document numbers. All example companies, products, consumption factors, inspection results and supporting documents are fictional.
