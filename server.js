const express = require("express");
const path = require("path");

const app = express();
const port = Number(process.env.PORT) || 3000;
const publicDirectory = path.join(__dirname, "public");

app.use(express.static(publicDirectory));

app.listen(port, () => {
  console.log(`GeoJSON Editor disponível em http://localhost:${port}`);
});
