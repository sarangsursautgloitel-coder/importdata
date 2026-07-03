/**
 * Normalize a value by trimming and converting to lowercase
 * @param {*} value - Value to normalize
 * @returns {string} - Normalized string
 */
function normalize(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Normalize multiple values by key from an object
 * @param {Object} row - Row object (e.g., from Excel)
 * @param {string[]} keys - Possible key names to check (case variations)
 * @returns {string} - First found value, normalized
 */
function normalizeCell(row, keys) {
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(row, k)) {
      return normalize(row[k]);
    }
  }
  return "";
}

module.exports = {
  normalize,
  normalizeCell,
};
