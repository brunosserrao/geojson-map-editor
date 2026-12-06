"use strict";

const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const appIndexPath = path.join(
  __dirname,
  "dist",
  "geojson-map-editor",
  "browser",
  "index.html"
);
const appPage = pathToFileURL(appIndexPath).href;

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: "GeoJSON Editor",
    icon: path.join(__dirname, "build", "icons", "png", "512x512.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.webContents.on("will-navigate", (event, navigationUrl) => {
    if (navigationUrl === appPage) return;
    event.preventDefault();
    if (navigationUrl.startsWith("https://")) {
      shell.openExternal(navigationUrl);
    }
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });

  window.loadFile(appIndexPath);
}

ipcMain.handle("geojson:save", async (event, request) => {
  if (event.senderFrame.url !== appPage) {
    throw new Error("Solicitação de salvamento não autorizada.");
  }
  if (!request || typeof request.contents !== "string" ||
      typeof request.filename !== "string") {
    throw new TypeError("Os dados para exportação são inválidos.");
  }

  const filename = path.basename(request.filename);
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: typeof request.dialogTitle === "string"
      ? request.dialogTitle
      : "Save GeoJSON",
    defaultPath: filename.endsWith(".geojson") ? filename : `${filename}.geojson`,
    filters: [
      { name: "GeoJSON", extensions: ["geojson", "json"] }
    ]
  });

  if (canceled || !filePath) return { canceled: true };

  await fs.promises.writeFile(filePath, request.contents, "utf8");
  return { canceled: false, filePath };
});

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
