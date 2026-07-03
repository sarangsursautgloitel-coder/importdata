const express = require("express");
const importRoute = require("./route/import.route");

const app = express();

app.use(express.json());

app.use("/", importRoute);

module.exports = app;