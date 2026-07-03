require("dotenv").config();
const { Pool } = require("pg");
const { drizzle } = require("drizzle-orm/node-postgres");

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL || "postgres://postgres:password@localhost:5432/practice",
});

const db = drizzle(pool);

module.exports = { pool, db };
