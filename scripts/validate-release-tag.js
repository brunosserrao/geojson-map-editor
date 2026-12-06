"use strict";

const packageJson = require("../package.json");
const packageLock = require("../package-lock.json");
const tag = process.env.TAG || process.env.GITHUB_REF_NAME;
const semverPattern = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

if (!tag || !semverPattern.test(tag)) {
  console.error(`Tag SemVer inválida: "${tag || ""}". Esperado: vX.Y.Z.`);
  process.exit(1);
}

if (tag.slice(1) !== packageJson.version) {
  console.error(
    `A tag ${tag} não corresponde à versão ${packageJson.version} de package.json.`
  );
  process.exit(1);
}

if (
  packageLock.version !== packageJson.version ||
  packageLock.packages[""].version !== packageJson.version
) {
  console.error(
    "A versão de package-lock.json não corresponde à versão de package.json."
  );
  process.exit(1);
}

console.log(`Tag ${tag} corresponde à versão do package.json.`);
