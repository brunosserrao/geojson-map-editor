"use strict";

const fs = require("fs");
const path = require("path");
const png2icons = require("png2icons");
const sharp = require("sharp");

const projectDirectory = path.join(__dirname, "..");
const sourcePath = path.join(__dirname, "icon.png");
const iconDirectory = path.join(projectDirectory, "build", "icons");

async function generateIcons() {
  const squareIcon = await sharp(sourcePath)
    .resize(1024, 1024, {
      fit: "cover",
      position: "centre"
    })
    .png()
    .toBuffer();

  const ico = png2icons.createICO(
    squareIcon,
    png2icons.HERMITE,
    0,
    false,
    true
  );
  const icns = png2icons.createICNS(squareIcon, png2icons.HERMITE, 0);
  if (!ico || !icns) {
    throw new Error("Não foi possível converter a imagem nos formatos de ícone.");
  }

  const windowsDirectory = path.join(iconDirectory, "win");
  const macDirectory = path.join(iconDirectory, "mac");
  const linuxDirectory = path.join(iconDirectory, "png");
  await Promise.all([
    fs.promises.mkdir(windowsDirectory, { recursive: true }),
    fs.promises.mkdir(macDirectory, { recursive: true }),
    fs.promises.mkdir(linuxDirectory, { recursive: true })
  ]);
  await Promise.all([
    fs.promises.writeFile(path.join(windowsDirectory, "icon.ico"), ico),
    fs.promises.writeFile(path.join(macDirectory, "icon.icns"), icns)
  ]);

  for (const size of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) {
    const png = await sharp(squareIcon).resize(size, size).png().toBuffer();
    await fs.promises.writeFile(
      path.join(linuxDirectory, `${size}x${size}.png`),
      png
    );
  }

  console.log("Ícones gerados em build/icons.");
}

generateIcons().catch((error) => {
  console.error("Falha ao gerar ícones:", error);
  process.exitCode = 1;
});
