const path = require("node:path");
const { test, expect } = require("@playwright/test");

// Isolate the shared focus behavior, including replacing and nesting modal panels.
// Production-form coverage uses the same module in AppShell.
test("nested business dialogs trap keyboard focus and restore the exact opener", async ({ page }) => {
  const base = "http://focus.example.test";
  const source = path.join(__dirname, "../src/layout/business-dialog-focus.mjs");
  await page.route(base + "/focus.mjs", (route) => route.fulfill({ path: source, contentType: "text/javascript" }));
  await page.route(base + "/", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <meta charset="utf-8">
    <header><button id="launch" aria-haspopup="dialog">打开单据</button></header>
    <main tabindex="-1"><button id="background">筛选记录</button></main>
    <script type="module">
      import { manageBusinessDialogFocus } from "./focus.mjs";
      const main = document.querySelector("main");
      manageBusinessDialogFocus(main);
      function openDialog(title, nested) {
        const panel = document.createElement("section");
        panel.className = "modal-panel";
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-modal", "true");
        panel.setAttribute("aria-label", title);
        panel.innerHTML = '<button aria-label="关闭">×</button><input aria-label="名称"><button disabled>保存</button>';
        panel.firstElementChild.onclick = () => panel.remove();
        if (nested) {
          const more = document.createElement("button");
          more.textContent = "打开明细";
          more.onclick = () => openDialog("明细", false);
          panel.append(more);
        }
        main.append(panel);
      }
      document.getElementById("launch").onclick = () => openDialog("单据", true);
    </script>` }));
  await page.goto(base + "/");
  const launch = page.getByRole("button", { name: "打开单据" });
  // A previous interaction inside the list must not replace a new opener in the header.
  await page.getByRole("button", { name: "筛选记录" }).click();
  await launch.focus();
  await page.keyboard.press("Enter");
  const parent = page.getByRole("dialog", { name: "单据" });
  const first = parent.getByRole("button", { name: "关闭" });
  const childTrigger = parent.getByRole("button", { name: "打开明细" });
  await expect(first).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(childTrigger).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await childTrigger.click();
  const child = page.getByRole("dialog", { name: "明细" });
  await expect(child.getByRole("button", { name: "关闭" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(child.getByRole("textbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(child).toHaveCount(0);
  await expect(childTrigger).toBeFocused();
  await first.click();
  await expect(launch).toBeFocused();
});
