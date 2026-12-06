const express = require("express");
const path = require("path");

const app = express();
const port = Number(process.env.PORT) || 3000;
const browserDirectory = path.join(
  __dirname,
  "dist",
  "geojson-map-editor",
  "browser"
);

app.use(express.static(browserDirectory));

app.listen(port, () => {
  console.log(`GeoJSON Editor disponível em http://localhost:${port}`);
});
