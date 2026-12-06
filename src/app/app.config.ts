import { ApplicationConfig, Injectable, isDevMode } from "@angular/core";
import { provideTransloco, TranslocoLoader, Translation } from "@jsverse/transloco";
import { Observable, of } from "rxjs";
import en from "../assets/i18n/en.json";
import fr from "../assets/i18n/fr.json";
import ptAO from "../assets/i18n/pt-AO.json";
import ptBR from "../assets/i18n/pt-BR.json";
import ptPT from "../assets/i18n/pt-PT.json";

const translations: Record<string, Translation> = {
  en,
  fr,
  "pt-AO": ptAO,
  "pt-BR": ptBR,
  "pt-PT": ptPT
};

@Injectable({ providedIn: "root" })
class AppTranslocoLoader implements TranslocoLoader {
  getTranslation(language: string): Observable<Translation> {
    return of(translations[language] ?? en);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideTransloco({
      config: {
        availableLangs: ["en", "pt-AO", "pt-BR", "pt-PT", "fr"],
        defaultLang: "en",
        fallbackLang: "en",
        reRenderOnLangChange: true,
        prodMode: !isDevMode()
      },
      loader: AppTranslocoLoader
    })
  ]
};
