"use strict";

const fs = require("node:fs");
const path = require("node:path");

const releaseDirectory = path.join(__dirname, "..", "release");
const requiredExtensions = [".dmg", ".deb", ".exe"];
let failed = false;

for (const extension of requiredExtensions) {
  let matches = [];

  try {
    matches = fs.readdirSync(releaseDirectory)
      .filter((filename) => filename.toLowerCase().endsWith(extension));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  if (matches.length === 0) {
    console.error(`Artefato ausente: ${extension} em release/.`);
    failed = true;
    continue;
  }

  for (const filename of matches) {
    console.log(`Artefato encontrado: ${filename}`);
  }
}

if (failed) process.exit(1);
