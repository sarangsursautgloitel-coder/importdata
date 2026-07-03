const { db, pool } = require("../../db");
const { locations } = require("../../db/schema");
const { inArray } = require("drizzle-orm");
const { normalizeCell, normalize } = require("../utils/normalize");
const { deleteFileSafe, validateFileType } = require("../utils/file");
const { parseExcel } = require("../utils/excel");
const { buildDuplicateRowsReport, buildDuplicateEmailReport } = require("../utils/duplicate");
const { locationRow } = require("../../validators/importValidators");



/**
 * Validate and parse location rows from parsed Excel data
 * @param {Array} rows - Parsed rows from Excel
 * @returns {Object} - { valid: boolean, parsedRows: Array, validationErrors: Array }
 */
function validateLocationRows(rows) {
  const parsedRows = [];
  const validationErrors = [];

  for (const [i, row] of rows.entries()) {
    const email = normalizeCell(row, ["email", "Email", "EMAIL"]);
    const address = normalizeCell(row, ["address", "Address", "ADDRESS"]);
    const city = normalizeCell(row, ["city", "City", "CITY"]);
    const country = normalizeCell(row, ["country", "Country", "COUNTRY"]);

    const parsed = locationRow.safeParse({ email, address, city, country });
    if (!parsed.success) {
      validationErrors.push({ row: i + 2, issues: parsed.error.errors });
    } else {
      parsedRows.push({ email, address, city, country, row: i + 2 });
    }
  }

  return {
    valid: validationErrors.length === 0,
    parsedRows,
    validationErrors,
  };
}

/**
 * Identify file-level duplicates in location data
 * @param {Array} parsedRows - Validated rows with { email, address, city, country, row }
 * @returns {Object} - { uniqueRows, duplicateGroups, emailOccurrences }
 */
function identifyLocationDuplicates(parsedRows) {
  const locKeyFirstRow = new Map(); // locKey -> firstRowNumber
  const duplicateGroups = new Map(); // locKey -> { firstRow, duplicates: [] }
  const emailOccurrences = new Map(); // email -> array of row numbers
  const uniqueRows = [];

  for (const pr of parsedRows) {
    // Normalize fields for duplicate detection (case-insensitive)
    const locKey = `${pr.email}||${pr.address}||${pr.city}||${pr.country}`;

    if (locKeyFirstRow.has(locKey)) {
      const first = locKeyFirstRow.get(locKey);
      const grp = duplicateGroups.get(locKey) || { firstRow: first, duplicates: [] };
      grp.duplicates.push(pr.row);
      duplicateGroups.set(locKey, grp);
    } else {
      locKeyFirstRow.set(locKey, pr.row);
      uniqueRows.push(pr);
    }

    const arr = emailOccurrences.get(pr.email) || [];
    arr.push(pr.row);
    emailOccurrences.set(pr.email, arr);
  }

  return { uniqueRows, duplicateGroups, emailOccurrences };
}

/**
 * Main service function to import locations from Excel file
 * @param {Object} file - Express multer file object
 * @returns {Object} - { status: number, data: Object }
 */
async function importLocationService(file) {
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

    // Step 3: Validate location rows
    const validation = validateLocationRows(parseResult.rows);
    if (!validation.valid) {
      await deleteFileSafe(filePath);
      return {
        status: 422,
        data: { error: "Validation failed", details: validation.validationErrors },
      };
    }

    // Step 4: Identify file-level duplicates
    const { uniqueRows, duplicateGroups, emailOccurrences } =
      identifyLocationDuplicates(validation.parsedRows);

    const duplicateRowsReport = buildDuplicateRowsReport(duplicateGroups);
    const duplicateEmailReport = buildDuplicateEmailReport(emailOccurrences);

    if (uniqueRows.length === 0) {
      await deleteFileSafe(filePath);
      return { status: 400, data: { error: "No valid rows to import after deduplication" } };
    }

    // Step 5: Lookup users by email
    const emailArray = Array.from(new Set(uniqueRows.map((r) => r.email)));
    const emailArrayLower = emailArray.map((e) => normalize(e));
    const usersRes = await pool.query("SELECT id, email FROM users WHERE lower(email) = ANY($1)", [
      emailArrayLower,
    ]);
    const foundByEmail = new Map(
      usersRes.rows.map((r) => [normalize(r.email), r.id])
    );
    const missing = emailArrayLower.filter((e) => !foundByEmail.has(e));

    if (missing.length) {
      await deleteFileSafe(filePath);
      return {
        status: 422,
        data: { error: "Missing users for emails", missing },
      };
    }

    // Step 6: Prepare insert values
    const values = uniqueRows.map((r) => ({
      userId: foundByEmail.get(normalize(r.email)),
      address: r.address,
      city: r.city,
      country: r.country,
      row: r.row,
    }));

    // Step 7: Perform batch insert with deduplication check
    let inserted = 0;
    const skippedExisting = [];

    await db.transaction(async (tx) => {
      if (values.length === 0) return;

      // Fetch all existing locations for these users ONCE (not N+1)
      const userIds = Array.from(new Set(values.map((v) => v.userId)));
      const existingLocs = await tx
        .select({
          userId: locations.userId,
          address: locations.address,
          city: locations.city,
          country: locations.country,
        })
        .from(locations)
        .where(inArray(locations.userId, userIds));

      // Build Set for O(1) lookup (case-insensitive)
      const existingSet = new Set(
        existingLocs.map(
          (loc) =>
            `${loc.userId}||${normalize(loc.address)}||${normalize(loc.city)}||${normalize(loc.country)}`
        )
      );

      // Separate rows into batch insert and skip
      const toInsert = [];
      for (const v of values) {
        const key = `${v.userId}||${normalize(v.address)}||${normalize(v.city)}||${normalize(v.country)}`;
        if (existingSet.has(key)) {
          skippedExisting.push(v.row);
        } else {
          toInsert.push({
            userId: v.userId,
            address: v.address,
            city: v.city,
            country: v.country,
          });
        }
      }

      // Single batch insert (not 1 insert per row)
      if (toInsert.length > 0) {
        const result = await tx.insert(locations).values(toInsert).returning({ id: locations.id });
        inserted = Array.isArray(result) ? result.length : 0;
      }
    });

    await deleteFileSafe(filePath);

    return {
      status: 200,
      data: {
        message: "Locations import complete",
        summary: {
          inserted,
          skippedExisting,
          duplicates: duplicateRowsReport,
          duplicateEmails: duplicateEmailReport,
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
  importLocationService,
};
