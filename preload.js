"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", Object.freeze({
  saveGeoJson: (request) => ipcRenderer.invoke("geojson:save", request)
}));
