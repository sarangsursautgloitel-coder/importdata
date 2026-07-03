const fs = require("fs/promises");

/**
 * Safely delete a file (ignore errors)
 * @param {string} filePath - Path to file to delete
 */
async function deleteFileSafe(filePath) {
  try {
    await fs.unlink(filePath);
  } catch (e) {
    // ignore
  }
}

/**
 * Validate uploaded file MIME type and extension
 * @param {Object} file - Express multer file object
 * @returns {Object} - { valid: boolean, error?: string }
 */
function validateFileType(file) {
  if (!file) {
    return { valid: false, error: "File is required" };
  }

  const mimetype = file.mimetype || "";
  const allowedMimes = [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "text/csv",
  ];

  if (!allowedMimes.includes(mimetype) && !file.originalname.match(/\.(xlsx|xls|csv)$/i)) {
    return { valid: false, error: "Unsupported file type. Use .xlsx, .xls, or .csv" };
  }

  return { valid: true };
}

module.exports = {
  deleteFileSafe,
  validateFileType,
};
