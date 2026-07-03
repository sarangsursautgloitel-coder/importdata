const { db, pool } = require("../../db");
const { users } = require("../../db/schema");
const { eq } = require("drizzle-orm");
const { normalizeCell, normalize } = require("../utils/normalize");
const { deleteFileSafe, validateFileType } = require("../utils/file");
const { parseExcel } = require("../utils/excel");
const { buildDuplicateRowsReport } = require("../utils/duplicate");
const {  userRow } = require("../../validators/importValidators");



/**
 * Validate and parse user rows from parsed Excel data
 * @param {Array} rows - Parsed rows from Excel
 * @returns {Object} - { valid: boolean, parsedRows: Array, validationErrors: Array }
 */
function validateUserRows(rows) {
  const parsedRows = [];
  const validationErrors = [];

  for (const [i, row] of rows.entries()) {
    const name = normalizeCell(row, ["name", "Name", "NAME"]);
    const email = normalizeCell(row, ["email", "Email", "EMAIL"]);

    const parsed = userRow.safeParse({ name, email });
    if (!parsed.success) {
      validationErrors.push({ row: i + 2, issues: parsed.error.errors });
    } else {
      parsedRows.push({ name, email, row: i + 2 });
    }
  }

  return {
    valid: validationErrors.length === 0,
    parsedRows,
    validationErrors,
  };
}

/**
 * Identify file-level duplicates in user data
 * @param {Array} parsedRows - Validated rows with { name, email, row }
 * @returns {Object} - { uniqueRows, duplicateGroups }
 */
function identifyUserDuplicates(parsedRows) {
  const emailFirstRow = new Map(); // email (lower) -> firstRowNumber
  const duplicateGroups = new Map(); // email (lower) -> { firstRow, duplicates: [] }
  const uniqueRows = [];

  for (const pr of parsedRows) {
    if (emailFirstRow.has(pr.email)) {
      const first = emailFirstRow.get(pr.email);
      const grp = duplicateGroups.get(pr.email) || { firstRow: first, duplicates: [] };
      grp.duplicates.push(pr.row);
      duplicateGroups.set(pr.email, grp);
    } else {
      emailFirstRow.set(pr.email, pr.row);
      uniqueRows.push(pr);
    }
  }

  return { uniqueRows, duplicateGroups };
}

/**
 * Main service function to import users from Excel file
 * @param {Object} file - Express multer file object
 * @returns {Object} - { status: number, data: Object }
 */
async function importUserService(file) {
  const filePath = file.path;

  try {
    // Step 1: Validate file type
    const fileValidation = validateFileType(file);
    if (!fileValidation.valid) {
      await deleteFileSafe(filePath);
      return { status: 400, data: { error: fileValidation.error } };
    }

    // Step 2: Parse Excel file
    const parseResult = parseExcel(filePath);
    if (!parseResult.valid) {
      await deleteFileSafe(filePath);
      return { status: 400, data: { error: parseResult.error } };
    }

    // Step 3: Validate user rows
    const validation = validateUserRows(parseResult.rows);
    if (!validation.valid) {
      await deleteFileSafe(filePath);
      return {
        status: 422,
        data: { error: "Validation failed", details: validation.validationErrors },
      };
    }

    // Step 4: Identify file-level duplicates
    const { uniqueRows, duplicateGroups } = identifyUserDuplicates(validation.parsedRows);
    const duplicateRowsReport = buildDuplicateRowsReport(duplicateGroups);

    if (uniqueRows.length === 0) {
      await deleteFileSafe(filePath);
      return { status: 400, data: { error: "No valid rows to import after deduplication" } };
    }

    // Step 5: Perform upsert (insert or update) in a single transaction
    let inserted = 0;
    let updated = 0;

    await db.transaction(async (tx) => {
      // Fetch all existing users by email ONCE
      const emailArray = uniqueRows.map((r) => r.email);
      const query = `SELECT id, email FROM users WHERE lower(email) = ANY($1)`;
      const res = await pool.query(query, [emailArray.map((e) => normalize(e))]);
      const existingByEmail = new Map(
        res.rows.map((r) => [normalize(r.email), r])
      );

      // Separate inserts from updates
      const toInsert = [];
      const toUpdate = [];

      for (const row of uniqueRows) {
        if (existingByEmail.has(normalize(row.email))) {
          toUpdate.push(row);
        } else {
          toInsert.push({ name: row.name, email: row.email });
        }
      }

      // Single batch insert
      if (toInsert.length > 0) {
        const insertedRows = await tx.insert(users).values(toInsert).returning({ id: users.id });
        inserted = Array.isArray(insertedRows) ? insertedRows.length : 0;
      }

      // Batch updates
      if (toUpdate.length > 0) {
        for (const row of toUpdate) {
          await tx
            .update(users)
            .set({ name: row.name })
            .where(eq(users.email, row.email));
        }
        updated = toUpdate.length;
      }
    });

    await deleteFileSafe(filePath);

    return {
      status: 200,
      data: {
        message: "Users import complete",
        summary: {
          inserted,
          updated,
          duplicates: duplicateRowsReport,
        },
      },
    };
  } catch (error) {
    await deleteFileSafe(filePath);
    console.error(error);
    return {
      status: 500,
      data: {
        error: "Import failed",
        details: process.env.NODE_ENV === "development" ? error.stack : error.message,
      },
    };
  }
}


module.exports = {
  importUserService,
};
