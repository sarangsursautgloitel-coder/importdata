const { importUserService } = require("../services/index");

/**
 * Controller for importing users from Excel file
 * Delegates business logic to service layer
 */
exports.importUsers = async (req, res) => {
      console.log("Controller called");
  console.log(req.file);
  if (!req.file) {
    return res.status(400).json({ error: "File is required" });
  }

  const result = await importUserService(req.file);
     console.log(result);
  return res.status(result.status).json(result.data);
};
