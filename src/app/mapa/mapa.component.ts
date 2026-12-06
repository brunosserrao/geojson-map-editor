import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewEncapsulation
} from "@angular/core";
import { Meta, Title } from "@angular/platform-browser";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { Subscription } from "rxjs";
import { initializeMapEditor } from "./mapa-editor.js";

type Language = "en" | "pt-AO" | "pt-BR" | "pt-PT" | "fr";
type TranslationParameters = Record<string, string | number>;

interface TranslationBridgeWindow extends Window {
  geojsonTranslate?: (key: string, parameters?: TranslationParameters) => string;
}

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

@Component({
  selector: "app-mapa",
  standalone: true,
  imports: [TranslocoPipe],
  templateUrl: "./mapa.component.html",
  styleUrl: "./mapa.component.css",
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

  private readonly subscriptions = new Subscription();
  private viewReady = false;
  private translationsReady = false;
  private mapEditorCleanup?: () => void;

  constructor(
    private readonly elementRef: ElementRef<HTMLElement>,
    private readonly transloco: TranslocoService,
    private readonly title: Title,
    private readonly meta: Meta
  ) {
    this.currentLanguage = this.getPreferredLanguage();
    this.activeFlag = languageFlags[this.currentLanguage];
    (window as TranslationBridgeWindow).geojsonTranslate = (key, parameters) =>
      String(this.transloco.translate(key, parameters));

    this.subscriptions.add(
      this.transloco.langChanges$.subscribe((language) => {
        if (this.translationsReady) this.applyActiveLanguage(language);
      })
    );

    const initialLanguage = this.currentLanguage;
    this.subscriptions.add(
      this.transloco.load(initialLanguage).subscribe(() => {
        if (this.currentLanguage !== initialLanguage) return;
        this.transloco.setActiveLang(initialLanguage);
        this.applyActiveLanguage(initialLanguage);
        this.translationsReady = true;
        this.initializeMapWhenReady();
      })
    );
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.initializeMapWhenReady();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.mapEditorCleanup?.();
    delete (window as TranslationBridgeWindow).geojsonTranslate;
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
      this.transloco.load(language).subscribe(() => {
        this.transloco.setActiveLang(language);
      })
    );
  }

  private getPreferredLanguage(): Language {
    const savedLanguage = localStorage.getItem("geojson-map-editor:language");
    if (savedLanguage && supportedLanguages.includes(savedLanguage as Language)) {
      return savedLanguage as Language;
    }

    for (const locale of navigator.languages.length
      ? navigator.languages
      : [navigator.language]) {
      const normalized = locale.toLowerCase();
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
    const activeLanguage = this.toSupportedLanguage(language);
    this.currentLanguage = activeLanguage;
    this.activeFlag = languageFlags[activeLanguage];
    document.documentElement.lang = activeLanguage;
    this.title.setTitle(this.transloco.translate<string>("app.title"));
    this.meta.updateTag({
      name: "description",
      content: this.transloco.translate<string>("app.description")
    });
    window.setTimeout(
      () => window.dispatchEvent(new Event("geojson-language-changed")),
      0
    );
  }

  private initializeMapWhenReady(): void {
    if (!this.viewReady || !this.translationsReady || this.mapEditorCleanup) {
      return;
    }

    try {
      this.mapEditorCleanup = initializeMapEditor(
        this.elementRef.nativeElement
      );
    } catch (error) {
      console.error("Could not initialize the map editor.", error);
      this.appLoadFailed = true;
    }
  }
}
