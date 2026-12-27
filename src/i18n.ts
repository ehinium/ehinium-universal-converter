import en, {
  badgeLabel, badgeLabelPlain, clickToCopy, copied, copyFailed, pressEnterToCopy, tomanAmount,
} from "../public/_locales/en/messages.json";

export type MessageKey = keyof typeof en;

// Chrome picks the language file. Without an answer from it: all English texts for tests and the dev server,
// and in the extension those of a badge, which a page that outlived an update can still add.
const fallback: Partial<Record<MessageKey, { message: string }>> = import.meta.env?.PROD
  ? { badgeLabel, badgeLabelPlain, clickToCopy, copied, copyFailed, pressEnterToCopy, tomanAmount }
  : en;
const templates = new Map<MessageKey, string>();

function readTemplate(key: MessageKey): string {
  try {
    // "$1" stays in the text and is filled in by t(), so each text is read from Chrome once.
    const template = chrome.i18n.getMessage(key, ["$1", "$2"]);
    if (template) return template;
  } catch {
    // No extension around the page, or a page that outlived an update of the extension.
  }
  return fallback[key]?.message.replaceAll("$$", "$") ?? "";
}

/** The text in the browser's language. `$1` and `$2` in it are replaced by the values. */
export function t(key: MessageKey, ...values: string[]): string {
  let template = templates.get(key);
  if (template === undefined) {
    template = readTemplate(key);
    templates.set(key, template);
  }
  return template.replace(/\$([12])/gu, (_placeholder, index: string) => values[Number(index) - 1] ?? "");
}

/** The language of the browser, which can be one without a translation. */
export function browserLanguage(): string {
  try {
    return Intl.getCanonicalLocales(chrome.i18n.getUILanguage())[0];
  } catch {
    // Some Linux systems report codes that Intl refuses, such as "en-US@posix".
    return "en-US";
  }
}

export function localizeDocument(title: MessageKey): void {
  document.documentElement.lang = t("languageCode");
  document.documentElement.dir = t("direction");
  document.title = t(title);
  // Asked for before the first text is drawn, which would otherwise move when the font arrives.
  if (document.documentElement.lang === "fa") void document.fonts.load("1em Vazirmatn");
}
