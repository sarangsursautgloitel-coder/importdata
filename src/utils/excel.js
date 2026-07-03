const xlsx = require("xlsx");

/**
 * Read and parse Excel file
 * @param {string} filePath - Path to Excel file
 * @returns {Object} - { valid: boolean, error?: string, rows?: Array }
 */
function parseExcel(filePath) {
  try {
    const workbook = xlsx.readFile(filePath);

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return { valid: false, error: "Workbook has no sheets" };
    }

    const sheetName = workbook.SheetNames[0];
    const rows = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "" });

    if (!rows.length) {
      return { valid: false, error: "Excel file is empty" };
    }

    return { valid: true, rows };
  } catch (error) {
    return { valid: false, error: `Failed to parse Excel: ${error.message}` };
  }
}

module.exports = {
  parseExcel,
};
