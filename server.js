const express = require("express");
const path = require("path");

const app = express();
const port = Number(process.env.PORT) || 3000;
const publicDirectory = path.join(__dirname, "public");

app.use(
  "/node_modules/leaflet/dist",
  express.static(path.join(__dirname, "node_modules", "leaflet", "dist"))
);
app.use(
  "/node_modules/leaflet-draw/dist",
  express.static(path.join(__dirname, "node_modules", "leaflet-draw", "dist"))
);
app.use(
  "/node_modules/proj4/dist",
  express.static(path.join(__dirname, "node_modules", "proj4", "dist"))
);
app.use(express.static(publicDirectory));

app.listen(port, () => {
  console.log(`GeoJSON Editor disponível em http://localhost:${port}`);
});
