const { join } = require("node:path");
const { PrismaClient } = require("@prisma/client");

// Always use this checkout's demo database, even if Node resolves dependencies from a parent.
const databasePath = join(__dirname, "..", "prisma", "dev.db");
const prisma = new PrismaClient({ datasourceUrl: `file:${databasePath}` });

module.exports = { prisma, databasePath };
