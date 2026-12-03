const { Prisma } = require("@prisma/client");
const { balanceAmount } = require("./p1-quantity-utils");

// Keep incompatible or unlabelled quantities visible as unresolved; the ledger
// owns the conversion rules and the original lines retain their recorded units.
function sumQuantities(rows, read, unit) {
  let total = new Prisma.Decimal(0);
  try {
    for (const row of rows) total = total.plus(balanceAmount(read(row), row.unit, unit, "业务明细"));
  } catch (error) {
    if (error.code === "BALANCE_RECONCILIATION_REQUIRED") return null;
    throw error;
  }
  return total.toNumber();
}

function quantityDifference(planned, posted) {
  if (planned == null || posted == null) return null;
  return new Prisma.Decimal(planned).minus(posted).toNumber();
}

module.exports = { sumQuantities, quantityDifference };
