import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewEncapsulation
} from "@angular/core";
import { DatePipe, JsonPipe } from "@angular/common";
import { Meta, Title } from "@angular/platform-browser";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { Subscription } from "rxjs";
import * as L from "leaflet";
import proj4 from "proj4";
import { GeoJsonData, StoredMap, Language, TranslationParameters, TranslationBridgeWindow } from "../../interfaces";
import { IndexedDbService } from "../../services";

const languageFlags: Record<Language, string> = {
  en: "us",
  "pt-AO": "ao",
  "pt-BR": "br",
  "pt-PT": "pt",
  fr: "fr"
};

const supportedLanguages: Language[] = ["en", "pt-AO", "pt-BR", "pt-PT", "fr"];
const languageLabels: Record<Language, string> = {
  en: "English",
  "pt-AO": "Português (Angola)",
  "pt-BR": "Português (Brasil)",
  "pt-PT": "Português (Portugal)",
  fr: "Français"
};

const WGS84 = "EPSG:4326";

@Component({
  selector: "app-mapa",
  standalone: true,
  imports: [TranslocoPipe, DatePipe],
  templateUrl: "./mapa.component.html",
  styleUrl: "./mapa.component.scss",
  encapsulation: ViewEncapsulation.None
})
export class MapaComponent implements AfterViewInit, OnDestroy {
  currentLanguage: Language = "en";
  activeFlag = languageFlags.en;
  appLoadFailed = false;
  languageMenuOpen = false;
  readonly languageOptions = supportedLanguages.map((code) => ({
    code,
    label: languageLabels[code]
  }));

  get currentLanguageLabel(): string {
    return languageLabels[this.currentLanguage];
  }

  // Map editor state
  private map: L.Map | null = null;
  private featureLayer: L.GeoJSON | null = null;
  private editLayer: L.LayerGroup | null = null;
  private drawingPreview: L.LayerGroup | null = null;
  private sourceData: GeoJsonData | null = null;
  private sourceCrs: string | null = null;
  private sourceCrsName: string | null = null;
  private editing = false;
  private moving = false;
  private drawing = false;
  private drawingCoordinates: number[][] = [];
  private drawingCursor: L.LatLng | null = null;
  private selectedFeatureIndex: number | null = null;
  private areaUnit = "m2";
  private actionsMenuOpen = false;
  private readonly generatedFeatures = new WeakSet<object>();

  // Recent maps history
  recentMaps: StoredMap[] = [];

  // DOM elements
  private centerPolygonButton: HTMLAnchorElement | null = null;
  private drawPolygonButton: HTMLAnchorElement | null = null;
  private deletePolygonButton: HTMLAnchorElement | null = null;
  private polygonActionsToggle: HTMLElement | null = null;
  private polygonActionsMenu: HTMLElement | null = null;
  private editToggle: HTMLButtonElement | null = null;
  private editLabel: HTMLElement | null = null;
  private moveToggle: HTMLButtonElement | null = null;
  private moveLabel: HTMLElement | null = null;
  private drawingActions: HTMLElement | null = null;
  private finishDrawingButton: HTMLButtonElement | null = null;
  private cancelDrawingButton: HTMLButtonElement | null = null;

  private readonly subscriptions = new Subscription();
  private viewReady = false;
  private translationsReady = false;

  constructor(
    private readonly elementRef: ElementRef<HTMLElement>,
    private readonly translocoService: TranslocoService,
    private readonly title: Title,
    private readonly meta: Meta,
    private readonly indexedDbService: IndexedDbService,
    private readonly changeDetectorRef: ChangeDetectorRef
  ) {
    this.currentLanguage = this.getPreferredLanguage();
    this.activeFlag = languageFlags[this.currentLanguage];
    (window as TranslationBridgeWindow).geojsonTranslate = (key: string, parameters?: TranslationParameters) =>
      String(this.translocoService.translate(key, parameters));

    this.subscriptions.add(
      this.translocoService.langChanges$.subscribe((language: string) => {
        if (this.translationsReady) this.applyActiveLanguage(language);
      })
    );

    const initialLanguage: Language = this.currentLanguage;
    this.subscriptions.add(
      this.translocoService.load(initialLanguage).subscribe(() => {
        if (this.currentLanguage !== initialLanguage) return;
        this.translocoService.setActiveLang(initialLanguage);
        this.applyActiveLanguage(initialLanguage);
        this.translationsReady = true;
        this.initializeMapWhenReady();
      })
    );
  }

  async ngAfterViewInit(): Promise<void> {
    this.viewReady = true;
    this.initializeMapWhenReady();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.destroyMap();
    delete (window as TranslationBridgeWindow).geojsonTranslate;
  }

  async ngOnInit(): Promise<void> {
    // Load recent maps history on initialization
    await this.loadRecentMaps();
  }

  toggleLanguageMenu(): void {
    this.languageMenuOpen = !this.languageMenuOpen;
  }

  closeLanguageMenu(): void {
    this.languageMenuOpen = false;
    this.elementRef.nativeElement
      .querySelector<HTMLButtonElement>(".language-picker-trigger")
      ?.focus();
  }

  @HostListener("document:click")
  closeLanguageMenuOnOutsideClick(): void {
    this.languageMenuOpen = false;
  }

  changeLanguage(language: Language): void {
    this.currentLanguage = language;
    this.activeFlag = languageFlags[language];
    this.closeLanguageMenu();
    localStorage.setItem("geojson-map-editor:language", language);
    this.subscriptions.add(
      this.translocoService.load(language).subscribe(() => {
        this.translocoService.setActiveLang(language);
      })
    );
  }

  private getPreferredLanguage(): Language {
    const savedLanguage: string | null = localStorage.getItem("geojson-map-editor:language");
    if (savedLanguage && supportedLanguages.includes(savedLanguage as Language)) {
      return savedLanguage as Language;
    }

    for (const locale of navigator.languages.length
      ? navigator.languages
      : [navigator.language]) {
      const normalized: string = locale.toLowerCase();
      if (normalized.startsWith("pt-pt")) return "pt-PT";
      if (normalized.startsWith("pt-ao")) return "pt-AO";
      if (normalized.startsWith("pt")) return "pt-BR";
      if (normalized.startsWith("fr")) return "fr";
      if (normalized.startsWith("en")) return "en";
    }
    return "en";
  }

  private toSupportedLanguage(language: string): Language {
    return supportedLanguages.includes(language as Language)
      ? language as Language
      : "en";
  }

  private applyActiveLanguage(language: string): void {
    const activeLanguage: Language = this.toSupportedLanguage(language);
    this.currentLanguage = activeLanguage;
    this.activeFlag = languageFlags[activeLanguage];
    document.documentElement.lang = activeLanguage;
    this.title.setTitle(this.translocoService.translate<string>("app.title"));
    this.meta.updateTag({
      name: "description",
      content: this.translocoService.translate<string>("app.description")
    });
    window.setTimeout(
      () => window.dispatchEvent(new Event("geojson-language-changed")),
      0
    );
  }

  private initializeMapWhenReady(): void {
    if (!this.viewReady || !this.translationsReady || this.map) {
      return;
    }

    try {
      this.initializeMap();
    } catch (error) {
      console.error("Could not initialize the map editor.", error);
      this.appLoadFailed = true;
    }
  }

  private t(key: string, parameters?: TranslationParameters): string {
    return String(this.translocoService.translate(key, parameters));
  }

  private setStatus(key: string, isError: boolean = false, parameters: TranslationParameters = {}): void {
    const statusMessage: HTMLElement | null = this.elementRef.nativeElement.querySelector("#status-message");
    if (statusMessage) {
      statusMessage.textContent = this.t(key, parameters);
      statusMessage.classList.toggle("is-error", isError);
    }
  }

  private initializeMap(): void {
    const root: HTMLElement = this.elementRef.nativeElement;
    const mapElement: HTMLElement = root.querySelector("#map") as HTMLElement;
    this.map = L.map(mapElement, { zoomControl: false }).setView([-15, 20], 3);

    this.featureLayer = L.geoJSON(null, {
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
    }).addTo(this.map);

    this.editLayer = L.layerGroup().addTo(this.map);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(this.map);

    this.setupControls(root);
    this.setupEventListeners(root);
    this.refreshLocalizedMapUi();
    this.updateGeometryControls();
  }

  private destroyMap(): void {
    if (this.map) {
      this.map.remove();
      this.map = null;
      this.featureLayer = null;
      this.editLayer = null;
      this.drawingPreview = null;
    }
    window.removeEventListener("geojson-language-changed", this.refreshLocalizedMapUi.bind(this));
  }

  private setupControls(root: HTMLElement): void {
    const component: MapaComponent = this;

    const ZoomAndCenterControl: any = L.Control.Zoom.extend({
      onAdd(targetMap: L.Map) {
        const container: HTMLElement = (L.Control.Zoom.prototype as any).onAdd.call(this, targetMap);
        const zoomInButton: HTMLElement | null = container.querySelector(".leaflet-control-zoom-in");
        const zoomOutButton: HTMLElement | null = container.querySelector(".leaflet-control-zoom-out");
        if (zoomInButton) {
          zoomInButton.title = component.t("map.zoomIn");
          zoomInButton.setAttribute("aria-label", component.t("map.zoomIn"));
        }
        if (zoomOutButton) {
          zoomOutButton.title = component.t("map.zoomOut");
          zoomOutButton.setAttribute("aria-label", component.t("map.zoomOut"));
        }

        const drawToolsContainer: HTMLElement = L.DomUtil.create(
          "div",
          "leaflet-draw-toolbar leaflet-draw-toolbar-top",
          container
        );

        component.centerPolygonButton = L.DomUtil.create(
          "a",
          "leaflet-control-zoom-center is-disabled leaflet-draw-draw-marker",
          drawToolsContainer
        );
        component.centerPolygonButton.href = "#";
        component.centerPolygonButton.title = component.t("map.centerPolygon");
        component.centerPolygonButton.setAttribute("role", "button");
        component.centerPolygonButton.setAttribute("aria-label", component.t("map.centerPolygon"));
        component.centerPolygonButton.setAttribute("aria-disabled", "true");
        component.centerPolygonButton.tabIndex = -1;

        L.DomEvent.disableClickPropagation(component.centerPolygonButton);
        L.DomEvent.on(component.centerPolygonButton, "click", L.DomEvent.preventDefault);
        L.DomEvent.on(component.centerPolygonButton, "click", component.centerPolygons.bind(component));

        component.drawPolygonButton = L.DomUtil.create(
          "a",
          "leaflet-control-zoom-action leaflet-draw-draw-polygon leaflet-control-zoom-draw",
          drawToolsContainer
        );
        component.drawPolygonButton.href = "#";
        component.drawPolygonButton.title = component.t("map.drawPolygon");
        component.drawPolygonButton.setAttribute("role", "button");
        component.drawPolygonButton.setAttribute("aria-label", component.t("map.drawPolygon"));
        L.DomEvent.disableClickPropagation(component.drawPolygonButton);
        L.DomEvent.on(component.drawPolygonButton, "click", L.DomEvent.preventDefault);
        L.DomEvent.on(component.drawPolygonButton, "click", () => {
          if (component.drawPolygonButton && component.drawPolygonButton.getAttribute("aria-disabled") !== "true") {
            component.startDrawingMode();
          }
        });

        component.deletePolygonButton = L.DomUtil.create(
          "a",
          "leaflet-control-zoom-action leaflet-draw-edit-remove",
          drawToolsContainer
        );
        component.deletePolygonButton.href = "#";
        component.deletePolygonButton.title = component.t("map.deletePolygon");
        component.deletePolygonButton.setAttribute("role", "button");
        component.deletePolygonButton.setAttribute("aria-label", component.t("map.deletePolygon"));
        L.DomEvent.disableClickPropagation(component.deletePolygonButton);
        L.DomEvent.on(component.deletePolygonButton, "click", L.DomEvent.preventDefault);
        L.DomEvent.on(component.deletePolygonButton, "click", () => {
          if (component.deletePolygonButton && component.deletePolygonButton.getAttribute("aria-disabled") !== "true") {
            component.deleteSelectedPolygon();
          }
        });

        return container;
      }
    });

    new (ZoomAndCenterControl as any)({ position: "bottomright" }).addTo(this.map!);

    const PolygonActionsControl: any = L.Control.extend({
      onAdd() {
        const container: HTMLElement = L.DomUtil.create("div", "leaflet-control-polygon-actions");
        container.innerHTML = `
          <button id="polygon-actions-toggle" class="polygon-actions-toggle" type="button"
            aria-expanded="false" aria-controls="polygon-actions-menu" aria-label="${component.t("map.actions.open")}"
            title="${component.t("map.actions.title")}">
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
          <div id="polygon-actions-menu" class="polygon-actions-menu" hidden>
            <h2>${component.t("map.actions.title")}</h2>
            <button id="edit-toggle" class="map-action-button" type="button" disabled>
              <span class="edit-indicator" aria-hidden="true"></span>
              <span id="edit-label">${component.t("map.editEnable")}</span>
            </button>
            <button id="move-toggle" class="map-action-button" type="button" disabled>
              <span class="move-indicator" aria-hidden="true">↔</span>
              <span id="move-label">${component.t("map.moveEnable")}</span>
            </button>
            <div id="drawing-actions" class="map-drawing-actions" hidden>
              <p class="map-action-hint">${component.t("map.drawHint")}</p>
              <button id="finish-drawing-button" class="map-action-button is-primary" type="button" disabled>
                ${component.t("map.finishDrawing")}
              </button>
              <button id="cancel-drawing-button" class="map-action-button" type="button">
                ${component.t("map.cancelDrawing")}
              </button>
            </div>
          </div>
        `;

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        return container;
      }
    });

    new (PolygonActionsControl as any)({ position: "topright" }).addTo(this.map!);
  }

  private setupEventListeners(root: HTMLElement): void {
    this.polygonActionsToggle = root.querySelector("#polygon-actions-toggle");
    this.polygonActionsMenu = root.querySelector("#polygon-actions-menu");
    this.editToggle = root.querySelector("#edit-toggle");
    this.editLabel = root.querySelector("#edit-label");
    this.moveToggle = root.querySelector("#move-toggle");
    this.moveLabel = root.querySelector("#move-label");
    this.drawingActions = root.querySelector("#drawing-actions");
    this.finishDrawingButton = root.querySelector("#finish-drawing-button");
    this.cancelDrawingButton = root.querySelector("#cancel-drawing-button");

    const fileInput: HTMLInputElement | null = root.querySelector<HTMLInputElement>("#file-input");
    const exportButton: HTMLButtonElement | null = root.querySelector<HTMLButtonElement>("#export-button");
    const areaUnitSelect: HTMLSelectElement | null = root.querySelector<HTMLSelectElement>("#area-unit-select");

    if (fileInput) {
      fileInput.addEventListener("change", (event: Event) => {
        const file: File | undefined = (event.target as HTMLInputElement).files?.[0];
        if (file) this.loadFile(file);
      });
    }

    if (this.polygonActionsToggle) {
      this.polygonActionsToggle.addEventListener("click", () => {
        this.setActionsMenuOpen(!this.actionsMenuOpen);
      });
    }

    if (this.editToggle) {
      this.editToggle.addEventListener("click", () => {
        if (!this.sourceData) return;
        this.editing = !this.editing;
        this.moving = false;
        this.selectedFeatureIndex = null;
        this.updateModeControls();
        this.renderFeatures(false);
        this.updateGeometryControls();
        this.setStatus(this.editing ? "status.editEnabled" : "status.editDisabled");
      });
    }

    if (this.moveToggle) {
      this.moveToggle.addEventListener("click", () => {
        if (!this.sourceData) return;
        this.moving = !this.moving;
        this.editing = false;
        this.selectedFeatureIndex = null;
        this.updateModeControls();
        this.renderFeatures(false);
        this.updateGeometryControls();
        this.setStatus(this.moving ? "status.moveEnabled" : "status.moveDisabled");
      });
    }

    if (this.finishDrawingButton) {
      this.finishDrawingButton.addEventListener("click", () => this.finishDrawing());
    }

    if (this.cancelDrawingButton) {
      this.cancelDrawingButton.addEventListener("click", () => this.cancelDrawing());
    }

    if (exportButton) {
      exportButton.addEventListener("click", () => this.exportGeoJson());
    }

    if (areaUnitSelect) {
      areaUnitSelect.addEventListener("change", (event: Event) => {
        this.areaUnit = (event.target as HTMLSelectElement).value;
        this.updateAreaDisplay();
      });
    }

    window.addEventListener("geojson-language-changed", () => this.refreshLocalizedMapUi());
  }

  private setActionsMenuOpen(open: boolean): void {
    this.actionsMenuOpen = open;
    if (this.polygonActionsMenu) {
      this.polygonActionsMenu.hidden = !open;
    }
    if (this.polygonActionsToggle) {
      this.polygonActionsToggle.setAttribute("aria-expanded", String(open));
      this.polygonActionsToggle.setAttribute(
        "aria-label",
        this.t(open ? "map.actions.close" : "map.actions.open")
      );
    }
  }

  private updateGeometryControls(): void {
    const hasPolygon: boolean = this.hasPolygonFeature();
    if (this.editToggle) this.editToggle.disabled = !this.sourceData || this.drawing;
    if (this.moveToggle) this.moveToggle.disabled = !hasPolygon || this.drawing;
    this.updateZoomActionButton(
      this.deletePolygonButton,
      this.selectedFeatureIndex === null
    );
    this.updateZoomActionButton(
      this.drawPolygonButton,
      hasPolygon || this.drawing,
      hasPolygon || this.drawing
    );
    if (this.drawingActions) this.drawingActions.hidden = !this.drawing;
    if (this.finishDrawingButton) this.finishDrawingButton.disabled = this.drawingCoordinates.length < 3;
    this.updateCenterPolygonButton();
  }

  private updateZoomActionButton(button: HTMLAnchorElement | null, disabled: boolean, hidden = false): void {
    if (!button) return;
    button.hidden = hidden;
    button.setAttribute("aria-disabled", String(disabled));
    button.classList.toggle("leaflet-disabled", disabled);
    button.tabIndex = disabled ? -1 : 0;
  }

  private updateCenterPolygonButton(): void {
    if (!this.centerPolygonButton) return;
    const hasPolygon: boolean = this.hasPolygonFeature();
    this.centerPolygonButton.setAttribute("aria-disabled", String(!hasPolygon));
    this.centerPolygonButton.tabIndex = hasPolygon ? 0 : -1;
    this.centerPolygonButton.classList.toggle("is-disabled", !hasPolygon);
  }

  private hasPolygonFeature(): boolean {
    return Boolean(this.sourceData && this.sourceData.features.some((feature) =>
      this.isPolygonGeometry(feature.geometry)));
  }

  private isPolygonGeometry(geometry: any): boolean {
    return geometry &&
      (geometry.type === "Polygon" || geometry.type === "MultiPolygon");
  }

  private centerPolygons(): void {
    if (!this.sourceData || !this.map || !this.featureLayer) return;

    const bounds: L.LatLngBounds = L.latLngBounds([]);
    this.featureLayer.eachLayer((layer: L.Layer) => {
      const displayFeature: any = (layer as any).feature;
      const featureIndex: number | null | undefined = displayFeature && displayFeature._sourceFeatureIndex;
      if (typeof featureIndex !== "number" ||
          !this.isPolygonGeometry(this.sourceData!.features[featureIndex].geometry) ||
          typeof (layer as any).getBounds !== "function") {
        return;
      }

      const polygonBounds: L.LatLngBounds = (layer as any).getBounds();
      if (polygonBounds.isValid()) bounds.extend(polygonBounds);
    });

    if (!bounds.isValid()) return;
    this.map.fitBounds(bounds.pad(0.18), { maxZoom: 17 });
    this.setStatus("status.centered");
  }

  private startDrawingMode(): void {
    if (this.hasPolygonFeature()) return;
    if (!this.map || !this.sourceData) {
      this.sourceData = { type: "FeatureCollection", features: [] };
      this.sourceCrs = WGS84;
      this.sourceCrsName = WGS84;
      const fileName: HTMLElement | null = this.elementRef.nativeElement.querySelector("#file-name");
      const crsLabel: HTMLElement | null = this.elementRef.nativeElement.querySelector("#crs-label");
      const exportButton: HTMLButtonElement | null = this.elementRef.nativeElement.querySelector("#export-button") as HTMLButtonElement;
      if (fileName) fileName.textContent = this.t("upload.newMap");
      if (crsLabel) crsLabel.textContent = this.t("crs.wgs84");
      if (exportButton) exportButton.disabled = false;
      this.renderFeatureList();
    }

    this.selectedFeatureIndex = null;
    this.editing = false;
    this.moving = false;
    this.drawing = true;
    this.drawingCoordinates = [];
    this.drawingCursor = null;
    this.setActionsMenuOpen(false);
    this.drawingPreview = L.layerGroup().addTo(this.map!);
    this.map!.doubleClickZoom.disable();
    this.map!.getContainer().classList.add("draw-mode");
    this.map!.on("click", this.addDrawingVertex.bind(this));
    this.map!.on("mousemove", this.updateDrawingCursor.bind(this));
    this.updateModeControls();
    this.renderFeatures(false);
    this.updateGeometryControls();
    this.setStatus("status.drawingStarted");
  }

  private addDrawingVertex(event: L.LeafletMouseEvent): void {
    if (!this.drawing || !this.map) return;
    const first: number[] | undefined = this.drawingCoordinates[0];
    if (first) {
      const firstPoint: L.Point = this.map.latLngToContainerPoint([first[1], first[0]]);
      const clickedPoint: L.Point = this.map.latLngToContainerPoint(event.latlng);
      if (firstPoint.distanceTo(clickedPoint) <= 12) {
        if (this.drawingCoordinates.length >= 3) {
          this.finishDrawing();
        } else {
          this.setStatus("status.drawNeedsThree", true);
        }
        return;
      }
    }

    const previous: number[] | undefined = this.drawingCoordinates[this.drawingCoordinates.length - 1];
    if (previous && this.map.distance(
        [previous[1], previous[0]],
        event.latlng
    ) < 0.1) {
      return;
    }

    this.drawingCoordinates.push([event.latlng.lng, event.latlng.lat]);
    this.drawingCursor = null;
    this.updateDrawingPreview();
    this.updateGeometryControls();
  }

  private updateDrawingCursor(event: L.LeafletMouseEvent): void {
    if (!this.drawing) return;
    this.drawingCursor = event.latlng;
    this.updateDrawingPreview();
  }

  private updateDrawingPreview(): void {
    if (!this.map || !this.drawingPreview) return;
    this.drawingPreview.clearLayers();
    const latlngs: [number, number][] = this.drawingCoordinates.map((position) =>
      [position[1], position[0]] as [number, number]);

    if (latlngs.length >= 3) {
      L.polygon(latlngs as L.LatLngExpression[], {
        stroke: false,
        fillColor: "#4aa778",
        fillOpacity: 0.2,
        interactive: false
      }).addTo(this.drawingPreview);
    }

    if (latlngs.length >= 2) {
      L.polyline(latlngs as L.LatLngExpression[], {
        color: "#237b55",
        weight: 2,
        interactive: false
      }).addTo(this.drawingPreview);
    }

    if (latlngs.length > 0 && this.drawingCursor) {
      L.polyline([latlngs[latlngs.length - 1], this.drawingCursor] as L.LatLngExpression[], {
        color: "#237b55",
        weight: 2,
        dashArray: "5 5",
        interactive: false
      }).addTo(this.drawingPreview);
    }

    latlngs.forEach((latlng) => {
      L.circleMarker(latlng as L.LatLngExpression, {
        radius: 4,
        color: "#237b55",
        weight: 2,
        fillColor: "#fff",
        fillOpacity: 1,
        interactive: false
      }).addTo(this.drawingPreview!);
    });
  }

  private finishDrawing(): void {
    if (!this.drawing || !this.sourceData) return;
    if (this.drawingCoordinates.length < 3) {
      this.setStatus("status.drawNeedsThreeToFinish", true);
      return;
    }

    const ring: number[][] = this.drawingCoordinates.map((position: number[]) =>
      this.transformPosition(position, WGS84, this.sourceCrs!).slice(0, 2));
    const first: number[] = ring[0];
    const last: number[] = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push(first.slice());
    }

    const newFeature: GeoJsonData["features"][number] = {
      type: "Feature" as const,
      properties: { name: this.t("features.newPolygon") },
      geometry: {
        type: "MultiPolygon",
        coordinates: [[ring]]
      }
    };
    this.generatedFeatures.add(newFeature);
    this.sourceData.features.push(newFeature);

    this.stopDrawingMode();
    this.renderFeatureList();
    this.renderFeatures(false);
    this.updateModeControls();
    this.updateGeometryControls();
    this.centerPolygons();
    this.setStatus("status.polygonCreated");
  }

  private cancelDrawing(): void {
    if (!this.drawing) return;
    this.stopDrawingMode();
    this.renderFeatures(false);
    this.updateModeControls();
    this.updateGeometryControls();
    this.setStatus("status.drawingCanceled");
  }

  private stopDrawingMode(): void {
    if (!this.drawing || !this.map) return;
    this.drawing = false;
    this.map.off("click", this.addDrawingVertex.bind(this));
    this.map.off("mousemove", this.updateDrawingCursor.bind(this));
    this.map.doubleClickZoom.enable();
    this.map.getContainer().classList.remove("draw-mode");
    if (this.drawingPreview) {
      this.map.removeLayer(this.drawingPreview);
      this.drawingPreview = null;
    }
    this.drawingCoordinates = [];
    this.drawingCursor = null;
  }

  private deleteSelectedPolygon(): void {
    if (this.selectedFeatureIndex === null || !this.sourceData) return;
    const deletedFeature: GeoJsonData["features"][number] = this.sourceData.features[this.selectedFeatureIndex];
    if (!deletedFeature || !this.isPolygonGeometry(deletedFeature.geometry)) return;

    this.sourceData.features.splice(this.selectedFeatureIndex, 1);
    this.selectedFeatureIndex = null;
    this.renderFeatureList();
    this.renderFeatures(false);
    this.updateGeometryControls();
    this.setStatus("status.polygonDeleted");
  }

  private async loadFile(file: File): Promise<void> {
    try {
      let parsed: GeoJsonData;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw this.localizedError("errors.invalidJson");
      }
      this.validateGeoJson(parsed);
      const crsName = this.getCrsName(parsed);
      const projection = this.getProjection(crsName);

      this.stopDrawingMode();
      this.sourceData = parsed;
      this.sourceCrs = projection.code;
      this.sourceCrsName = crsName;
      this.editing = false;
      this.moving = false;
      this.selectedFeatureIndex = null;
      this.areaUnit = "m2"; // Reset to default unit when loading new file
      const areaUnitSelect: HTMLSelectElement | null = this.elementRef.nativeElement.querySelector("#area-unit-select") as HTMLSelectElement;
      if (areaUnitSelect) {
        areaUnitSelect.value = "m2";
      }
      this.setActionsMenuOpen(true);

      const fileName: HTMLElement | null = this.elementRef.nativeElement.querySelector("#file-name");
      const crsLabel: HTMLElement | null = this.elementRef.nativeElement.querySelector("#crs-label");
      const exportButton: HTMLButtonElement | null = this.elementRef.nativeElement.querySelector("#export-button") as HTMLButtonElement;
      if (fileName) fileName.textContent = file.name;
      if (crsLabel) crsLabel.textContent = projection.label;
      if (exportButton) exportButton.disabled = false;

      this.updateModeControls();
      this.renderFeatureList();
      this.renderFeatures(true);
      this.updateGeometryControls();
      this.setStatus("status.fileLoaded");

      // Save to history and update recent maps list
      try {
        await this.indexedDbService.saveMapWithLimit(file.name, parsed, 10);
        await this.loadRecentMaps();
      } catch (error) {
        console.error("Error saving map to history:", error);
      }
    } catch (error) {
      this.setStatus(
        (error as any)?.translationKey || "errors.openFile",
        true,
        (error as any)?.translationParameters
      );
    }
  }

  private validateGeoJson(data: any): void {
    if (!data || data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
      throw this.localizedError("errors.invalidGeoJson");
    }
    data.features.forEach((feature: any, index: number) => {
      if (!feature || feature.type !== "Feature") {
        throw this.localizedError("errors.invalidFeature", { number: index + 1 });
      }
    });
  }

  private getCrsName(geojson: any): string {
    const name = geojson && geojson.crs && geojson.crs.properties &&
      geojson.crs.properties.name;
    return typeof name === "string" && name.trim() ? name.trim() : "EPSG:4326";
  }

  private getProjection(crsName: string): { code: string; label: string } {
    const normalized: string = crsName.toUpperCase();
    const epsgMatch: RegExpMatchArray | null = normalized.match(/EPSG(?::|::|\/|[^0-9]+)(\d{4,5})$/);
    const epsgCode: number | null = epsgMatch ? Number(epsgMatch[1]) : null;

    if (normalized.includes("CRS84") || normalized.includes("CRS:84")) {
      return { code: WGS84, label: this.t("crs.crs84") };
    }
    if (epsgCode === 4326) {
      return { code: WGS84, label: this.t("crs.wgs84") };
    }
    if (epsgCode === 3857 || epsgCode === 900913) {
      proj4.defs("EPSG:3857", "+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs +type=crs");
      return {
        code: "EPSG:3857",
        label: this.t("crs.webMercator", { code: epsgCode || "" })
      };
    }

    const utmMatch: RegExpMatchArray | null = epsgCode === null
      ? null
      : epsgCode.toString().match(/^(326|327)(\d{2})$/);
    if (utmMatch) {
      const zone: number = Number(utmMatch[2]);
      if (zone < 1 || zone > 60) {
        throw this.localizedError("errors.invalidUtmZone", { crs: crsName });
      }
      const code: string = `EPSG:${epsgCode}`;
      const hemisphere: string = utmMatch[1] === "327" ? " +south" : "";
      proj4.defs(code, `+proj=utm +zone=${zone}${hemisphere} +datum=WGS84 +units=m +no_defs +type=crs`);
      return {
        code,
        label: this.t("crs.utm", {
          code: epsgCode || "",
          zone,
          hemisphere: this.t(hemisphere ? "crs.south" : "crs.north")
        })
      };
    }

    throw this.localizedError("errors.unsupportedCrs", { crs: crsName });
  }

  private localizedError(key: string, parameters: TranslationParameters = {}): Error {
    const error: Error = new Error(this.t(key, parameters));
    (error as any).translationKey = key;
    (error as any).translationParameters = parameters;
    return error;
  }

  private transformPosition(position: number[], fromCrs: string, toCrs: string): number[] {
    if (!Array.isArray(position) || position.length < 2 ||
        !Number.isFinite(position[0]) || !Number.isFinite(position[1])) {
      throw this.localizedError("errors.invalidCoordinate");
    }
    const [x, y]: number[] = fromCrs === toCrs
      ? [position[0], position[1]]
      : (proj4 as any)(fromCrs, toCrs, [position[0], position[1]]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw this.localizedError("errors.coordinateConversion");
    }
    return [x, y, ...position.slice(2)];
  }

  private transformCoordinates(coordinates: any, fromCrs: string, toCrs: string): any {
    if (!Array.isArray(coordinates)) {
      throw this.localizedError("errors.invalidGeometry");
    }
    if (coordinates.length >= 2 && typeof coordinates[0] === "number") {
      return this.transformPosition(coordinates, fromCrs, toCrs);
    }
    return coordinates.map((child: any) => this.transformCoordinates(child, fromCrs, toCrs));
  }

  private transformGeometry(geometry: any, fromCrs: string, toCrs: string): any {
    if (!geometry) return null;
    if (geometry.type === "GeometryCollection") {
      return {
        ...geometry,
        geometries: geometry.geometries.map((child: any) =>
          this.transformGeometry(child, fromCrs, toCrs))
      };
    }
    if (!geometry.coordinates) {
      throw this.localizedError("errors.invalidGeometryType", {
        type: geometry.type || this.t("errors.unknownType")
      });
    }
    return {
      ...geometry,
      coordinates: this.transformCoordinates(geometry.coordinates, fromCrs, toCrs)
    };
  }

  private toDisplayData(data: GeoJsonData): GeoJsonData {
    return {
      ...data,
      features: data.features.map((feature, index) => ({
        ...feature,
        _sourceFeatureIndex: index,
        geometry: this.transformGeometry(feature.geometry, this.sourceCrs!, WGS84)
      }))
    };
  }

  private renderFeatures(fitBounds: boolean): void {
    if (!this.sourceData || !this.map || !this.featureLayer || !this.editLayer) return;

    this.featureLayer.clearLayers();
    this.editLayer.clearLayers();
    const displayData: any = this.toDisplayData(this.sourceData) as any;
    this.featureLayer.addData(displayData);

    this.updateAreaDisplay();

    this.featureLayer.eachLayer((layer: L.Layer) => {
      const displayFeature: any = (layer as any).feature;
      const featureIndex: number | null | undefined = displayFeature && displayFeature._sourceFeatureIndex;
      if (typeof featureIndex !== "number" ||
          !this.isPolygonGeometry(this.sourceData!.features[featureIndex].geometry)) {
        return;
      }

      if (typeof (layer as any).setStyle === "function") {
        (layer as any).setStyle(featureIndex === this.selectedFeatureIndex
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

      if (!this.moving && !this.drawing) {
        (layer as L.Path).on("click", (event: L.LeafletMouseEvent) => {
          if (event.originalEvent) {
            L.DomEvent.stopPropagation(event.originalEvent);
          }
          this.selectPolygon(featureIndex as number);
        });
      }
    });

    if (this.moving) {
      this.featureLayer.eachLayer((layer: L.Layer) => {
        const displayFeature: any = (layer as any).feature;
        const featureIndex: number | null | undefined = displayFeature && displayFeature._sourceFeatureIndex;
        if (typeof featureIndex !== "number" ||
            !this.isPolygonGeometry(this.sourceData!.features[featureIndex].geometry)) {
          return;
        }

        (layer as any).on("mousedown", (event: L.LeafletMouseEvent) =>
          this.startPolygonDrag(event, layer as L.Polygon, featureIndex as number));
      });
    }

    if (this.editing) {
      this.sourceData.features.forEach((feature, index) =>
        this.visitGeometryPositions(feature.geometry, index));
    }

    if (fitBounds) {
      const bounds: L.LatLngBounds = this.featureLayer.getBounds();
      if (bounds.isValid()) {
        this.map.fitBounds(bounds.pad(0.18), { maxZoom: 17 });
      }
    }
  }

  private selectPolygon(featureIndex: number): void {
    this.selectedFeatureIndex = featureIndex;
    this.renderFeatures(false);
    this.updateGeometryControls();
    this.setStatus("status.selected");
  }

  private toLeafletLatLngs(coordinates: any): any {
    if (coordinates.length >= 2 && typeof coordinates[0] === "number") {
      const [longitude, latitude] =
        this.transformPosition(coordinates, this.sourceCrs!, WGS84);
      return [latitude, longitude];
    }
    return coordinates.map((child: any) => this.toLeafletLatLngs(child));
  }

  private updateRenderedPolygon(featureIndex: number): void {
    if (!this.sourceData || !this.featureLayer) return;
    const geometry: any = this.sourceData.features[featureIndex].geometry;
    if (!this.isPolygonGeometry(geometry)) return;

    this.featureLayer.eachLayer((layer: L.Layer) => {
      const displayFeature: any = (layer as any).feature;
      if (displayFeature &&
          displayFeature._sourceFeatureIndex === featureIndex &&
          typeof (layer as any).setLatLngs === "function") {
        (layer as any).setLatLngs(this.toLeafletLatLngs(geometry.coordinates));
      }
    });
  }

  private visitGeometryPositions(geometry: any, featureIndex: number): void {
    if (!geometry) return;
    if (geometry.type === "GeometryCollection") {
      geometry.geometries.forEach((child: any) =>
        this.visitGeometryPositions(child, featureIndex));
      return;
    }

    const coordinates = geometry.coordinates;
    switch (geometry.type) {
      case "Point":
        this.addPositionHandles([coordinates], false, featureIndex);
        break;
      case "MultiPoint":
      case "LineString":
        this.addPositionHandles(coordinates, false, featureIndex);
        break;
      case "MultiLineString":
        coordinates.forEach((line: any) =>
          this.addPositionHandles(line, false, featureIndex));
        break;
      case "Polygon":
        coordinates.forEach((ring: any) =>
          this.addPositionHandles(ring, true, featureIndex));
        break;
      case "MultiPolygon":
        coordinates.forEach((polygon: any) =>
          polygon.forEach((ring: any) =>
            this.addPositionHandles(ring, true, featureIndex)));
        break;
      default:
        throw this.localizedError("errors.unsupportedGeometryType", {
          type: geometry.type || this.t("errors.unknownType")
        });
    }
  }

  private addPositionHandles(positions: any, isRing: boolean, featureIndex: number): void {
    if (!Array.isArray(positions) || positions.length === 0 || !this.editLayer) return;
    const first: number[] = positions[0];
    const last: number[] = positions[positions.length - 1];
    const isClosed: boolean = isRing && positions.length > 1 &&
      first[0] === last[0] && first[1] === last[1];
    const end: number = isClosed ? positions.length - 1 : positions.length;

    for (let index: number = 0; index < end; index += 1) {
      const position: number[] = positions[index];
      const [longitude, latitude]: number[] = this.transformPosition(position, this.sourceCrs!, WGS84);
      const marker: L.Marker = L.marker([latitude, longitude], {
        draggable: true,
        keyboard: true,
        title: this.t("map.vertexTitle"),
        icon: L.divIcon({
          className: "",
          html: '<span class="vertex-marker"></span>',
          iconSize: [12, 12],
          iconAnchor: [6, 6]
        })
      });

      const updatePosition = (event: any): void => {
        const { lat, lng }: { lat: number; lng: number } = event.target.getLatLng();
        const updated: number[] = this.transformPosition([lng, lat], WGS84, this.sourceCrs!);
        position[0] = updated[0];
        position[1] = updated[1];
        if (isClosed && index === 0) {
          last[0] = updated[0];
          last[1] = updated[1];
        }
        this.updateRenderedPolygon(featureIndex);
      };

      marker.on("drag", updatePosition);
      marker.on("dragend", (event: L.LeafletEvent) => {
        updatePosition(event);
        this.setStatus("status.vertexUpdated");
      });
      marker.addTo(this.editLayer);
    }
  }

  private startPolygonDrag(event: L.LeafletMouseEvent, layer: L.Polygon, featureIndex: number): void {
    if (!this.moving || this.editing || !this.map || !this.sourceData) return;
    if ((event.originalEvent as MouseEvent).button !== undefined &&
        (event.originalEvent as MouseEvent).button !== 0) {
      return;
    }

    L.DomEvent.stopPropagation(event.originalEvent);
    event.originalEvent.preventDefault();

    const sourceFeature: GeoJsonData["features"][number] = this.sourceData.features[featureIndex];
    const originalGeometry: any = JSON.parse(JSON.stringify(sourceFeature.geometry));
    const start: number[] = this.transformPosition(
      [event.latlng.lng, event.latlng.lat],
      WGS84,
      this.sourceCrs!
    );
    const mapWasDragging: boolean = this.map.dragging.enabled();
    let draggedGeometry: any = originalGeometry;

    this.map.dragging.disable();

    const onMouseMove = (mouseEvent: MouseEvent): void => {
      if (!this.map) return;
      const pointer: L.LatLng = this.map.mouseEventToLatLng(mouseEvent);
      const current: number[] = this.transformPosition(
        [pointer.lng, pointer.lat],
        WGS84,
        this.sourceCrs!
      );
      draggedGeometry = this.translateGeometry(
        originalGeometry,
        current[0] - start[0],
        current[1] - start[1]
      );
      const latlngs: any = this.toLeafletLatLngs(draggedGeometry.coordinates);
      layer.setLatLngs(Array.isArray(latlngs) ? latlngs as L.LatLngExpression[] : [latlngs as L.LatLngExpression]);
    };

    const finishDrag = (): void => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", finishDrag);
      window.removeEventListener("blur", finishDrag);
      if (mapWasDragging && this.map) this.map.dragging.enable();
      sourceFeature.geometry = draggedGeometry;
      this.renderFeatures(false);
      this.setStatus("status.polygonMoved");
    };

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", finishDrag);
    window.addEventListener("blur", finishDrag, { once: true });
  }

  private translateCoordinates(coordinates: any, deltaX: number, deltaY: number): any {
    if (coordinates.length >= 2 && typeof coordinates[0] === "number") {
      return [
        coordinates[0] + deltaX,
        coordinates[1] + deltaY,
        ...coordinates.slice(2)
      ];
    }
    return coordinates.map((child: any) =>
      this.translateCoordinates(child, deltaX, deltaY));
  }

  private translateGeometry(geometry: any, deltaX: number, deltaY: number): any {
    return {
      ...geometry,
      coordinates: this.translateCoordinates(geometry.coordinates, deltaX, deltaY)
    };
  }

  private updateModeControls(): void {
    if (!this.map || !this.editToggle || !this.moveToggle || !this.editLabel || !this.moveLabel) return;

    this.editToggle.classList.toggle("is-active", this.editing);
    this.moveToggle.classList.toggle("is-active", this.moving);
    this.editLabel.textContent = this.t(this.editing ? "map.editDisable" : "map.editEnable");
    this.moveLabel.textContent = this.t(
      this.moving ? "map.moveDisable" : "map.moveEnable"
    );
    this.map.getContainer().classList.toggle("move-mode", this.moving);
    this.map.getContainer().classList.toggle("draw-mode", this.drawing);

    const mapHint: HTMLElement | null = this.elementRef.nativeElement.querySelector("#map-hint");
    if (mapHint) {
      if (this.drawing) {
        mapHint.textContent = this.t("map.hintDrawing");
      } else if (this.moving) {
        mapHint.textContent = this.t("map.hintMoving");
      } else if (this.editing && this.hasPolygonFeature()) {
        mapHint.textContent = this.t("map.hintEditing");
      } else if (this.editing) {
        mapHint.textContent = this.t("map.hintNoPolygon");
      } else if (this.sourceData && this.hasPolygonFeature()) {
        mapHint.textContent = this.t("map.hintDelete");
      } else if (this.sourceData) {
        mapHint.textContent = this.t("map.hintDraw");
      }
    }
  }

  private displayFeatureName(feature: any, index: number): string {
    if (this.generatedFeatures.has(feature)) return this.t("features.newPolygon");
    const properties: Record<string, any> = feature.properties || {};
    const name: any = properties["name"] || properties["id"];
    return typeof name === "string" || typeof name === "number"
      ? String(name)
      : this.t("features.polygonNumber", { number: index + 1 });
  }

  private renderFeatureList(): void {
    if (!this.sourceData) return;
    const featureCount: HTMLElement | null = this.elementRef.nativeElement.querySelector("#feature-count");
    const featureList: HTMLElement | null = this.elementRef.nativeElement.querySelector("#feature-list");
    if (!featureCount || !featureList) return;

    const features: GeoJsonData["features"] = this.sourceData.features;
    featureCount.textContent = this.t(
      features.length === 1 ? "features.countOne" : "features.countMany",
      { count: features.length }
    );
    featureList.replaceChildren();

    if (features.length === 0) {
      const empty: HTMLParagraphElement = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = this.t("features.emptyFile");
      featureList.append(empty);
      return;
    }

    features.slice(0, 12).forEach((feature: GeoJsonData["features"][number], index: number) => {
      const item: HTMLDivElement = document.createElement("div");
      item.className = "feature-item";
      const name: HTMLSpanElement = document.createElement("span");
      name.className = "feature-name";
      name.textContent = this.displayFeatureName(feature, index);
      const type: HTMLSpanElement = document.createElement("span");
      type.className = "feature-type";
      type.textContent = feature.geometry
        ? this.t(`features.geometry.${feature.geometry.type}`)
        : this.t("features.noGeometry");
      item.append(name, type);
      featureList.append(item);
    });

    if (features.length > 12) {
      const more: HTMLParagraphElement = document.createElement("p");
      more.className = "empty-state";
      more.textContent = this.t("features.more", { count: features.length - 12 });
      featureList.append(more);
    }
  }

  private calculatePolygonArea(rings: any[][][]): number {
    const earthRadius: number = 6371000;

    function ringArea(coords: number[][]): number {
      if (coords.length < 3) return 0;

      let total: number = 0;
      for (let i: number = 0; i < coords.length; i++) {
        const [lng1, lat1]: number[] = coords[i];
        const [lng2, lat2]: number[] = coords[(i + 1) % coords.length];

        const lat1Rad: number = (lat1 * Math.PI) / 180;
        const lat2Rad: number = (lat2 * Math.PI) / 180;
        const lngDiffRad: number = ((lng2 - lng1) * Math.PI) / 180;

        total += lngDiffRad * (2 + Math.sin(lat1Rad) + Math.sin(lat2Rad));
      }

      return Math.abs((total * earthRadius * earthRadius) / 2);
    }

    let area: number = 0;
    rings.forEach((ring: any[][], index: number) => {
      const ringAreaValue: number = ringArea(ring);
      area += index === 0 ? ringAreaValue : -ringAreaValue;
    });

    return Math.abs(area);
  }

  private updateAreaDisplay(): void {
    const areaValue: HTMLElement | null = this.elementRef.nativeElement.querySelector("#area-value");
    const areaUnitSelect: HTMLSelectElement | null = this.elementRef.nativeElement.querySelector("#area-unit-select") as HTMLSelectElement;
    if (!this.sourceData || !areaValue) return;

    const polygonFeatures: GeoJsonData["features"] = this.sourceData.features.filter((feature: GeoJsonData["features"][number]) =>
      this.isPolygonGeometry(feature.geometry)
    );

    if (polygonFeatures.length === 0) {
      areaValue.textContent = this.t("area.waiting");
      return;
    }

    let totalAreaM2: number = 0;

    polygonFeatures.forEach((feature: GeoJsonData["features"][number]) => {
      const geometry: any = this.transformGeometry(feature.geometry, this.sourceCrs!, WGS84);

      if (geometry.type === "Polygon") {
        totalAreaM2 += this.calculatePolygonArea(geometry.coordinates);
      } else if (geometry.type === "MultiPolygon") {
        geometry.coordinates.forEach((polygon: any) => {
          totalAreaM2 += this.calculatePolygonArea(polygon);
        });
      }
    });

    // Auto-switch to hectares if area is greater than 10,000 m² and user hasn't manually selected a unit
    if (totalAreaM2 > 10000 && this.areaUnit === "m2") {
      this.areaUnit = "ha";
      if (areaUnitSelect) {
        areaUnitSelect.value = "ha";
      }
    }

    let displayValue: string;
    if (this.areaUnit === "ha") {
      const hectares: number = totalAreaM2 / 10000;
      displayValue = `${hectares.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })} ha`;
    } else {
      displayValue = `${totalAreaM2.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })} m²`;
    }

    areaValue.textContent = displayValue;
  }

  private async exportGeoJson(): Promise<void> {
    if (!this.sourceData) return;
    const output: GeoJsonData = {
      ...this.sourceData,
      crs: this.sourceData.crs || {
        type: "name",
        properties: { name: this.sourceCrsName! }
      }
    };
    const contents: string = `${JSON.stringify(output, null, 2)}\n`;

    const fileNameElement: HTMLElement | null = this.elementRef.nativeElement.querySelector("#file-name");
    const filename: string = `${fileNameElement?.textContent.replace(/\.(geo)?json$/i, "") || "geojson"}-${this.t("export.editedSuffix")}.geojson`;

    try {
      const desktopWindow: TranslationBridgeWindow = window as TranslationBridgeWindow;
      if (desktopWindow.desktop && typeof desktopWindow.desktop.saveGeoJson === "function") {
        const result: { canceled?: boolean } | null = await desktopWindow.desktop.saveGeoJson({
          filename,
          contents,
          dialogTitle: this.t("export.dialogTitle")
        });
        if (!result || result.canceled) {
          this.setStatus("status.exportCanceled");
          return;
        }
        this.setStatus("status.saved");
        return;
      }

      const blob: Blob = new Blob([contents], { type: "application/geo+json" });
      const url: string = URL.createObjectURL(blob);
      const download: HTMLAnchorElement = document.createElement("a");
      download.href = url;
      download.download = filename;
      document.body.append(download);
      download.click();
      download.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.setStatus("status.exported");
    } catch (error) {
      this.setStatus("errors.export", true);
    }
  }

  private refreshLocalizedMapUi(): void {
    if (!this.map) return;

    const zoomInButton: HTMLElement | null = this.map.getContainer().querySelector(".leaflet-control-zoom-in") as HTMLElement;
    const zoomOutButton: HTMLElement | null = this.map.getContainer().querySelector(".leaflet-control-zoom-out") as HTMLElement;
    if (zoomInButton) {
      zoomInButton.title = this.t("map.zoomIn");
      zoomInButton.setAttribute("aria-label", this.t("map.zoomIn"));
    }
    if (zoomOutButton) {
      zoomOutButton.title = this.t("map.zoomOut");
      zoomOutButton.setAttribute("aria-label", this.t("map.zoomOut"));
    }

    if (this.centerPolygonButton) {
      this.centerPolygonButton.title = this.t("map.centerPolygon");
      this.centerPolygonButton.setAttribute("aria-label", this.t("map.centerPolygon"));
    }
    if (this.drawPolygonButton) {
      this.drawPolygonButton.title = this.t("map.drawPolygon");
      this.drawPolygonButton.setAttribute("aria-label", this.t("map.drawPolygon"));
    }
    if (this.deletePolygonButton) {
      this.deletePolygonButton.title = this.t("map.deletePolygon");
      this.deletePolygonButton.setAttribute("aria-label", this.t("map.deletePolygon"));
    }

    const fileName: HTMLElement | null = this.elementRef.nativeElement.querySelector("#file-name");
    const newMapCreated: boolean = Boolean(fileName && fileName.textContent === this.t("features.newPolygon"));
    if (fileName && newMapCreated) fileName.textContent = this.t("upload.newMap");

    if (this.polygonActionsMenu) {
      const h2: HTMLElement | null = this.polygonActionsMenu.querySelector("h2");
      const hint: HTMLElement | null = this.polygonActionsMenu.querySelector(".map-action-hint");
      if (h2) h2.textContent = this.t("map.actions.title");
      if (hint) hint.textContent = this.t("map.drawHint");
    }

    if (this.finishDrawingButton) this.finishDrawingButton.textContent = this.t("map.finishDrawing");
    if (this.cancelDrawingButton) this.cancelDrawingButton.textContent = this.t("map.cancelDrawing");

    this.updateModeControls();
    if (this.sourceData) this.renderFeatureList();
    this.updateAreaDisplay();
    this.setStatus("status.initial");
  }

  // ===================================
  // Recent Maps History Methods
  // ===================================

  private async loadRecentMaps(): Promise<void> {
    try {
      this.recentMaps = await this.indexedDbService.getRecentMaps(10);
    } catch (error) {
      console.error("Error loading recent maps:", error);
      this.recentMaps = [];
    } finally {
      this.changeDetectorRef.markForCheck();
    }
  }

  async loadStoredMap(mapId: string): Promise<void> {
    try {
      const storedMap = await this.indexedDbService.getMap(mapId);
      if (!storedMap) {
        this.setStatus("errors.fileNotFound", true);
        return;
      }

      const parsed = storedMap.data;
      this.validateGeoJson(parsed);
      const crsName = this.getCrsName(parsed);
      const projection = this.getProjection(crsName);

      this.stopDrawingMode();
      this.sourceData = parsed;
      this.sourceCrs = projection.code;
      this.sourceCrsName = crsName;
      this.editing = false;
      this.moving = false;
      this.selectedFeatureIndex = null;
      this.areaUnit = "m2";
      const areaUnitSelect = this.elementRef.nativeElement.querySelector("#area-unit-select") as HTMLSelectElement;
      if (areaUnitSelect) {
        areaUnitSelect.value = "m2";
      }
      this.setActionsMenuOpen(true);

      const fileName = this.elementRef.nativeElement.querySelector("#file-name");
      const crsLabel = this.elementRef.nativeElement.querySelector("#crs-label");
      const exportButton = this.elementRef.nativeElement.querySelector("#export-button") as HTMLButtonElement;
      if (fileName) fileName.textContent = storedMap.name;
      if (crsLabel) crsLabel.textContent = projection.label;
      if (exportButton) exportButton.disabled = false;

      this.updateModeControls();
      this.renderFeatureList();
      this.renderFeatures(true);
      this.updateGeometryControls();
      this.setStatus("status.fileLoaded");
    } catch (error) {
      this.setStatus(
        (error as any)?.translationKey || "errors.openFile",
        true,
        (error as any)?.translationParameters
      );
    }
  }

  async deleteStoredMap(mapId: string): Promise<void> {
    try {
      await this.indexedDbService.deleteMap(mapId);
      await this.loadRecentMaps();
      this.setStatus("status.mapDeleted");
    } catch (error) {
      console.error("Error deleting map:", error);
      this.setStatus("errors.deleteMap", true);
    }
  }
}
