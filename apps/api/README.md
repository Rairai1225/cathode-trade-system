# 本地演示 API

后端采用 Node.js 原生 HTTP、Prisma 6 和 SQLite。演示数据由代码从空库生成，代码可离线执行业务计算。首次安装依赖及首次生成 Prisma 客户端需要可用的依赖包与对应操作系统的 Prisma 引擎。

在项目根目录依次执行：

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run db:seed
npm --workspace apps/api run verify:demo
npm run dev:api
```

默认地址为 `http://127.0.0.1:3001/api/v1`。网页端在项目根目录另执行 `npm run dev:web`。只读账号为 `viewer@example.test`，演示口令为 `portfolio-demo`。会话签名密钥在进程启动时随机生成。服务只允许绑定本机回环地址。

编辑账号 `editor@example.test` 默认无法登录。如需在本机测试新增、确认或停用，可以在启动 API 的进程中设置 `PORTFOLIO_EDITOR_PASSWORD` 为自己选择的独立口令。公共演示口令不能用于编辑账号。公共账号可以做只读采购测算，业务写入统一由 API 拦截。

## 用一条业务链核查

| 打开 | 能核查的内容 |
|---|---|
| 订单 `DEMO-ORDER-01`、手册 `DEMO-MAN-01` | 演示正极 NCM-D01 的订单、手册、料件、库存与部分交付关联 |
| 委外单 `DEMO-OUT-01`、生产单 `DEMO-PROD-01` | 原料出库、中间料返还、生产投料、成品入库和出口出库对应的库存流水 |
| 料件 `DEMO-RAW-02`、检验报告 `DEMO-QC-02` | 同一料件的两版虚构单耗、同批次投料量与原样基含量、生产复核的在制量、回收量、已确认损耗和待核差额 |
| `DEMO-SUP-LABEL-01` 和内部二维码 | 从供应商包装记录回查来料批、换标、现场扫码和对应的作业申请 |

`verify:demo` 会启动临时回环 HTTP 服务，自行完成只读登录、写入拒绝、单耗对比、生产与质检联查和逐物料库存对账，然后释放端口。正常登录和被拒绝的演示登录会进入本地审计日志。

每份检出的数据文件固定在本项目的 `apps/api/prisma/dev.db`，无需填写数据库地址。再次播种会保留已有的演示操作。首次播种使用当天的 UTC 日期为基准，如需复现相同的日期和二维码，可先设置 `PORTFOLIO_DEMO_DATE=2026-11-30`。新库会独立生成主键，业务单号保持一致。所有企业、产品、计量系数、检测数值与凭证内容均为作品集虚构示例。
