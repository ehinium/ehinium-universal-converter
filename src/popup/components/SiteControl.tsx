import { useRef } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { t } from "../../i18n";
import { describeSite } from "../siteStatus";
import type { UserSettings } from "../../types/settings";

type SiteControlProps = {
  settings: UserSettings;
  hostname: string | null;
  siteIsAllowed: boolean;
  needsReload: boolean;
  /** Null while the currency is detected from the page. */
  siteCurrency: string | null;
  focusSiteCurrency: boolean;
  onPickSiteCurrency: () => void;
  onResetSiteCurrency: () => void;
  onSiteChange: (enabled: boolean) => void;
  onEnabledChange: (enabled: boolean) => void;
  onReload: () => void;
};

export function SiteControl({
  settings,
  hostname,
  siteIsAllowed,
  needsReload,
  siteCurrency,
  focusSiteCurrency,
  onPickSiteCurrency,
  onResetSiteCurrency,
  onSiteChange,
  onEnabledChange,
  onReload,
}: SiteControlProps) {
  const siteCurrencyRef = useRef<HTMLButtonElement>(null);
  const siteCurrencyLabel = siteCurrency ?? t("automatic");
  const waitingForReload = settings.enabled && siteIsAllowed && needsReload;
  const status = !settings.enabled
    ? t("rulesKept")
    : !hostname
      ? t("pageNotSupported")
      : waitingForReload
        ? t("reloadToConvert")
        : describeSite(settings, hostname);

  return (
    <section aria-label={t("pageConversion")} className="grid gap-2">
      <div className="flex min-h-11 items-start justify-between gap-4">
        <div className="min-w-0">
          {settings.enabled && hostname ? (
            <Label htmlFor="current-site-enabled" className="block leading-5 [overflow-wrap:anywhere]">
              <span className="sr-only">{t("convert")} </span>
              {hostname}
            </Label>
          ) : (
            <p className="text-sm leading-5 font-medium">
              {t(settings.enabled ? "notAvailableHere" : "offEverywhere")}
            </p>
          )}
          <p id="site-status" role="status" className="text-[0.8125rem] leading-5 text-muted-foreground [overflow-wrap:anywhere]">
            {status}
          </p>
        </div>
        {settings.enabled && hostname ? (
          <Switch
            id="current-site-enabled"
            className="mt-0.5"
            checked={siteIsAllowed}
            aria-describedby="site-status"
            onCheckedChange={onSiteChange}
          />
        ) : null}
      </div>
      {settings.enabled && hostname && siteIsAllowed && settings.converterMode !== "units" ? (
        <div className="flex min-h-7 items-center gap-1 text-[0.8125rem] leading-5">
          <span className="me-auto">{t("pricesHereAreIn")}</span>
          {siteCurrency ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t("resetSiteCurrency")}
              onClick={() => {
                onResetSiteCurrency();
                // This button goes away with the choice it resets.
                siteCurrencyRef.current?.focus();
              }}
            >
              {t("reset")}
            </Button>
          ) : null}
          <Button
            ref={siteCurrencyRef}
            type="button"
            variant="ghost"
            size="sm"
            className="-me-2"
            autoFocus={focusSiteCurrency}
            aria-label={t("siteCurrencyValue", siteCurrencyLabel)}
            onClick={onPickSiteCurrency}
          >
            {siteCurrencyLabel}
            <ChevronRight aria-hidden="true" className="text-muted-foreground rtl:-scale-x-100" />
          </Button>
        </div>
      ) : null}
      <div className="flex gap-2">
        {waitingForReload ? (
          <Button type="button" size="sm" onClick={onReload}>{t("reloadPage")}</Button>
        ) : null}
        {/* One button for both directions, so keyboard focus survives the change. */}
        <Button
          type="button"
          size="sm"
          variant={settings.enabled ? "outline" : "default"}
          onClick={() => onEnabledChange(!settings.enabled)}
        >
          {t(settings.enabled ? "turnOffEverywhere" : "turnOn")}
        </Button>
      </div>
    </section>
  );
}
