const { importLocationService } = require("../services/index");


/**
 * Controller for importing locations from Excel file
 * Delegates business logic to service layer
 */
exports.importLocations = async (req, res) => {
    console.log("Controller called");
  console.log(req.file);
  if (!req.file) {
    return res.status(400).json({ error: "File is required" });
  }

  const result = await importLocationService(req.file);

  console.log(result);

  return res.status(result.status).json(result.data);
};
