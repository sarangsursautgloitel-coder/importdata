const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

// ensure uploads folder exists
const uploadsDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
	destination: (req, file, cb) => cb(null, uploadsDir),
	filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});

const upload = multer({ storage });

const importUsers = require("./controllers/importUsers.controller");
const importLocations = require("./controllers/importLocations.controller");

const router = express.Router();

// separate endpoints for users and locations imports
router.post("/users-excel", upload.single("file"), importUsers.importUsers);
router.post("/locations-excel", upload.single("file"), importLocations.importLocations);

module.exports = router;
