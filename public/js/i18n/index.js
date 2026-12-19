import en from "./locales/en.js";
import ckb from "./locales/ckb.js";
import id from "./locales/id.js";
import ja from "./locales/ja.js";
import ko from "./locales/ko.js";
import zh from "./locales/zh.js";
import ar from "./locales/ar.js";
import ru from "./locales/ru.js";
import tl from "./locales/tl.js";
import hi from "./locales/hi.js";
import es from "./locales/es.js";

export const translations = {
  en,
  ckb,
  id,
  ja,
  ko,
  zh,
  ar,
  ru,
  tl,
  hi,
  es,
};

// Device language mapped to a supported locale, 'en' if none matches
export function detectSystemLanguage() {
  const navLangs =
    typeof navigator !== "undefined" && Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [typeof navigator !== "undefined" ? navigator.language : "en"];

  for (const raw of navLangs) {
    if (!raw) continue;
    const l = String(raw).toLowerCase();
    if (l.startsWith("zh")) return "zh";
    if (l.startsWith("id") || l.startsWith("in")) return "id";
    if (l.startsWith("ja")) return "ja";
    if (l.startsWith("ko")) return "ko";
    if (l.startsWith("ckb") || l.startsWith("ku")) return "ckb";
    if (l.startsWith("ar")) return "ar";
    if (l.startsWith("ru")) return "ru";
    if (l.startsWith("tl") || l.startsWith("fil")) return "tl";
    if (l.startsWith("hi")) return "hi";
    if (l.startsWith("es")) return "es";
    if (l.startsWith("en")) return "en";
  }
  return "en";
}

// Stored language, else the detected one (saved on first launch)
export function getInitialLanguage() {
  try {
    let lang = localStorage.getItem("mori_lang");
    if (!lang || !translations[lang]) {
      lang = detectSystemLanguage();
      localStorage.setItem("mori_lang", lang);
    }
    return lang;
  } catch {
    return detectSystemLanguage();
  }
}

// Falls back to English, then to the key; params replace ${name} placeholders
export function t(key, params = {}, lang = null) {
  const activeLang = lang || getInitialLanguage();
  let text =
    translations[activeLang]?.[key] ?? translations["en"]?.[key] ?? key;

  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`\${${k}}`, String(v));
    }
  }
  return text;
}
