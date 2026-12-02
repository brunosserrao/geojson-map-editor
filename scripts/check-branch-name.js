"use strict";

const branch =
  process.env.BITBUCKET_PR_SOURCE_BRANCH ||
  process.env.BITBUCKET_BRANCH ||
  process.argv[2];

if (!branch) {
  console.error("Informe BITBUCKET_BRANCH ou passe o nome da branch.");
  process.exit(1);
}

const patterns = [
  /^(feature|bugfix|breaking)\/[a-z0-9][a-z0-9._-]*$/,
  /^release\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
];

if (!patterns.some((pattern) => pattern.test(branch))) {
  console.error(
    `Nome de branch inválido: "${branch}". Use feature/<slug>, bugfix/<slug>, breaking/<slug> ou release/vX.Y.Z.`
  );
  process.exit(1);
}

const releaseTypes = {
  feature: "MINOR",
  bugfix: "PATCH",
  breaking: "MAJOR"
};
const prefix = branch.split("/", 1)[0];

if (releaseTypes[prefix]) {
  console.log(`Branch ${prefix}: classifique o próximo release como ${releaseTypes[prefix]}.`);
} else {
  console.log(`Branch de preparação de release válida: ${branch}.`);
}
