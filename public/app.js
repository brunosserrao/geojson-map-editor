"use strict";

const WGS84 = "EPSG:4326";
const map = L.map("map", { zoomControl: false }).setView([-15, 20], 3);
let centerPolygonButton = null;
const featureLayer = L.geoJSON(null, {
  style: {
    color: "#237b55",
    weight: 2,
    fillColor: "#4aa778",
    fillOpacity: 0.24
  },
  pointToLayer: (_feature, latlng) =>
    L.circleMarker(latlng, {
      radius: 6,
      color: "#237b55",
      weight: 2,
      fillColor: "#fff",
      fillOpacity: 1
    })
}).addTo(map);
const editLayer = L.layerGroup().addTo(map);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const ZoomAndCenterControl = L.Control.Zoom.extend({
  onAdd(targetMap) {
    const container = L.Control.Zoom.prototype.onAdd.call(this, targetMap);
    centerPolygonButton = L.DomUtil.create(
      "a",
      "leaflet-control-zoom-center is-disabled",
      container
    );
    centerPolygonButton.href = "#";
    centerPolygonButton.title = "Centralizar polígono";
    centerPolygonButton.setAttribute("role", "button");
    centerPolygonButton.setAttribute("aria-label", "Centralizar polígono");
    centerPolygonButton.setAttribute("aria-disabled", "true");
    centerPolygonButton.tabIndex = -1;
    centerPolygonButton.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/></svg>';

    L.DomEvent.disableClickPropagation(centerPolygonButton);
    L.DomEvent.on(centerPolygonButton, "click", L.DomEvent.preventDefault);
    L.DomEvent.on(centerPolygonButton, "click", centerPolygons);
    return container;
  }
});
new ZoomAndCenterControl({ position: "bottomright" }).addTo(map);

const fileInput = document.getElementById("file-input");
const fileName = document.getElementById("file-name");
const crsLabel = document.getElementById("crs-label");
const featureCount = document.getElementById("feature-count");
const featureList = document.getElementById("feature-list");
const statusMessage = document.getElementById("status-message");
const editToggle = document.getElementById("edit-toggle");
const editLabel = document.getElementById("edit-label");
const moveToggle = document.getElementById("move-toggle");
const moveLabel = document.getElementById("move-label");
const exportButton = document.getElementById("export-button");
const mapHint = document.getElementById("map-hint");

let sourceData = null;
let sourceCrs = null;
let sourceCrsName = null;
let editing = false;
let moving = false;

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-error", isError);
}

function getCrsName(geojson) {
  const name = geojson && geojson.crs && geojson.crs.properties &&
    geojson.crs.properties.name;
  return typeof name === "string" && name.trim() ? name.trim() : "EPSG:4326";
}

function getProjection(crsName) {
  const normalized = crsName.toUpperCase();
  const epsgMatch = normalized.match(/EPSG(?::|::|\/|[^0-9]+)(\d{4,5})$/);
  const epsgCode = epsgMatch ? Number(epsgMatch[1]) : null;

  if (normalized.includes("CRS84") || normalized.includes("CRS:84")) {
    return { code: WGS84, label: "OGC:CRS84 (WGS 84)" };
  }
  if (epsgCode === 4326) {
    return { code: WGS84, label: "EPSG:4326 (WGS 84)" };
  }
  if (epsgCode === 3857 || epsgCode === 900913) {
    proj4.defs("EPSG:3857", "+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs +type=crs");
    return { code: "EPSG:3857", label: `EPSG:${epsgCode} (Web Mercator)` };
  }

  const utmMatch = epsgCode === null
    ? null
    : epsgCode.toString().match(/^(326|327)(\d{2})$/);
  if (utmMatch) {
    const zone = Number(utmMatch[2]);
    if (zone < 1 || zone > 60) {
      throw new Error(`Zona UTM inválida no CRS ${crsName}.`);
    }
    const code = `EPSG:${epsgCode}`;
    const hemisphere = utmMatch[1] === "327" ? " +south" : "";
    proj4.defs(code, `+proj=utm +zone=${zone}${hemisphere} +datum=WGS84 +units=m +no_defs +type=crs`);
    return { code, label: `${code} (UTM ${zone}${hemisphere ? "S" : "N"})` };
  }

  throw new Error(`CRS não suportado: ${crsName}. Use EPSG:4326, EPSG:3857 ou UTM WGS 84 (EPSG:326xx/327xx).`);
}

function transformPosition(position, fromCrs, toCrs) {
  if (!Array.isArray(position) || position.length < 2 ||
      !Number.isFinite(position[0]) || !Number.isFinite(position[1])) {
    throw new Error("O GeoJSON contém uma coordenada inválida.");
  }
  const [x, y] = fromCrs === toCrs
    ? [position[0], position[1]]
    : proj4(fromCrs, toCrs, [position[0], position[1]]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error("Não foi possível converter uma coordenada para o mapa.");
  }
  return [x, y, ...position.slice(2)];
}

function transformCoordinates(coordinates, fromCrs, toCrs) {
  if (!Array.isArray(coordinates)) {
    throw new Error("O GeoJSON contém uma geometria inválida.");
  }
  if (coordinates.length >= 2 && typeof coordinates[0] === "number") {
    return transformPosition(coordinates, fromCrs, toCrs);
  }
  return coordinates.map((child) => transformCoordinates(child, fromCrs, toCrs));
}

function transformGeometry(geometry, fromCrs, toCrs) {
  if (!geometry) return null;
  if (geometry.type === "GeometryCollection") {
    return {
      ...geometry,
      geometries: geometry.geometries.map((child) =>
        transformGeometry(child, fromCrs, toCrs))
    };
  }
  if (!geometry.coordinates) {
    throw new Error(`Tipo de geometria inválido: ${geometry.type || "desconhecido"}.`);
  }
  return {
    ...geometry,
    coordinates: transformCoordinates(geometry.coordinates, fromCrs, toCrs)
  };
}

function toDisplayData(data) {
  return {
    ...data,
    features: data.features.map((feature, index) => ({
      ...feature,
      _sourceFeatureIndex: index,
      geometry: transformGeometry(feature.geometry, sourceCrs, WGS84)
    }))
  };
}

function translateCoordinates(coordinates, deltaX, deltaY) {
  if (coordinates.length >= 2 && typeof coordinates[0] === "number") {
    return [
      coordinates[0] + deltaX,
      coordinates[1] + deltaY,
      ...coordinates.slice(2)
    ];
  }
  return coordinates.map((child) =>
    translateCoordinates(child, deltaX, deltaY));
}

function translateGeometry(geometry, deltaX, deltaY) {
  return {
    ...geometry,
    coordinates: translateCoordinates(geometry.coordinates, deltaX, deltaY)
  };
}

function toLeafletLatLngs(coordinates) {
  if (coordinates.length >= 2 && typeof coordinates[0] === "number") {
    const [longitude, latitude] =
      transformPosition(coordinates, sourceCrs, WGS84);
    return [latitude, longitude];
  }
  return coordinates.map(toLeafletLatLngs);
}

function isPolygonGeometry(geometry) {
  return geometry &&
    (geometry.type === "Polygon" || geometry.type === "MultiPolygon");
}

function updateCenterPolygonButton() {
  if (!centerPolygonButton) return;
  const hasPolygon = sourceData && sourceData.features.some((feature) =>
    isPolygonGeometry(feature.geometry));
  centerPolygonButton.setAttribute("aria-disabled", String(!hasPolygon));
  centerPolygonButton.tabIndex = hasPolygon ? 0 : -1;
  centerPolygonButton.classList.toggle("is-disabled", !hasPolygon);
}

function centerPolygons() {
  if (!sourceData) return;

  const bounds = L.latLngBounds([]);
  featureLayer.eachLayer((layer) => {
    const displayFeature = layer.feature;
    const featureIndex = displayFeature && displayFeature._sourceFeatureIndex;
    if (typeof featureIndex !== "number" ||
        !isPolygonGeometry(sourceData.features[featureIndex].geometry) ||
        typeof layer.getBounds !== "function") {
      return;
    }

    const polygonBounds = layer.getBounds();
    if (polygonBounds.isValid()) bounds.extend(polygonBounds);
  });

  if (!bounds.isValid()) return;
  map.fitBounds(bounds.pad(0.18), { maxZoom: 17 });
  setStatus("Polígono centralizado no mapa.");
}

function updateRenderedPolygon(featureIndex) {
  const geometry = sourceData.features[featureIndex].geometry;
  if (!isPolygonGeometry(geometry)) return;

  featureLayer.eachLayer((layer) => {
    const displayFeature = layer.feature;
    if (displayFeature &&
        displayFeature._sourceFeatureIndex === featureIndex &&
        typeof layer.setLatLngs === "function") {
      layer.setLatLngs(toLeafletLatLngs(geometry.coordinates));
    }
  });
}

function startPolygonDrag(event, layer, featureIndex) {
  if (!moving || editing || (event.originalEvent.button !== undefined &&
      event.originalEvent.button !== 0)) {
    return;
  }

  L.DomEvent.stopPropagation(event.originalEvent);
  event.originalEvent.preventDefault();

  const sourceFeature = sourceData.features[featureIndex];
  const originalGeometry = JSON.parse(JSON.stringify(sourceFeature.geometry));
  const start = transformPosition(
    [event.latlng.lng, event.latlng.lat],
    WGS84,
    sourceCrs
  );
  const mapWasDragging = map.dragging.enabled();
  let draggedGeometry = originalGeometry;

  map.dragging.disable();

  function onMouseMove(mouseEvent) {
    const pointer = map.mouseEventToLatLng(mouseEvent);
    const current = transformPosition(
      [pointer.lng, pointer.lat],
      WGS84,
      sourceCrs
    );
    draggedGeometry = translateGeometry(
      originalGeometry,
      current[0] - start[0],
      current[1] - start[1]
    );
    layer.setLatLngs(toLeafletLatLngs(draggedGeometry.coordinates));
  }

  function finishDrag() {
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", finishDrag);
    window.removeEventListener("blur", finishDrag);
    if (mapWasDragging) map.dragging.enable();
    sourceFeature.geometry = draggedGeometry;
    renderFeatures(false);
    setStatus("Polígono movido. Exporte o arquivo para salvar a nova posição.");
  }

  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("mouseup", finishDrag);
  window.addEventListener("blur", finishDrag, { once: true });
}

function addPositionHandles(positions, isRing, featureIndex) {
  if (!Array.isArray(positions) || positions.length === 0) return;
  const first = positions[0];
  const last = positions[positions.length - 1];
  const isClosed = isRing && positions.length > 1 &&
    first[0] === last[0] && first[1] === last[1];
  const end = isClosed ? positions.length - 1 : positions.length;

  for (let index = 0; index < end; index += 1) {
    const position = positions[index];
    const [longitude, latitude] = transformPosition(position, sourceCrs, WGS84);
    const marker = L.marker([latitude, longitude], {
      draggable: true,
      keyboard: true,
      title: "Arraste para mover este vértice",
      icon: L.divIcon({
        className: "",
        html: '<span class="vertex-marker"></span>',
        iconSize: [12, 12],
        iconAnchor: [6, 6]
      })
    });

    const updatePosition = (event) => {
      const { lat, lng } = event.target.getLatLng();
      const updated = transformPosition([lng, lat], WGS84, sourceCrs);
      position[0] = updated[0];
      position[1] = updated[1];
      if (isClosed && index === 0) {
        last[0] = updated[0];
        last[1] = updated[1];
      }
      updateRenderedPolygon(featureIndex);
    };

    marker.on("drag", updatePosition);
    marker.on("dragend", (event) => {
      updatePosition(event);
      setStatus("Vértice atualizado. Exporte o arquivo para salvar as alterações.");
    });
    marker.addTo(editLayer);
  }
}

function visitGeometryPositions(geometry, featureIndex) {
  if (!geometry) return;
  if (geometry.type === "GeometryCollection") {
    geometry.geometries.forEach((child) =>
      visitGeometryPositions(child, featureIndex));
    return;
  }

  const coordinates = geometry.coordinates;
  switch (geometry.type) {
    case "Point":
      addPositionHandles([coordinates], false, featureIndex);
      break;
    case "MultiPoint":
    case "LineString":
      addPositionHandles(coordinates, false, featureIndex);
      break;
    case "MultiLineString":
      coordinates.forEach((line) =>
        addPositionHandles(line, false, featureIndex));
      break;
    case "Polygon":
      coordinates.forEach((ring) =>
        addPositionHandles(ring, true, featureIndex));
      break;
    case "MultiPolygon":
      coordinates.forEach((polygon) =>
        polygon.forEach((ring) =>
          addPositionHandles(ring, true, featureIndex)));
      break;
    default:
      throw new Error(`Tipo de geometria não suportado: ${geometry.type || "desconhecido"}.`);
  }
}

function displayFeatureName(feature, index) {
  const properties = feature.properties || {};
  const name = properties.name || properties.id;
  return typeof name === "string" || typeof name === "number"
    ? String(name)
    : `Feição ${index + 1}`;
}

function renderFeatureList() {
  const features = sourceData.features;
  featureCount.textContent = `${features.length} ${features.length === 1 ? "feição carregada" : "feições carregadas"}`;
  featureList.replaceChildren();

  if (features.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Este arquivo não contém feições.";
    featureList.append(empty);
    return;
  }

  features.slice(0, 12).forEach((feature, index) => {
    const item = document.createElement("div");
    item.className = "feature-item";
    const name = document.createElement("span");
    name.className = "feature-name";
    name.textContent = displayFeatureName(feature, index);
    const type = document.createElement("span");
    type.className = "feature-type";
    type.textContent = (feature.geometry && feature.geometry.type) || "Sem geometria";
    item.append(name, type);
    featureList.append(item);
  });

  if (features.length > 12) {
    const more = document.createElement("p");
    more.className = "empty-state";
    more.textContent = `E mais ${features.length - 12} feições.`;
    featureList.append(more);
  }
}

function renderFeatures(fitBounds) {
  featureLayer.clearLayers();
  editLayer.clearLayers();
  const displayData = toDisplayData(sourceData);
  featureLayer.addData(displayData);

  if (moving) {
    featureLayer.eachLayer((layer) => {
      const displayFeature = layer.feature;
      const featureIndex = displayFeature && displayFeature._sourceFeatureIndex;
      if (typeof featureIndex !== "number" ||
          !isPolygonGeometry(sourceData.features[featureIndex].geometry)) {
        return;
      }
      layer.on("mousedown", (event) =>
        startPolygonDrag(event, layer, featureIndex));
    });
  }

  if (editing) {
    sourceData.features.forEach((feature, index) =>
      visitGeometryPositions(feature.geometry, index));
  }

  if (fitBounds) {
    const bounds = featureLayer.getBounds();
    if (bounds.isValid()) {
      map.fitBounds(bounds.pad(0.18), { maxZoom: 17 });
    }
  }
}

function updateModeControls() {
  editToggle.classList.toggle("is-active", editing);
  moveToggle.classList.toggle("is-active", moving);
  editLabel.textContent = editing ? "Desativar edição" : "Ativar edição";
  moveLabel.textContent = moving
    ? "Desativar movimento do polígono"
    : "Ativar movimento do polígono";
  map.getContainer().classList.toggle("move-mode", moving);

  if (moving) {
    mapHint.textContent = "Arraste o polígono para movê-lo sem alterar sua forma.";
  } else if (editing) {
    mapHint.textContent = "Arraste os vértices para reposicionar as geometrias.";
  } else if (sourceData) {
    mapHint.textContent = "Ative um modo de edição para modificar as feições.";
  }
}

function validateGeoJson(data) {
  if (!data || data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    throw new Error("O arquivo deve ser um GeoJSON do tipo FeatureCollection.");
  }
  data.features.forEach((feature, index) => {
    if (!feature || feature.type !== "Feature") {
      throw new Error(`A feição ${index + 1} não está em formato GeoJSON válido.`);
    }
  });
}

async function loadFile(file) {
  try {
    const parsed = JSON.parse(await file.text());
    validateGeoJson(parsed);
    const crsName = getCrsName(parsed);
    const projection = getProjection(crsName);

    sourceData = parsed;
    sourceCrs = projection.code;
    sourceCrsName = crsName;
    editing = false;
    moving = false;
    fileName.textContent = file.name;
    crsLabel.textContent = projection.label;
    editToggle.disabled = false;
    moveToggle.disabled = !parsed.features.some((feature) =>
      isPolygonGeometry(feature.geometry));
    exportButton.disabled = false;
    updateModeControls();
    renderFeatureList();
    renderFeatures(true);
    updateCenterPolygonButton();
    setStatus("Arquivo carregado. Escolha um modo para editar as feições.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Não foi possível abrir o arquivo.", true);
  }
}

function exportGeoJson() {
  if (!sourceData) return;
  const output = {
    ...sourceData,
    crs: sourceData.crs || {
      type: "name",
      properties: { name: sourceCrsName }
    }
  };
  const blob = new Blob([`${JSON.stringify(output, null, 2)}\n`], {
    type: "application/geo+json"
  });
  const url = URL.createObjectURL(blob);
  const download = document.createElement("a");
  download.href = url;
  download.download = `${fileName.textContent.replace(/\.(geo)?json$/i, "") || "geojson"}-editado.geojson`;
  document.body.append(download);
  download.click();
  download.remove();
  URL.revokeObjectURL(url);
  setStatus("GeoJSON exportado com as coordenadas atualizadas.");
}

fileInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) loadFile(file);
});

editToggle.addEventListener("click", () => {
  if (!sourceData) return;
  editing = !editing;
  if (editing) moving = false;
  updateModeControls();
  renderFeatures(false);
  setStatus(editing
    ? "Edição ativada. Arraste os pontos brancos para ajustar os vértices."
    : "Edição desativada.");
});

moveToggle.addEventListener("click", () => {
  if (!sourceData) return;
  moving = !moving;
  if (moving) editing = false;
  updateModeControls();
  renderFeatures(false);
  setStatus(moving
    ? "Movimento ativado. Arraste o polígono para ajustar sua posição."
    : "Movimento do polígono desativado.");
});

exportButton.addEventListener("click", exportGeoJson);
