require("dotenv").config();

module.exports = {
  schema: "./db/schema.js",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL || "postgres://postgres:password@localhost:5432/practice",
  },
};
