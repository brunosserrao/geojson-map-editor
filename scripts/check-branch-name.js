"use strict";

const branch =
  process.env.GITHUB_HEAD_REF ||
  process.env.GITHUB_REF_NAME ||
  process.argv[2];

if (!branch) {
  console.error("GITHUB_HEAD_REF ou GITHUB_REF_NAME não definidos; passe o nome da branch como argumento.");
  process.exit(1);
}

const patterns = [
  /^(feature|bugfix|breaking|hotfix)\/[a-z0-9][a-z0-9._-]*$/,
  /^release\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,
  /^support\/v\d+\.x$/
];

if (!patterns.some((pattern) => pattern.test(branch))) {
  console.error(
    `Nome de branch inválido: "${branch}". Use feature/<slug>, bugfix/<slug>, breaking/<slug>, hotfix/<slug>, support/vN.x ou release/vX.Y.Z.`
  );
  process.exit(1);
}

const releaseTypes = {
  feature: "MINOR",
  bugfix: "PATCH",
  breaking: "MAJOR",
  hotfix: "PATCH"
};
const prefix = branch.split("/", 1)[0];

if (releaseTypes[prefix]) {
  console.log(`Branch ${prefix}: classifique o próximo release como ${releaseTypes[prefix]}.`);
} else if (prefix === "support") {
  console.log(`Branch de manutenção ${branch}: aceita hotfix/<slug> e release/vX.Y.Z desta linha.`);
} else {
  console.log(`Branch de preparação de release válida: ${branch}.`);
}
