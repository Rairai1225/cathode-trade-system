function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const deviceCopy = {
  "PDA 网络访问排查": [
    "Handheld network diagnostics",
    "ハンディ端末の通信診断"
  ],
  "PDA 连接测试": [
    "Handheld connection test",
    "ハンディ端末の接続テスト"
  ],
  "如无法扫码输入，请先点击输入框。": [
    "If a scan does not appear, tap the input field first.",
    "読み取り結果が表示されない場合は、先に入力欄をタップしてください。"
  ],
  "当前前端地址": [
    "Page address",
    "ページのアドレス"
  ],
  "连接状态": [
    "Connection status",
    "接続状態"
  ],
  "尚未测试": [
    "Not tested",
    "未テスト"
  ],
  "重新测试连接": [
    "Test connection again",
    "接続を再テスト"
  ],
  "扫码输入框": [
    "Scan input",
    "スキャン入力欄"
  ],
  "请扫码或手动输入测试内容": [
    "Scan a code or enter a test value",
    "コードを読み取るかテスト用の値を入力"
  ],
  "扫码结果": [
    "Scan result",
    "スキャン結果"
  ],
  "等待扫码输入": [
    "Waiting for a scan",
    "読み取り待ち"
  ],
  "正在测试连接": [
    "Testing connection…",
    "接続をテスト中…"
  ],
  "连接成功": [
    "Connected",
    "接続しました"
  ],
  "连接失败：": [
    "Connection failed: ",
    "接続失敗："
  ],
  "健康检查返回失败": [
    "Health check failed",
    "ヘルスチェックに失敗しました"
  ],
  "无法请求健康检查": [
    "Could not reach the health endpoint",
    "ヘルスチェックに接続できませんでした"
  ],
  "服务时间": [
    "Server time",
    "サーバー時刻"
  ],
  "应用": [
    "Application",
    "アプリケーション"
  ],
  "环境": [
    "Environment",
    "環境"
  ],
  "数据库": [
    "Database",
    "データベース"
  ],
  "选择界面语言": [
    "Choose interface language",
    "表示言語を選択"
  ]
};

export function renderPdaTestHtml(configuredApi = "") {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title data-ui="PDA 连接测试">PDA 连接测试</title>
    <style>
      * { box-sizing: border-box; }
      body {
        background: #eef3f7;
        color: #172b3a;
        font-family: Arial, "Microsoft YaHei", sans-serif;
        margin: 0;
        padding: 18px;
      }
      .panel {
        background: #fff;
        border: 1px solid #d9e2ea;
        border-radius: 8px;
        margin: 0 auto;
        max-width: 920px;
        padding: 22px;
      }
      .device-language { float: right; display: inline-flex; align-items: center; justify-content: center; position: relative; min-width: 44px; min-height: 44px; }
      .device-language select { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }
      .device-language:focus-within { outline:2px solid #135c52; border-radius:6px; }
      .panel,.card,.value,h1,button { min-width:0; overflow-wrap:anywhere; }
      .eyebrow { color: #667789; font-size: 15px; font-weight: bold; margin: 0 0 8px; }
      h1 { font-size: 34px; margin: 0 0 8px; }
      .hint { color: #637282; font-size: 18px; font-weight: bold; margin: 0 0 18px; }
      .grid { display: block; }
      .card {
        background: #f8fafc;
        border: 1px solid #dfe7ef;
        border-radius: 8px;
        margin: 10px 0;
        padding: 14px;
      }
      .label { color: #637282; display: block; font-size: 14px; font-weight: bold; margin-bottom: 6px; }
      .value {
        color: #182f40;
        display: block;
        font-size: 17px;
        font-weight: bold;
        overflow-wrap: break-word;
      }
      .status { background: #f8fafc; border-color: #dfe7ef; }
      .status.success { background: #eefbf4; border-color: #b6e8ca; }
      .status.error { background: #fff3f0; border-color: #fac6bc; }
      button {
        background: #135c52;
        border: 0;
        border-radius: 7px;
        color: #fff;
        font-size: 18px;
        font-weight: bold;
        margin-top: 10px;
        padding: 12px 16px;
      }
      input {
        border: 2px solid #2f78c4;
        border-radius: 8px;
        color: #142c3e;
        font-size: 26px;
        min-height: 72px;
        padding: 16px;
        width: 100%;
      }
      input:focus { outline: 4px solid rgba(47, 120, 196, 0.16); }
      @media (min-width: 720px) {
        .grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); }
        .card { margin: 0; }
      }
    </style>
  </head>
  <body>
    <main class="panel">
      <label class="device-language"><span aria-hidden="true">🌐</span><select id="deviceLanguage" aria-label="选择界面语言"><option value="zh-CN">简体中文</option><option value="en">English</option><option value="ja">日本語</option></select></label>
      <p class="eyebrow" data-ui="PDA 网络访问排查">PDA 网络访问排查</p>
      <h1 data-ui="PDA 连接测试">PDA 连接测试</h1>
      <p class="hint" data-ui="如无法扫码输入，请先点击输入框。">如无法扫码输入，请先点击输入框。</p>

      <section class="grid">
        <div class="card"><span class="label" data-ui="当前前端地址">当前前端地址</span><span class="value" id="frontendAddress">-</span></div>
        <div class="card"><span class="label">API base URL</span><span class="value" id="apiBaseUrl">-</span></div>
        <div class="card"><span class="label">/api/health</span><span class="value" id="healthUrl">-</span></div>
      </section>

      <section class="card status" id="statusCard">
        <span class="label" data-ui="连接状态">连接状态</span>
        <span class="value" id="statusText">尚未测试</span>
        <button id="testButton" type="button" data-ui="重新测试连接">重新测试连接</button>
      </section>

      <section class="grid" id="healthDetail"></section>

      <label class="card" style="display:block;">
        <span class="label" data-ui="扫码输入框">扫码输入框</span>
        <input id="scanInput" autocomplete="off" placeholder="请扫码或手动输入测试内容" />
      </label>

      <section class="card">
        <span class="label" data-ui="扫码结果">扫码结果</span>
        <span class="value" id="scanResult">等待扫码输入</span>
      </section>
    </main>
    <script>
      (function () {
        var catalog = ${JSON.stringify(deviceCopy)};
        var language = "zh-CN", key = "cathode-trade-language", statusSource = "尚未测试", latestHealth = null;
        try { language = localStorage.getItem(key) || language; } catch (e) {}
        if (["en","ja","zh-CN"].indexOf(language)<0) language="zh-CN";
        function t(source) { return language === "zh-CN" || !catalog[source] ? source : catalog[source][language === "en" ? 0 : 1]; }
        function renderLanguage() {
          document.documentElement.lang=language;
          var nodes=document.querySelectorAll("[data-ui]");
          for (var i=0;i<nodes.length;i++) nodes[i].textContent=t(nodes[i].getAttribute("data-ui"));
          document.title=t("PDA 连接测试");
          var picker=document.getElementById("deviceLanguage");
          picker.value=language;picker.setAttribute("aria-label",t("选择界面语言"));
          input.placeholder=t("请扫码或手动输入测试内容");
          text("scanResult",input.value || t("等待扫码输入"));
          text("statusText",statusSource.indexOf("连接失败：")===0 ? t("连接失败：")+t(statusSource.slice(5)) : t(statusSource));
          if(latestHealth) detail.innerHTML=card(t("服务时间"),latestHealth.serverTime)+card(t("应用"),latestHealth.appName || latestHealth.version)+card(t("环境"),latestHealth.environment)+card(t("数据库"),latestHealth.database);
        }
        function text(id, value) {
          var node = document.getElementById(id);
          if (node) node.textContent = value || "-";
        }
        function card(label, value) {
          return '<div class="card"><span class="label">' + escape(label) + '</span><span class="value">' + escape(value || "-") + '</span></div>';
        }
        function escape(value) {
          return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
        }
        var protocol = window.location.protocol || "http:";
        var hostname = window.location.hostname || "127.0.0.1";
        var apiBaseUrl = ${JSON.stringify(configuredApi).replace(/</g,"\\u003c")} || protocol + "//" + hostname + ":3001/api/v1";
        var healthUrl = apiBaseUrl.split("/api/v1")[0] + "/api/health";
        var statusCard = document.getElementById("statusCard");
        var detail = document.getElementById("healthDetail");
        var input = document.getElementById("scanInput");

        text("frontendAddress", window.location.href);
        text("apiBaseUrl", apiBaseUrl);
        text("healthUrl", healthUrl);

        function setStatus(className, message) {
          statusCard.className = "card status " + className;
          statusSource=message; renderLanguage();
        }

        function focusInput() {
          setTimeout(function () {
            try { input.focus(); } catch (error) {}
          }, 0);
        }

        function testConnection() {
          setStatus("", "正在测试连接");
          var xhr = new XMLHttpRequest();
          xhr.open("GET", healthUrl, true);
          xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                var payload = JSON.parse(xhr.responseText);
                if (!payload.success) throw new Error("健康检查返回失败");
                var data = payload.data || {};
                setStatus("success", "连接成功");
                latestHealth=data;renderLanguage();
              } catch (error) {
                setStatus("error", "连接失败：" + error.message);
              }
            } else {
              setStatus("error", "连接失败：HTTP " + xhr.status);
            }
            focusInput();
          };
          xhr.onerror = function () {
            setStatus("error", "连接失败：无法请求健康检查");
            focusInput();
          };
          xhr.send();
        }

        document.getElementById("testButton").onclick = testConnection;
        input.oninput = function () {
          text("scanResult", input.value || t("等待扫码输入"));
        };
        document.getElementById("deviceLanguage").onchange=function(event){ language=event.target.value;try{localStorage.setItem(key,language);}catch(e){} renderLanguage(); };
        renderLanguage();
        testConnection();
        focusInput();
      })();
    </script>
  </body>
</html>`;
}

export { escapeHtml };
