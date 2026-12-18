import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  Output
} from "@angular/core";
import { TranslocoPipe, TranslocoService } from "@jsverse/transloco";
import { Meta, Title } from "@angular/platform-browser";
import { Subscription } from "rxjs";
import { Language, TranslationParameters, TranslationBridgeWindow } from "../../interfaces";

interface LanguageOption {
  readonly code: Language;
  readonly label: string;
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

const LANGUAGE_STORAGE_KEY: string = "geojson-map-editor:language";

@Component({
  selector: "app-traducao",
  standalone: true,
  imports: [TranslocoPipe],
  templateUrl: "./traducao.component.html",
  styleUrl: "./traducao.component.scss"
})
export class TraducaoComponent implements AfterViewInit, OnDestroy {
  @Input() initialLanguage: Language | null = null;
  @Output() readonly translationsReady: EventEmitter<void> = new EventEmitter<void>();
  @Output() readonly languageChange: EventEmitter<Language> = new EventEmitter<Language>();

  currentLanguage: Language;
  activeFlag: string;
  languageMenuOpen = false;
  readonly languageOptions: LanguageOption[] = supportedLanguages.map((code: Language) => ({
    code,
    label: languageLabels[code]
  }));

  get currentLanguageLabel(): string {
    return languageLabels[this.currentLanguage];
  }

  private readonly subscriptions = new Subscription();
  private translationsReadyFlag = false;
  private viewInitialized = false;
  private pendingTranslationsReady = false;
  private pendingLanguageChange: Language | null = null;

  constructor(
    private readonly elementRef: ElementRef<HTMLElement>,
    private readonly translocoService: TranslocoService,
    private readonly title: Title,
    private readonly meta: Meta
  ) {
    this.currentLanguage = this.initialLanguage ?? this.getPreferredLanguage();
    this.activeFlag = languageFlags[this.currentLanguage];
    (window as TranslationBridgeWindow).geojsonTranslate = (key: string, parameters?: TranslationParameters) =>
      String(this.translocoService.translate(key, parameters));

    this.subscriptions.add(
      this.translocoService.langChanges$.subscribe((language: string) => {
        if (this.translationsReadyFlag) {
          this.applyActiveLanguage(language);
          this.emitLanguageChange(this.toSupportedLanguage(language));
        }
      })
    );

    const initialLanguage: Language = this.currentLanguage;
    this.subscriptions.add(
      this.translocoService.load(initialLanguage).subscribe(() => {
        if (this.currentLanguage !== initialLanguage) return;
        this.translocoService.setActiveLang(initialLanguage);
        this.applyActiveLanguage(initialLanguage);
        this.translationsReadyFlag = true;
        this.emitTranslationsReady();
      })
    );
  }

  ngAfterViewInit(): void {
    this.viewInitialized = true;
    if (this.pendingTranslationsReady) {
      this.pendingTranslationsReady = false;
      this.translationsReady.emit();
    }
    if (this.pendingLanguageChange !== null) {
      const language: Language = this.pendingLanguageChange;
      this.pendingLanguageChange = null;
      this.languageChange.emit(language);
    }
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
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
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    this.subscriptions.add(
      this.translocoService.load(language).subscribe(() => {
        this.translocoService.setActiveLang(language);
      })
    );
  }

  private getPreferredLanguage(): Language {
    const savedLanguage: string | null = localStorage.getItem(LANGUAGE_STORAGE_KEY);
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

  private emitTranslationsReady(): void {
    if (!this.viewInitialized) {
      this.pendingTranslationsReady = true;
      return;
    }
    this.translationsReady.emit();
  }

  private emitLanguageChange(language: Language): void {
    if (!this.viewInitialized) {
      this.pendingLanguageChange = language;
      return;
    }
    this.languageChange.emit(language);
  }
}