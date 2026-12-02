"use strict";

const [major, minor, patch] = process.versions.node.split(".").map(Number);
const minimumVersion = [22, 12, 0];
const belowMinimum =
  major < minimumVersion[0] ||
  (major === minimumVersion[0] &&
    (minor < minimumVersion[1] ||
      (minor === minimumVersion[1] && patch < minimumVersion[2])));

if (belowMinimum) {
  console.error(
    `Node.js ${minimumVersion.join(".")} ou superior é necessário; versão atual: ${process.versions.node}.`
  );
  process.exit(1);
}

console.log(`Node.js ${process.versions.node} atende ao requisito mínimo.`);
