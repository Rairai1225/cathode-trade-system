# WeChat mini program for tracking ternary cathode orders

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

Import this folder into WeChat DevTools, choose guest mode and open the simulator. You can view the home page, delivery progress, alerts, documents and the **About** page. The public configuration uses a guest identifier and reads fixed sample records stored locally. It runs without a company WeChat identifier, a login token or a backend service.

The home page uses the fictional NCM-D01 example. Open **Direct export** or **Carryover delivery** (delivery to another factory in China for further processing) to see the current stage, responsible department and document status. On the **About** page, the first four steps of the four-part system walkthrough explain what the other components do. The last four steps take you to pages inside this mini program. These are read-only views. Inventory changes and work performed on the other components stay with those components. This public version has not been retested on a physical phone or printer.

To run the unit tests, execute `node --test` in this folder using Node.js 22 or later. Mock data uses the `SIM-` prefix. The products, dates, balances and record IDs in the public examples are fictional.

<a id="preview"></a>

This screen shows the progress of a domestic transfer for the fictional product NCM-D01. It was compiled with the official WeChat developer tools and viewed in a 390 × 844 browser viewport.

![Read-only view of a domestic transfer in the WeChat mini program](../../docs/screenshots/en-wechat.png)
