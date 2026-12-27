import type { ReactNode } from "react";
import { t } from "../../i18n";
import { OptionsSection } from "./OptionsSection";
import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";

function AboutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="rounded-sm underline underline-offset-4 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      target={href.startsWith("mailto:") ? undefined : "_blank"}
      rel="noreferrer noopener"
    >
      {children}
      {href.startsWith("mailto:") ? null : <span className="sr-only"> {t("opensNewTab")}</span>}
    </a>
  );
}

export function AboutSection() {
  return (
    <OptionsSection id="about" title={t("about")}>
      <SettingsGroup>
        <SettingsRow label={t("version")}>
          <p className="text-sm tabular-nums">{chrome.runtime.getManifest().version}</p>
        </SettingsRow>
        <SettingsRow label={t("rateSources")}>
          <p className="text-sm leading-6">{t("rateSourcesText")}</p>
        </SettingsRow>
        <SettingsRow label={t("madeBy")}>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm leading-6">
            <AboutLink href="mailto:hello@ehsanrp.com">{t("email")}</AboutLink>
            <AboutLink href="https://t.me/ehinium">{t("telegram")}</AboutLink>
            <AboutLink href="https://x.com/ehinium">X</AboutLink>
            <AboutLink href="https://instagram.com/ehinium">{t("instagram")}</AboutLink>
          </p>
        </SettingsRow>
        <SettingsRow label={t("project")}>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm leading-6">
            <AboutLink href="https://github.com/ehinium/ehinium-universal-converter">{t("sourceCode")}</AboutLink>
            <AboutLink href="https://ehinium.github.io/ehinium-universal-converter/privacy.html">{t("privacyPolicy")}</AboutLink>
          </p>
        </SettingsRow>
      </SettingsGroup>
    </OptionsSection>
  );
}
