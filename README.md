# 电池正极材料进料加工管理系统

[简体中文](README.md) · [English](README.en.md) · [日本語](README.ja.md)

[看实际界面](#screenshots) · [在浏览器里试用](#browser-trial) · [在自己电脑上运行](#quick-start)

这套系统帮助化工企业管理加工贸易，尤其适合生产三元锂电池正极材料的企业。在进料加工业务中，企业自行采购进口原料，再把原料加工成供出口的产品。以三元正极材料为例，工厂把硫酸镍、硫酸钴等原料送到合作工厂，制成前驱体（生产正极材料的中间品）。前驱体运回后，再与氢氧化锂混合、烧结，制成正极材料。

采购、仓库、生产、质量和关务人员可以按订单、批次或加工贸易手册查账。比如，合作工厂收到了多少原料、送回多少前驱体，这批成品检验合格了没有、交给了谁，办理海关手续还缺哪份资料。系统可分别记录成品直接出口和交给境内工厂继续加工的情况。公开版使用虚构订单演示，网页、安卓手持机和微信小程序各有分工。

<details>
<summary>English introduction · 日本語の紹介</summary>

**English**

This system helps chemical manufacturers manage processing trade in China. It is particularly suited to battery cathode manufacturers, especially those making ternary cathode materials. In this type of trade, a manufacturer buys and imports raw materials to make products for export. In the example, a partner plant processes nickel and cobalt sulfates into a precursor. The cathode plant takes the precursor back, mixes it with lithium hydroxide and fires the mixture to produce cathode material.

Purchasing, warehouse, production, quality and customs teams can look up records by order, batch or customs handbook. They can see how much material went to the partner plant, how much precursor came back, whether a batch passed inspection, who received it and which customs documents are still missing. Direct exports and deliveries to another plant in China for further processing are recorded separately. The web app, Android handheld and WeChat mini program demonstrate their respective tasks with fictional orders.

**日本語**

中国で加工貿易を行う化学メーカー向けの管理システムです。なかでも、リチウムイオン電池用の三元系正極材を製造する企業に適しています。中国の「進料加工」では、企業が自ら原料を買い付けて輸入し、輸出向けの製品に加工します。このデモでは、まず協力工場が硫酸ニッケルや硫酸コバルトなどを加工し、正極材の中間原料となる前駆体を製造します。正極材メーカーは戻ってきた前駆体を水酸化リチウムと混合し、焼成して正極材に仕上げます。

購買・倉庫・製造・品質管理・通関の各担当者は、受注番号、ロット、加工貿易手冊（税関に登録した原材料・製品の管理台帳）ごとに記録を確認できます。協力工場に渡した原料の量、戻ってきた前駆体の量、製品の検査結果や納品先、通関に必要な書類の不足を確認できます。直接輸出した製品と、中国国内の工場に引き渡してさらに加工する製品は区別して記録します。公開デモでは架空の注文を使い、Web、Android ハンディ端末、WeChat ミニプログラムの役割を確認できます。

</details>

<a id="screenshots"></a>

## 先看一张交付单

这家虚构的正极材料厂接了一笔 240 千克的订单，分两次交货。图中是第二次交付的 **125 千克**，收货方是境内另一家工厂，还缺交接凭据。点图可放大。桌面和手机视口展示的是同一张单据。

[![桌面网页中的第二张境内交付单，125 千克](docs/screenshots/zh-delivery-desktop.png)](docs/screenshots/zh-delivery-desktop.png)

[查看手机布局](docs/screenshots/zh-delivery-mobile.png) · [查看微信小程序的交付进度](miniapps/wechat-project-monitor/README.md#preview)

<a id="browser-trial"></a>

## 在浏览器里试用

1. [打开 GitHub 试用入口](https://codespaces.new/Rairai1225/cathode-trade-system?quickstart=1)，登录 GitHub，创建或恢复自己的 Codespace。它相当于一台临时电脑。
2. 在页面下方的终端输入 `npm run demo:browser`。第一次会安装组件、创建虚构订单并生成网页。等终端显示网页地址。
3. 在 **Ports（端口）** 中打开 **3000**。用登录页上的地球按钮选择语言，输入只读账号 `viewer@example.test` 和密码 `portfolio-demo`。
4. 登录后，点终端里的 **CASE-F01** 网址，直接打开示例手册。进入「海关资料包」，在缺少交接凭据的记录旁打开第二张境内交付单，核对 **125 千克**。按 Esc 或点关闭，回到原来的缺项。

试用使用独立的虚构数据。端口可见性保留 **Private（私有）**。结束时在终端按 Ctrl+C，再从 [GitHub 工作区列表](https://github.com/codespaces)停止工作区。Codespaces 使用你账户的额度。

## 第一次看，可以从这三个问题入手

| 想知道什么 | 去哪里看 | 示例中能查到什么 |
| --- | --- | --- |
| 今天有什么事要处理？ | 首页工作台 → 待办与异常 | 点开“逾期任务”或“高风险事项”，查看具体事项和负责人。数据还在读取时会显示“正在加载”。 |
| 每生产 1 千克产品，要用多少这种原料？ | 单耗管理 → 选择产品 `NCM-D01` 的 `V2` 记录和生产批次 `DEMO-PROD-01` | 这批产品产出 80 千克，其中一种原料用了 24 千克，每千克产品用这种原料 0.30 千克，这就是该原料的“单耗”。点开质检报告，还能看到这批原料的镍含量为 14%，24 千克原料里含镍 3.36 千克。 |
| 这本手册下有哪些收发货记录？ | 进料加工手册 → 打开已有手册 → 手册监管视图 → 库存流水 | 加工贸易手册记录这项业务向海关登记的原料和产品。沿这条路径打开库存流水，可以只看这本手册下每笔货物的名称、数量和收发情况。 |

<a id="quick-start"></a>

## 在自己的电脑上运行

在项目根目录（包含 `package.json` 的文件夹）运行以下命令。本项目已在 macOS arm64、Node.js 24.16、npm 11.13 环境验证。首次安装需能下载 npm 软件包和 Prisma 数据库引擎。下面的命令会安装依赖、创建本地 SQLite 演示数据库、写入示例数据，并启动后台服务。

```sh
npm ci --registry=https://registry.npmjs.org
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev:api
```

保留第一个终端，再开一个终端，进入同一目录并启动网页。

```sh
npm run dev:web
```

启动后打开[本机演示网页](http://127.0.0.1:3000/)。演示账号是 `viewer@example.test`，密码是 `portfolio-demo`。这个账号可以查看已有记录。网页使用 3000 端口，后台使用 3001 端口。

### 网页、手持机和小程序分别怎么用

| 使用的人 | 在哪一端做什么 |
| --- | --- |
| 采购、仓库、生产、质量、关务人员 | 在网页上按岗位权限登记和核对订单、手册、批次及收发记录。只读账号可查已有单据。 |
| 仓库或车间人员 | 在安卓手持机上扫码核对物料和批次。有相应权限的人可登记扫码作业。 |
| 需要了解进度的管理人员 | 在微信小程序查看交付进度、缺少的资料和待办。公开版使用虚构数据。 |

### 在安卓手持机上查看

先在电脑启动后台服务。安卓官方模拟器里，后台地址填 `http://10.0.2.2:3001`。使用真机时，可用 USB 线连接已开启 USB 调试的手持机，在设备上允许调试。电脑已安装 Android 调试工具（ADB）且只连接一台设备时，运行 `adb reverse tcp:3001 tcp:3001`，再在手持机里填 `http://127.0.0.1:3001`。结束后用 `adb reverse --remove tcp:3001` 取消转接。

公开演示账号可以扫码查看已登记的批次。保存扫码记录、提交入库或出库申请需要相应权限。设备设置、蓝牙打印和网络中断后的处理见[安卓手持机说明](apps/pda/README.md)。

### 切换界面语言

网页登录页和工作台右上角的地球按钮可切换简体中文、英语和日语。可以打开已有手册 `DEMO-MAN-01`，在详情窗口切换语言。字段名称会随语言切换，手册编号、数量和单位仍与原单一致。浏览器会记住上次选择。安卓手持扫码机和微信小程序可在各自的语言菜单中设置。

<a id="order-example"></a>

## 跟一笔订单走完两段加工

独立案例 `CASE-F01` 演示如何从进口原料，一直查到前驱体返厂、成品交付和交接回执。这里选用**境内结转交付**，即把产品交给境内另一家工厂继续加工。案例记录到境内交货为止。案例中的数量、日期和计算系数均为虚构。

完成上面的依赖安装和 `db:generate` 后，从项目根目录运行以下命令。需要 Node.js 24 和 Python 3。第一次运行时，请指定一个**尚未创建的目录**，脚本会创建目录和独立的演示数据库。以后要打开同一个案例，直接运行第二条命令即可。

```sh
node scripts/prepare-manual-case.mjs ../manual-case
node scripts/start-manual-case.mjs ../manual-case
```

打开[案例手册](http://127.0.0.1:3026/#/manual-overview?manualId=case-f01-manual)，使用上面的只读账号。macOS 用户也可以双击演练目录中的“启动首册案例.command”。在“销售订单”中查 `CASE-F01-ORDER`，可以看到订单为 240 千克，已分两次出库 95 和 125 千克，还差 20 千克。

| 想核对什么 | 操作和结果 |
| --- | --- |
| 原料是否到齐？ | 在“进口采购与在途”打开“分批到货与收货”。案例中，硫酸镍、硫酸钴、氢氧化锂分别实收 720、84、116 千克。展开记录可看收货时间和库位。同一批进口原料分给多条采购明细时，系统按登记顺序分配实收数量。缺少逐笔收货记录时，页面会提示核实。 |
| 合作工厂还欠多少前驱体？ | 在“外发委外工厂”打开这笔委外单。约定交回 225 千克，仓库已确认收到 225 千克，待收为零。送出去的原料数量在同一单据中单列。 |
| 第二次交货还缺什么？ | 在“手册监管视图”打开“海关资料包”，展开“出货资料（境内交付或直接出口）”，点击缺项旁的“查看该境内交付单”。第二笔交付单 `CASE-F01-DEL-B` 对应 **125 千克的境内交货**，待补的是交接凭据。在弹窗中核对 125 千克的出货明细，按 Esc 或点关闭，即可回到刚才那条缺项。 |
| 一笔出库记错了，怎样查更正记录？ | 在“库存流水”打开 `CASE-F01-MOVE-11`，选择“查看本笔冲正记录”。“冲正”是保留原记录，再用一笔方向相反的记录抵消它。只读账号可以查看，有操作权限的人员可发起申请，确认后才记账。 |

在“本周总结”选择“我的相关”，可以查看分给当前账号的报关或补资料事项。在“车间简化操作”，可以逐行核对单据数量、单位和库位。

## 用检测结果核对金属用量

同样重量的两批原料，所含金属的重量可能不同。单耗页保留了检测报告，可用以下两组示例核对。

- **钴** · 选择 `CO-V1`。两份来料检测报告算出的钴分别为 3.57 和 2.96 千克。第一期结束时剩余的 0.11 千克钴，也是第二期的期初数量。
- **锂** · 选择 `LI-V1`。湿料重 12.5 千克，水分为 2%，去掉水分后的原料含锂 8%。因此这批原料含锂 12.5 × 98% × 8% = 0.98 千克。对照生产和库存记录后，仍有 0.03 千克锂的去向需要核实。

手册余额使用每条明细登记时的单位计算。克、千克和吨可以换算。其他单位只有相同时才可相加。单位缺失或无法换算时，系统会提示核实，本笔变动不会记入余额。旧演示库升级时，系统会按现有物料或产品档案补上缺少的单位，对账前应与原登记资料逐笔核对。

## 开发与验证

各端的详细说明见[后台与演示数据](apps/api/README.md)、[安卓手持机](apps/pda/README.md)和[微信小程序](miniapps/wechat-project-monitor/README.md)。网页、后台、安卓手持扫码机和微信小程序分别在 `apps/web`、`apps/api`、`apps/pda` 和 `miniapps/wechat-project-monitor`。小程序可用游客设置和示例数据查看。手持机的实体扫码和打印效果需要在相应设备上确认。网站中仍在规划的功能会在菜单中标出。

完成演示数据库初始化后，可从项目根目录运行以下检查。

```sh
npm run check
npm --workspace apps/api run verify:demo
node apps/api/scripts/verify-material-continuity.mjs
node apps/api/scripts/verify-balance-units.mjs
```

`verify:demo` 会临时使用一个本机端口，检查只读账号权限、订单与单据的关联、库存余额，以及镍、钴、锂的检测数据。检查还会核对上一期的期末数量是否与下一期的期初数量一致。再次运行 `db:seed` 会保留已有演示操作。如需离线安装，先在同一操作系统和处理器架构上缓存本项目锁定的 npm 软件包，以及相同版本的 Prisma 数据库引擎。只缓存 npm 软件包，能完成安装，但首次生成数据库客户端时仍可能需要联网。

在 Apple 芯片的 Mac 上，可以复用已成功运行过本版本的引擎文件。先将下面两个路径换成实际位置，再运行命令，完成后继续执行上面的 `db:migrate` 和 `db:seed`。

```sh
npm ci --offline --registry=https://registry.npmjs.org
export PRISMA_SCHEMA_ENGINE_BINARY="/实际缓存目录/schema-engine-darwin-arm64"
export PRISMA_QUERY_ENGINE_LIBRARY="/实际缓存目录/libquery_engine-darwin-arm64.dylib.node"
npm run db:generate
```

建好 `CASE-F01` 案例后，下面的命令会在案例副本里新建一组业务记录，依次验证原料发出、前驱体返厂和领用、正极生产、质检放行和境内交付。

```sh
node apps/api/scripts/verify-first-manual-chain.mjs --snapshot ../manual-case/apps/api/prisma/dev.db
```

预期结果为 7 条库存流水。本次另出库 6 千克后，成品库存为 23 千克，这笔订单还需交付 14 千克。原案例保留运行前的数据。
