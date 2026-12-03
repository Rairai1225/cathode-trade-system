import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import database from "../src/db.js";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const apiRoot = join(scriptDir, "..");

const jsFiles = [
  ...readdirSync(join(apiRoot, "src"))
    .filter((fileName) => fileName.endsWith(".js"))
    .map((fileName) => join("src", fileName)),
  join("prisma", "migrate.mjs"),
  join("prisma", "seed.mjs"),
  join("..", "..", "packages", "shared", "src", "business-enums.js"),
];

const testFiles = readdirSync(join(apiRoot, "src"))
  .filter((fileName) => fileName.endsWith(".test.mjs"))
  .map((fileName) => join("src", fileName));

function runNodeCheck(relativeFilePath) {
  const result = spawnSync("node", ["--check", relativeFilePath], {
    cwd: apiRoot,
    encoding: "utf8",
  });

  if (result.status !== 0) {
    process.stdout.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    throw new Error(`语法检查失败：${relativeFilePath}`);
  }
}

function runNodeTest(relativeFilePath) {
  const result = spawnSync("node", ["--test", relativeFilePath], {
    cwd: apiRoot,
    encoding: "utf8",
  });

  if (result.status !== 0) {
    process.stdout.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    throw new Error(`测试失败：${relativeFilePath}`);
  }
}

function checkSchemaFile() {
  const schemaPath = join(apiRoot, "prisma", "schema.prisma");
  if (!existsSync(schemaPath)) {
    throw new Error("缺少 Prisma schema 文件：prisma/schema.prisma");
  }

  const schema = readFileSync(schemaPath, "utf8");
  const requiredModels = [
    "User",
    "Customer",
    "CustomerSubjectRelation",
    "Contact",
    "Project",
    "ProcessingManual",
    "ManualDocumentChecklist",
    "Material",
    "ProductItem",
    "ManualBalanceItem",
    "ImportBatch",
    "InventoryMovement",
    "OutsourcingOrder",
    "OutsourcingIssueItem",
    "OutsourcingReturnItem",
    "ProductionRecord",
    "ProductionInputItem",
    "ProductionOutputItem",
    "ExportBatch",
    "ExportBatchItem",
    "ShippingNode",
    "InsuranceRecord",
    "QualityInspectionRelease",
    "RouteTemplate",
    "RouteTemplateStep",
    "ManualFlowRecord",
    "Consumption",
    "TaskItem",
    "RiskItem",
    "Attachment",
    "DictionaryItem",
    "QrObjectCode",
    "PackageRule",
    "ObjectStateRule",
    "SupplierLabelRecord",
    "InternalQrCode",
    "ScanEvent",
    "ScanEventConfirmation",
    "InventoryReversalRecord",
    "QrStatusChangeRecord",
  ];

  const missingModels = requiredModels.filter((model) => !schema.includes(`model ${model} `));
  if (missingModels.length) {
    throw new Error(`Prisma schema 缺少模型：${missingModels.join(", ")}`);
  }
}

async function checkDatabase() {
  const databasePath = join(apiRoot, "prisma", "dev.db");
  if (!existsSync(databasePath)) {
    throw new Error("缺少 SQLite 数据库文件，请先执行 npm run db:migrate");
  }

  const { prisma } = database;
  try {
    await prisma.$queryRawUnsafe("SELECT 1 AS ok");
    const tables = await prisma.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type = 'table'");
    const tableNames = new Set(tables.map((row) => row.name));
    const requiredTables = [
      "users",
      "customers",
      "customer_subject_relations",
      "contacts",
      "projects",
      "processing_manuals",
      "manual_document_checklists",
      "materials",
      "product_items",
      "manual_balance_items",
      "import_batches",
      "inventory_movements",
      "outsourcing_orders",
      "outsourcing_issue_items",
      "outsourcing_return_items",
      "production_records",
      "production_input_items",
      "production_output_items",
      "export_batches",
      "export_batch_items",
      "shipping_nodes",
      "insurance_records",
      "quality_inspection_releases",
      "route_templates",
      "route_template_steps",
      "manual_flow_records",
      "consumptions",
      "task_items",
      "risk_items",
      "attachments",
      "dictionary_items",
      "qr_object_codes",
      "package_rules",
      "object_state_rules",
      "supplier_label_records",
      "internal_qr_codes",
      "scan_events",
      "scan_event_confirmations",
      "inventory_reversal_records",
      "qr_status_change_records",
    ];
    const missingTables = requiredTables.filter((tableName) => !tableNames.has(tableName));
    if (missingTables.length) {
      throw new Error(`SQLite 数据库缺少表：${missingTables.join(", ")}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  for (const filePath of jsFiles) {
    runNodeCheck(filePath);
  }
  for (const filePath of testFiles) {
    runNodeTest(filePath);
  }
  checkSchemaFile();
  await checkDatabase();
  console.log("后端检查通过：代码语法、Prisma schema 文件和 SQLite 数据库均正常。");
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
