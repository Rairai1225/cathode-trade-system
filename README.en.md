# Processing trade for battery cathode materials

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

[View screenshots](#screenshots) · [Try the system in your browser](#browser-trial) · [Run it on your computer](#quick-start)

This system helps chemical manufacturers manage processing trade in China. It is particularly suited to battery cathode manufacturers, especially those making ternary cathode materials. In this form of trade, the manufacturer buys and imports raw materials to make products for export. In the example, a partner plant turns nickel sulfate and cobalt sulfate into a precursor, an intermediate material used to make the cathode. The cathode plant takes the precursor back, mixes it with lithium hydroxide and fires the mixture to produce cathode material.

Purchasing, warehouse, production, quality and customs teams can look up records by order, batch or customs handbook. The handbook lists the materials and products registered with customs. Teams can see how much material the partner received, how much precursor came back, whether a batch passed inspection, who received it and which documents are still missing. The system records direct exports and deliveries to another plant in China for further processing separately. The public demo uses fictional orders.

<a id="screenshots"></a>

## Inside a delivery record

The fictional cathode plant received a 240 kg order and made two deliveries. The second shipment, shown here, was **125 kg**. It went to another plant in China for further processing. The handover receipt is still missing. Select the screenshot to enlarge it. The desktop and phone layouts show the same record.

[![Desktop view of the second domestic delivery, 125 kg](docs/screenshots/en-delivery-desktop.png)](docs/screenshots/en-delivery-desktop.png)

[View the phone layout](docs/screenshots/en-delivery-mobile.png) · [View delivery progress in the WeChat mini program](miniapps/wechat-project-monitor/README.en.md#preview)

<a id="browser-trial"></a>

## Try the system in your browser

1. [Open the trial on GitHub](https://codespaces.new/Rairai1225/cathode-trade-system?quickstart=1), sign in to GitHub, and create or resume your own codespace. This gives you a temporary computer in the browser.
2. In the terminal at the bottom, enter `npm run demo:browser`. On the first run, it installs the required software, creates the fictional order and builds the web app. Wait for the trial URL.
3. Open port **3000** in the **Ports** tab. Use the globe on the sign-in page to choose your language. Sign in with the read-only account `viewer@example.test` and password `portfolio-demo`.
4. After signing in, follow the **CASE-F01** URL in the terminal to open the example handbook. Open **Customs document pack**. Next to the missing handover receipt, open the second domestic delivery and check the **125 kg** quantity. Press Esc or select Close to return to the same missing item.

The trial uses its own fictional data. Leave the forwarded port set to **Private**. When finished, press Ctrl+C in the terminal and stop your codespace from [your GitHub codespaces](https://github.com/codespaces). Codespaces usage counts towards your account’s allowance.

## Three things to try first

| Question | Where to go | What to look for |
| --- | --- | --- |
| What needs attention today? | **Work dashboard → Actions and exceptions** | Open **Overdue tasks** or **High-risk items** to see what needs doing and who is responsible. A loading message appears while the data is being read. |
| How much of this raw material goes into 1 kg of product? | **Unit consumption**. Select version `V2` for product `NCM-D01` and production batch `DEMO-PROD-01`. | The batch yielded 80 kg of product and used 24 kg of this raw material, or 0.30 kg per kg of product. The inspection report shows that the material contained 14% nickel, so the 24 kg contained 3.36 kg of nickel. |
| Which goods were received or issued under one handbook? | Go to **Processing trade handbook**, open an existing handbook, then select **Handbook monitoring → Inventory movements**. | Check each material or product, the quantity received or issued and the direction of movement. The list is filtered to that handbook. |

<a id="quick-start"></a>

## Run the system on your computer

Open a terminal in the project root, the folder containing `package.json`. The demo has been tested on an Apple silicon Mac (macOS arm64) with Node.js 24.16 and npm 11.13. The first installation needs access to the npm packages and the Prisma database engines. Run these commands to install the packages, create a local SQLite demo database, add the sample records and start the backend.

```sh
npm ci --registry=https://registry.npmjs.org
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev:api
```

Leave that terminal open. In a second terminal, go to the same folder and start the web app.

```sh
npm run dev:web
```

Open the [local web app](http://127.0.0.1:3000/). Sign in with `viewer@example.test` and the password `portfolio-demo` to view existing records. The web app uses port 3000 and the backend uses port 3001.

### Who uses each part?

| Who | What they do |
| --- | --- |
| Purchasing, warehouse, production, quality and customs staff | Use the web app to record or check orders, handbooks, batches, receipts and issues. Permissions depend on the user's role. The viewer account can open existing documents. |
| Warehouse and shop-floor staff | Use the Android handheld to scan labels and check the material and batch. Users with the relevant permissions can record scan activity. |
| Managers tracking progress | Use the WeChat mini program to view deliveries, missing documents and outstanding tasks. The public demo uses fictional data. |

### Connect an Android handheld

Start the backend on your computer. In the official Android emulator, enter `http://10.0.2.2:3001` as the backend address. For a physical handheld, enable USB debugging, connect the USB cable and accept the debugging prompt on the device. With Android Debug Bridge (ADB) installed and just one device connected, run `adb reverse tcp:3001 tcp:3001` on the computer, then enter `http://127.0.0.1:3001` on the handheld. Run `adb reverse --remove tcp:3001` when finished.

The public viewer account can look up registered batches by scanning their labels. Saving a scan or submitting a stock receipt or issue request requires the relevant permissions. See the [Android handheld guide](apps/pda/README.en.md) for setup, Bluetooth printing and what to do after a connection drops.

### Change the interface language

Use the globe at the top right of the web sign-in page or dashboard to switch between Simplified Chinese, English and Japanese. Open handbook `DEMO-MAN-01` and switch languages with the details open. The field labels change language. The handbook number, quantities and units stay as recorded. The browser remembers your choice. The Android handheld and WeChat mini program each have their own language menu.

<a id="order-example"></a>

## Follow one order through two plants

The separate `CASE-F01` example follows imported materials to the partner plant, the return of the precursor, delivery of the finished cathode and the handover receipt. The customer is another plant in China that will process the material further. This example ends at domestic delivery. Quantities, dates and calculation factors are fictional.

After installing the dependencies and running `db:generate`, run the following from the project root. You need Node.js 24 and Python 3. For the first command, choose a folder that **does not exist yet**. The script creates it and builds a separate demo database there. To reopen the same case later, run just the second command.

```sh
node scripts/prepare-manual-case.mjs ../manual-case
node scripts/start-manual-case.mjs ../manual-case
```

Open the [case handbook](http://127.0.0.1:3026/#/manual-overview?manualId=case-f01-manual) and sign in with the viewer account above. On macOS, you can also double-click `启动首册案例.command` in the case folder. In **Sales orders**, look up `CASE-F01-ORDER`. The customer ordered 240 kg. The plant dispatched 95 kg and 125 kg in two shipments, leaving 20 kg to deliver.

| Question | Steps and expected result |
| --- | --- |
| Did all the raw materials arrive? | Under **Import procurement and transit**, open **Split deliveries and receipts**. The warehouse received 720 kg of nickel sulfate, 84 kg of cobalt sulfate and 116 kg of lithium hydroxide. Expand a record to see the receipt time and storage location. When one incoming batch covers several purchase lines, the system assigns the quantities in the order the lines were recorded. Missing individual receipt records are flagged for review. |
| How much precursor does the partner plant still owe? | Open the order under **Subcontract processing**. The partner agreed to return 225 kg and the warehouse confirmed receipt of all 225 kg. The quantity outstanding is zero. The same order lists the raw materials sent to the partner separately. |
| What is missing from the second delivery? | From **Handbook monitoring**, open **Customs document pack**, expand **Shipping documents (domestic delivery or direct export)** and select **View this domestic delivery** beside the missing item. Delivery `CASE-F01-DEL-B` covers **125 kg delivered within China**. The missing document is the handover receipt. Check the 125 kg shipment in the dialog, then press Esc or select **Close** to return to the same missing item. |
| How can I trace a correction to a stock issue? | Open movement `CASE-F01-MOVE-11` in **Inventory movements** and select **View reversals for this movement**. A reversal keeps the original entry and posts an equal movement in the opposite direction. The viewer can inspect it. An authorized user can request a reversal, which is posted when confirmed. |

Under **Weekly report**, choose **My records** to see customs or missing-document tasks assigned to the signed-in account. **Shop-floor tasks** shows quantities, units and storage locations line by line.

## Check metal quantities against inspection reports

Two batches of the same weight may contain different amounts of metal. Open the inspection reports in **Unit consumption** and compare these examples.

- **Cobalt.** Select `CO-V1`. The two incoming-material reports give 3.57 kg and 2.96 kg of cobalt respectively. The 0.11 kg of cobalt left at the end of the first period carries forward as the opening quantity of the second.
- **Lithium.** Select `LI-V1`. The 12.5 kg of wet material contains 2% moisture. Lithium makes up 8% of the dry material. The batch contains 12.5 × 98% × 8% = 0.98 kg of lithium. After checking the production and inventory records, 0.03 kg of lithium still needs to be accounted for.

Each handbook line uses its recorded unit to calculate the balance. The system converts grams, kilograms and metric tonnes. Other units can be added only when they match. If a unit is missing or cannot be converted, the movement is flagged for review and excluded from the balance. When an older demo database is upgraded, missing units are filled from the current material or product records. Check each against the original registration before reconciling the balance.

## Development and verification

The web app lives in `apps/web`. The [backend guide](apps/api/README.en.md), [Android handheld guide](apps/pda/README.en.md) and [WeChat mini program guide](miniapps/wechat-project-monitor/README.en.md) cover the other components in their respective folders. The mini program runs with guest settings and sample data. Physical scanning and printing need to be checked on the corresponding devices. The web menu identifies features that are still planned.

After preparing the demo database, run the following checks from the project root.

```sh
npm run check
npm --workspace apps/api run verify:demo
node apps/api/scripts/verify-material-continuity.mjs
node apps/api/scripts/verify-balance-units.mjs
```

`verify:demo` temporarily opens a local port. It checks viewer permissions, links between orders and documents, stock balances and the nickel, cobalt and lithium inspection data. It also checks that one period's closing quantity matches the next period's opening quantity. Running `db:seed` again preserves earlier demo activity.

For offline installation, cache both the locked npm packages and the matching Prisma database engines on the same operating system and processor architecture. With only the npm packages cached, installation can finish, but the first database client generation may still need internet access. On an Apple silicon Mac, you can reuse the engine files from a working installation of the same version. Replace both example paths below with the actual paths. Then run `db:migrate` and `db:seed` as shown above.

```sh
npm ci --offline --registry=https://registry.npmjs.org
export PRISMA_SCHEMA_ENGINE_BINARY="/path/to/cache/schema-engine-darwin-arm64"
export PRISMA_QUERY_ENGINE_LIBRARY="/path/to/cache/libquery_engine-darwin-arm64.dylib.node"
npm run db:generate
```

Once `CASE-F01` is ready, run the following command to create a new set of records in a **copy** of the case. It checks raw material dispatch, precursor return and use, cathode production, quality release and domestic delivery in sequence.

```sh
node apps/api/scripts/verify-first-manual-chain.mjs --snapshot ../manual-case/apps/api/prisma/dev.db
```

Expect 7 inventory movements. After the extra 6 kg shipment, 23 kg of finished goods remains in stock and 14 kg remains to deliver on the order. The original case retains its data from before the check.
