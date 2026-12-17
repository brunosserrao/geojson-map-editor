import { TranslationParameters } from "./translation";

export interface TranslationBridgeWindow extends Window {
  geojsonTranslate?: (key: string, parameters?: TranslationParameters) => string;
  desktop?: {
    saveGeoJson?: (options: {
      filename: string;
      contents: string;
      dialogTitle: string;
    }) => Promise<{ canceled?: boolean } | null>;
  };
}