/**
 * Build duplicate groups report from duplicateGroups Map
 * @param {Map} duplicateGroups - Map of locKey -> { firstRow, duplicates: [] }
 * @returns {Array} - Array of { firstRow, duplicates }
 */
function buildDuplicateRowsReport(duplicateGroups) {
  const report = [];
  for (const { firstRow, duplicates } of duplicateGroups.values()) {
    report.push({ firstRow, duplicates });
  }
  return report;
}

/**
 * Build email occurrences report
 * @param {Map} emailOccurrences - Map of email -> array of row numbers
 * @returns {Object} - Object mapping email to row numbers (only duplicates)
 */
function buildDuplicateEmailReport(emailOccurrences) {
  const report = {};
  for (const [email, occurrences] of emailOccurrences.entries()) {
    if (occurrences.length > 1) {
      report[email] = occurrences;
    }
  }
  return report;
}

module.exports = {
  buildDuplicateRowsReport,
  buildDuplicateEmailReport,
};
