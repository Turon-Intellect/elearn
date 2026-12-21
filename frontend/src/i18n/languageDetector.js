import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import enRegister from "./locales/en/registerAndLogin.json"
import uzRegister from "./locales/uz/registerAndLogin.json"
import ruRegister from "./locales/ru/registerAndLogin.json"
import enOthers from "./locales/en/others.json"
import uzOthers from "./locales/uz/others.json"
import ruOthers from "./locales/ru/others.json"
i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: "uz",
    supportedLngs: ["en", "uz", "ru"],
    interpolation: { escapeValue: false },
 
    resources: {
      en: {translation: { ...enRegister, ...enOthers }},
      uz: {translation: { ...uzRegister, ...uzOthers }},
      ru: {translation: { ...ruRegister, ...ruOthers }},
    },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
    },
  });

export default i18n;

