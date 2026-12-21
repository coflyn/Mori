import en from "./locales/en.ts";
import ckb from "./locales/ckb.ts";
import id from "./locales/id.ts";
import ja from "./locales/ja.ts";
import ko from "./locales/ko.ts";
import zh from "./locales/zh.ts";
import ar from "./locales/ar.ts";
import ru from "./locales/ru.ts";
import tl from "./locales/tl.ts";
import hi from "./locales/hi.ts";
import es from "./locales/es.ts";

// Two keys hold string arrays; every other value is a string
export type Locale = Record<string, string> & {
  "howtouse-steps": string[];
  "loader-phrases": string[];
};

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
} as unknown as Record<string, Locale>;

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

// The one current-language state; switchLanguage updates it
export let currentLang = getInitialLanguage();
export function setCurrentLang(v: string) {
  currentLang = v;
}

// Falls back to English, then to the key; params replace ${name} placeholders
export function t(key: string, params: Record<string, unknown> = {}, lang: string | null = null) {
  const activeLang = lang || currentLang;
  let text =
    translations[activeLang]?.[key] ?? translations["en"]?.[key] ?? key;

  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      text = text.replaceAll(`\${${k}}`, String(v));
    }
  }
  return text;
}
