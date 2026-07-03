const express = require("express");
const router = express.Router();

const upload = require("../middleware/upload"); // <-- Multer middleware
const { importLocations } = require("../controllers/importLocations.controller");
const { importUsers } = require("../controllers/importUsers.controller");
router.post("/location",upload.single("file"), importLocations);

router.post("/user", upload.single("file"), importUsers);


router.get("/test", (req, res) => {
  res.send("Import route working");
});

module.exports = router;