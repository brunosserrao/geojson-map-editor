"use strict";

const WGS84 = "EPSG:4326";
const map = L.map("map", { zoomControl: false }).setView([-15, 20], 3);
let centerPolygonButton = null;
let drawPolygonButton = null;
let deletePolygonButton = null;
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
    const drawToolsContainer = L.DomUtil.create(
      "div",
      "leaflet-draw-toolbar leaflet-draw-toolbar-top",
      container
    );
    centerPolygonButton = L.DomUtil.create(
      "a",
      "leaflet-control-zoom-center is-disabled leaflet-draw-draw-marker",
      drawToolsContainer
    );
    centerPolygonButton.href = "#";
    centerPolygonButton.title = "Centralizar polígono";
    centerPolygonButton.setAttribute("role", "button");
    centerPolygonButton.setAttribute("aria-label", "Centralizar polígono");
    centerPolygonButton.setAttribute("aria-disabled", "true");
    centerPolygonButton.tabIndex = -1;

    L.DomEvent.disableClickPropagation(centerPolygonButton);
    L.DomEvent.on(centerPolygonButton, "click", L.DomEvent.preventDefault);
    L.DomEvent.on(centerPolygonButton, "click", centerPolygons);

    drawPolygonButton = L.DomUtil.create(
      "a",
      "leaflet-control-zoom-action leaflet-draw-draw-polygon leaflet-control-zoom-draw",
      drawToolsContainer
    );
    drawPolygonButton.href = "#";
    drawPolygonButton.title = "Desenhar polígono";
    drawPolygonButton.setAttribute("role", "button");
    drawPolygonButton.setAttribute("aria-label", "Desenhar polígono");
    L.DomEvent.disableClickPropagation(drawPolygonButton);
    L.DomEvent.on(drawPolygonButton, "click", L.DomEvent.preventDefault);
    L.DomEvent.on(drawPolygonButton, "click", () => {
      if (drawPolygonButton.getAttribute("aria-disabled") !== "true") {
        startDrawingMode();
      }
    });

    deletePolygonButton = L.DomUtil.create(
      "a",
      "leaflet-control-zoom-action leaflet-draw-edit-remove",
      drawToolsContainer
    );
    deletePolygonButton.href = "#";
    deletePolygonButton.title = "Excluir polígono selecionado";
    deletePolygonButton.setAttribute("role", "button");
    deletePolygonButton.setAttribute(
      "aria-label",
      "Excluir polígono selecionado"
    );
    L.DomEvent.disableClickPropagation(deletePolygonButton);
    L.DomEvent.on(deletePolygonButton, "click", L.DomEvent.preventDefault);
    L.DomEvent.on(deletePolygonButton, "click", () => {
      if (deletePolygonButton.getAttribute("aria-disabled") !== "true") {
        deleteSelectedPolygon();
      }
    });

    return container;
  }
});
new ZoomAndCenterControl({ position: "bottomright" }).addTo(map);
const PolygonActionsControl = L.Control.extend({
  onAdd() {
    const container = L.DomUtil.create(
      "div",
      "leaflet-control-polygon-actions"
    );
    container.innerHTML = `
      <button id="polygon-actions-toggle" class="polygon-actions-toggle" type="button"
        aria-expanded="false" aria-controls="polygon-actions-menu" aria-label="Abrir ações do polígono"
        title="Ações do polígono">
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
      </button>
      <div id="polygon-actions-menu" class="polygon-actions-menu" hidden>
        <h2>Ações do polígono</h2>
        <button id="edit-toggle" class="map-action-button" type="button" disabled>
          <span class="edit-indicator" aria-hidden="true"></span>
          <span id="edit-label">Ativar edição</span>
        </button>
        <button id="move-toggle" class="map-action-button" type="button" disabled>
          <span class="move-indicator" aria-hidden="true">↔</span>
          <span id="move-label">Ativar movimento do polígono</span>
        </button>
        <div id="drawing-actions" class="map-drawing-actions" hidden>
          <p class="map-action-hint">Adicione pelo menos três pontos e clique no primeiro para fechar.</p>
          <button id="finish-drawing-button" class="map-action-button is-primary" type="button" disabled>
            Concluir desenho
          </button>
          <button id="cancel-drawing-button" class="map-action-button" type="button">
            Cancelar desenho
          </button>
        </div>
      </div>
    `;

    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    return container;
  }
});
new PolygonActionsControl({ position: "topright" }).addTo(map);

const fileInput = document.getElementById("file-input");
const fileName = document.getElementById("file-name");
const crsLabel = document.getElementById("crs-label");
const featureCount = document.getElementById("feature-count");
const featureList = document.getElementById("feature-list");
const statusMessage = document.getElementById("status-message");
const polygonActionsToggle = document.getElementById("polygon-actions-toggle");
const polygonActionsMenu = document.getElementById("polygon-actions-menu");
const editToggle = document.getElementById("edit-toggle");
const editLabel = document.getElementById("edit-label");
const moveToggle = document.getElementById("move-toggle");
const moveLabel = document.getElementById("move-label");
const drawingActions = document.getElementById("drawing-actions");
const finishDrawingButton = document.getElementById("finish-drawing-button");
const cancelDrawingButton = document.getElementById("cancel-drawing-button");
const exportButton = document.getElementById("export-button");
const mapHint = document.getElementById("map-hint");

let sourceData = null;
let sourceCrs = null;
let sourceCrsName = null;
let editing = false;
let moving = false;
let actionsMenuOpen = false;
let selectedFeatureIndex = null;
let drawing = false;
let drawingCoordinates = [];
let drawingCursor = null;
let drawingPreview = null;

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

function hasPolygonFeature() {
  return sourceData && sourceData.features.some((feature) =>
    isPolygonGeometry(feature.geometry));
}

function updateGeometryControls() {
  const hasPolygon = hasPolygonFeature();
  editToggle.disabled = !sourceData || drawing;
  moveToggle.disabled = !hasPolygon || drawing;
  updateZoomActionButton(
    deletePolygonButton,
    selectedFeatureIndex === null
  );
  updateZoomActionButton(
    drawPolygonButton,
    hasPolygon || drawing,
    hasPolygon || drawing
  );
  drawingActions.hidden = !drawing;
  finishDrawingButton.disabled = drawingCoordinates.length < 3;
  updateCenterPolygonButton();
}

function updateZoomActionButton(button, disabled, hidden = false) {
  button.hidden = hidden;
  button.setAttribute("aria-disabled", String(disabled));
  button.classList.toggle("leaflet-disabled", disabled);
  button.tabIndex = disabled ? -1 : 0;
}

function setActionsMenuOpen(open) {
  actionsMenuOpen = open;
  polygonActionsMenu.hidden = !open;
  polygonActionsToggle.setAttribute("aria-expanded", String(open));
  polygonActionsToggle.setAttribute(
    "aria-label",
    open ? "Fechar ações do polígono" : "Abrir ações do polígono"
  );
}

function updateCenterPolygonButton() {
  if (!centerPolygonButton) return;
  const hasPolygon = hasPolygonFeature();
  centerPolygonButton.setAttribute("aria-disabled", String(!hasPolygon));
  centerPolygonButton.tabIndex = hasPolygon ? 0 : -1;
  centerPolygonButton.classList.toggle("is-disabled", !hasPolygon);
}

function selectPolygon(featureIndex) {
  selectedFeatureIndex = featureIndex;
  renderFeatures(false);
  updateGeometryControls();
  setStatus("Polígono selecionado. Use o botão de excluir no controle do mapa.");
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

function updateDrawingPreview() {
  drawingPreview.clearLayers();
  const latlngs = drawingCoordinates.map((position) =>
    [position[1], position[0]]);

  if (latlngs.length >= 3) {
    L.polygon(latlngs, {
      stroke: false,
      fillColor: "#4aa778",
      fillOpacity: 0.2,
      interactive: false
    }).addTo(drawingPreview);
  }

  if (latlngs.length >= 2) {
    L.polyline(latlngs, {
      color: "#237b55",
      weight: 2,
      interactive: false
    }).addTo(drawingPreview);
  }

  if (latlngs.length > 0 && drawingCursor) {
    L.polyline([latlngs[latlngs.length - 1], drawingCursor], {
      color: "#237b55",
      weight: 2,
      dashArray: "5 5",
      interactive: false
    }).addTo(drawingPreview);
  }

  latlngs.forEach((latlng) => {
    L.circleMarker(latlng, {
      radius: 4,
      color: "#237b55",
      weight: 2,
      fillColor: "#fff",
      fillOpacity: 1,
      interactive: false
    }).addTo(drawingPreview);
  });
}

function updateDrawingCursor(event) {
  if (!drawing) return;
  drawingCursor = event.latlng;
  updateDrawingPreview();
}

function addDrawingVertex(event) {
  if (!drawing) return;
  const first = drawingCoordinates[0];
  if (first) {
    const firstPoint = map.latLngToContainerPoint([first[1], first[0]]);
    const clickedPoint = map.latLngToContainerPoint(event.latlng);
    if (firstPoint.distanceTo(clickedPoint) <= 12) {
      if (drawingCoordinates.length >= 3) {
        finishDrawing();
      } else {
        setStatus("Adicione pelo menos três pontos antes de fechar o polígono.", true);
      }
      return;
    }
  }

  const previous = drawingCoordinates[drawingCoordinates.length - 1];
  if (previous && map.distance(
      [previous[1], previous[0]],
      event.latlng
  ) < 0.1) {
    return;
  }

  drawingCoordinates.push([event.latlng.lng, event.latlng.lat]);
  drawingCursor = null;
  updateDrawingPreview();
  updateGeometryControls();
}

function stopDrawingMode() {
  if (!drawing) return;
  drawing = false;
  map.off("click", addDrawingVertex);
  map.off("mousemove", updateDrawingCursor);
  map.doubleClickZoom.enable();
  map.getContainer().classList.remove("draw-mode");
  if (drawingPreview) {
    map.removeLayer(drawingPreview);
    drawingPreview = null;
  }
  drawingCoordinates = [];
  drawingCursor = null;
}

function startDrawingMode() {
  if (hasPolygonFeature()) return;
  if (!sourceData) {
    sourceData = { type: "FeatureCollection", features: [] };
    sourceCrs = WGS84;
    sourceCrsName = WGS84;
    fileName.textContent = "novo-mapa.geojson";
    crsLabel.textContent = "EPSG:4326 (WGS 84)";
    exportButton.disabled = false;
    renderFeatureList();
  }

  selectedFeatureIndex = null;
  editing = false;
  moving = false;
  drawing = true;
  drawingCoordinates = [];
  drawingCursor = null;
  setActionsMenuOpen(false);
  drawingPreview = L.layerGroup().addTo(map);
  map.doubleClickZoom.disable();
  map.getContainer().classList.add("draw-mode");
  map.on("click", addDrawingVertex);
  map.on("mousemove", updateDrawingCursor);
  updateModeControls();
  renderFeatures(false);
  updateGeometryControls();
  setStatus("Desenho iniciado. Clique no mapa para adicionar os vértices.");
}

function finishDrawing() {
  if (!drawing) return;
  if (drawingCoordinates.length < 3) {
    setStatus("Adicione pelo menos três pontos antes de concluir.", true);
    return;
  }

  const ring = drawingCoordinates.map((position) =>
    transformPosition(position, WGS84, sourceCrs).slice(0, 2));
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push(first.slice());
  }

  sourceData.features.push({
    type: "Feature",
    properties: { name: "Polígono novo" },
    geometry: {
      type: "MultiPolygon",
      coordinates: [[ring]]
    }
  });

  stopDrawingMode();
  renderFeatureList();
  renderFeatures(false);
  updateModeControls();
  updateGeometryControls();
  centerPolygons();
  setStatus("Novo polígono criado. Exporte o GeoJSON para salvar.");
}

function cancelDrawing() {
  if (!drawing) return;
  stopDrawingMode();
  renderFeatures(false);
  updateModeControls();
  updateGeometryControls();
  setStatus("Desenho cancelado.");
}

function deleteSelectedPolygon() {
  if (selectedFeatureIndex === null) return;
  const deletedFeature = sourceData.features[selectedFeatureIndex];
  if (!deletedFeature || !isPolygonGeometry(deletedFeature.geometry)) return;

  sourceData.features.splice(selectedFeatureIndex, 1);
  selectedFeatureIndex = null;
  renderFeatureList();
  renderFeatures(false);
  updateGeometryControls();
  setStatus("Polígono excluído. Exporte o GeoJSON para salvar a alteração.");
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
    : `Polígono ${index + 1}`;
}

function renderFeatureList() {
  const features = sourceData.features;
  featureCount.textContent = `${features.length} ${features.length === 1 ? "polígono carregado" : "polígonos carregados"}`;
  featureList.replaceChildren();

  if (features.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Este arquivo não contém polígonos.";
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
    more.textContent = `E mais ${features.length - 12} polígonos.`;
    featureList.append(more);
  }
}

function renderFeatures(fitBounds) {
  featureLayer.clearLayers();
  editLayer.clearLayers();
  const displayData = toDisplayData(sourceData);
  featureLayer.addData(displayData);

  featureLayer.eachLayer((layer) => {
    const displayFeature = layer.feature;
    const featureIndex = displayFeature && displayFeature._sourceFeatureIndex;
    if (typeof featureIndex !== "number" ||
        !isPolygonGeometry(sourceData.features[featureIndex].geometry)) {
      return;
    }

    if (typeof layer.setStyle === "function") {
      layer.setStyle(featureIndex === selectedFeatureIndex
        ? {
          color: "#b45309",
          weight: 3,
          fillColor: "#f59e0b",
          fillOpacity: 0.38
        }
        : {
          color: "#237b55",
          weight: 2,
          fillColor: "#4aa778",
          fillOpacity: 0.24
        });
    }

    if (!moving && !drawing) {
      layer.on("click", (event) => {
        if (event.originalEvent) {
          L.DomEvent.stopPropagation(event.originalEvent);
        }
        selectPolygon(featureIndex);
      });
    }
  });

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
  map.getContainer().classList.toggle("draw-mode", drawing);

  if (drawing) {
    mapHint.textContent = "Clique no mapa para desenhar o novo polígono.";
  } else if (moving) {
    mapHint.textContent = "Arraste o polígono para movê-lo sem alterar sua forma.";
  } else if (editing && hasPolygonFeature()) {
    mapHint.textContent = "Clique para selecionar ou arraste os vértices para editar.";
  } else if (editing) {
    mapHint.textContent = "Nenhum polígono. Use + no controle do mapa para desenhar.";
  } else if (sourceData && hasPolygonFeature()) {
    mapHint.textContent = "Selecione um polígono e use a lixeira no controle do mapa para excluí-lo.";
  } else if (sourceData) {
    mapHint.textContent = "Use + no controle do mapa para desenhar um polígono.";
  }
}

function validateGeoJson(data) {
  if (!data || data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    throw new Error("O arquivo deve ser um GeoJSON do tipo FeatureCollection.");
  }
  data.features.forEach((feature, index) => {
    if (!feature || feature.type !== "Feature") {
      throw new Error(`O item ${index + 1} não está em formato GeoJSON válido.`);
    }
  });
}

async function loadFile(file) {
  try {
    const parsed = JSON.parse(await file.text());
    validateGeoJson(parsed);
    const crsName = getCrsName(parsed);
    const projection = getProjection(crsName);

    stopDrawingMode();
    sourceData = parsed;
    sourceCrs = projection.code;
    sourceCrsName = crsName;
    editing = false;
    moving = false;
    selectedFeatureIndex = null;
    setActionsMenuOpen(true);
    fileName.textContent = file.name;
    crsLabel.textContent = projection.label;
    exportButton.disabled = false;
    updateModeControls();
    renderFeatureList();
    renderFeatures(true);
    updateGeometryControls();
    setStatus("Arquivo carregado. Escolha uma ação para editar os polígonos.");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Não foi possível abrir o arquivo.", true);
  }
}

async function exportGeoJson() {
  if (!sourceData) return;
  const output = {
    ...sourceData,
    crs: sourceData.crs || {
      type: "name",
      properties: { name: sourceCrsName }
    }
  };
  const contents = `${JSON.stringify(output, null, 2)}\n`;
  const filename = `${fileName.textContent.replace(/\.(geo)?json$/i, "") || "geojson"}-editado.geojson`;

  try {
    if (window.desktop && typeof window.desktop.saveGeoJson === "function") {
      const result = await window.desktop.saveGeoJson({ filename, contents });
      if (!result || result.canceled) {
        setStatus("Exportação cancelada.");
        return;
      }
      setStatus("GeoJSON salvo com as coordenadas atualizadas.");
      return;
    }

    const blob = new Blob([contents], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const download = document.createElement("a");
    download.href = url;
    download.download = filename;
    document.body.append(download);
    download.click();
    download.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("GeoJSON exportado com as coordenadas atualizadas.");
  } catch (error) {
    setStatus(
      error instanceof Error ? `Falha ao exportar: ${error.message}` : "Falha ao exportar o GeoJSON.",
      true
    );
  }
}

fileInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) loadFile(file);
});

polygonActionsToggle.addEventListener("click", () => {
  setActionsMenuOpen(!actionsMenuOpen);
});

editToggle.addEventListener("click", () => {
  if (!sourceData) return;
  editing = !editing;
  moving = false;
  selectedFeatureIndex = null;
  updateModeControls();
  renderFeatures(false);
  updateGeometryControls();
  setStatus(editing
    ? "Edição ativada. Selecione um polígono ou arraste seus vértices."
    : "Edição desativada.");
});

moveToggle.addEventListener("click", () => {
  if (!sourceData) return;
  moving = !moving;
  editing = false;
  selectedFeatureIndex = null;
  updateModeControls();
  renderFeatures(false);
  updateGeometryControls();
  setStatus(moving
    ? "Movimento ativado. Arraste o polígono para ajustar sua posição."
    : "Movimento do polígono desativado.");
});

finishDrawingButton.addEventListener("click", finishDrawing);
cancelDrawingButton.addEventListener("click", cancelDrawing);
exportButton.addEventListener("click", exportGeoJson);
updateGeometryControls();
