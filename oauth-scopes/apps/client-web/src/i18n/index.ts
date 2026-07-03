import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { en } from "./locales/en.js";
import { es } from "./locales/es.js";
import { ar } from "./locales/ar.js";

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: "en",
    supportedLngs: ["en", "es", "ar"],
    interpolation: { escapeValue: false },
    resources: {
      en: { translation: en },
      es: { translation: es },
      ar: { translation: ar },
    },
  });

const RTL_LANGS = new Set(["ar", "he", "fa", "ur"]);
function applyDir(lang: string) {
  const dir = RTL_LANGS.has(lang.split("-")[0] ?? lang) ? "rtl" : "ltr";
  document.documentElement.dir = dir;
  document.documentElement.lang = lang;
}
applyDir(i18n.language);
i18n.on("languageChanged", applyDir);

export default i18n;
