import { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Separator } from "../components/ui/separator";
import { DiagnosticsPanel } from "./DiagnosticsPanel";
import { ManualConversionPanel } from "./components/ManualConversionPanel";
import { PopupFooter } from "./components/PopupFooter";
import { PopupHeader } from "./components/PopupHeader";
import { SiteControl } from "./components/SiteControl";
import { t } from "../i18n";
import { getSiteCurrency } from "../services/domainRules";
import { CurrencyPicker } from "../settings/components/CurrencyPicker";
import { getUnitExample } from "../settings/manualFeedback";
import { useSettingsController } from "../settings/useSettingsController";

type PickerChoice = "target" | "site";

export default function App() {
  const controller = useSettingsController("popup");
  const { settings, currencies, error, isLoading, manualFeedback } = controller;
  // What the open picker chooses and the search text it opens with, or null while it is closed.
  const [picker, setPicker] = useState<{ choice: PickerChoice; query: string } | null>(null);
  const [lastChoice, setLastChoice] = useState<PickerChoice | null>(null);
  const ready = settings !== null;
  const pickerIsOpen = picker !== null;

  function openPicker(choice: PickerChoice, query = ""): void {
    setPicker({ choice, query });
    setLastChoice(choice);
  }

  // Typing a letter anywhere outside a text field starts a currency search.
  useEffect(() => {
    if (!ready || pickerIsOpen) return;

    function onKeyDown(event: KeyboardEvent): void {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement || !/^\p{L}$/u.test(event.key)) return;
      event.preventDefault();
      openPicker("target", event.key);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ready, pickerIsOpen]);

  if (isLoading) {
    return (
      <main className="popup-shell" aria-busy="true">
        <PopupHeader onOpenSettings={controller.openOptionsPage} />
        <p className="text-[0.8125rem] text-muted-foreground" role="status">{t("loadingSettings")}</p>
      </main>
    );
  }

  if (!settings || !manualFeedback) {
    return (
      <main className="popup-shell">
        <PopupHeader onOpenSettings={controller.openOptionsPage} />
        <Alert variant="destructive">
          <AlertTitle>{t("settingsNotLoaded")}</AlertTitle>
          <AlertDescription>{t("reopenPopup")}</AlertDescription>
        </Alert>
      </main>
    );
  }

  const siteCurrency = getSiteCurrency(controller.currentHostname ?? "", settings.siteCurrencies) ?? null;

  if (picker) {
    const choosesTarget = picker.choice === "target";
    return (
      <main
        className="popup-shell popup-picker"
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          // Without this Chrome closes the whole popup.
          event.preventDefault();
          setPicker(null);
        }}
      >
        <header className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" className="-ms-2 px-2" aria-label={t("back")} onClick={() => setPicker(null)}>
            <ArrowLeft aria-hidden="true" className="rtl:-scale-x-100" />
          </Button>
          <h1 className="text-sm font-medium">{t(choosesTarget ? "convertPricesTo" : "pricesHereAreIn")}</h1>
        </header>
        {choosesTarget ? null : (
          <p className="text-[0.8125rem] leading-5 text-muted-foreground">{t("siteCurrencyHint")}</p>
        )}
        <CurrencyPicker
          currencies={currencies}
          value={choosesTarget ? settings.targetCurrency : siteCurrency ?? ""}
          favorites={settings.favoriteCurrencies}
          initialQuery={picker.query}
          listClassName="min-h-0 flex-1"
          onSelect={(code) => {
            (choosesTarget ? controller.updateTargetCurrency : controller.updateSiteCurrency)(code);
            setPicker(null);
          }}
          onToggleFavorite={controller.toggleFavorite}
        />
      </main>
    );
  }

  const targetName = currencies.find(({ code }) => code === settings.targetCurrency)?.name;

  return (
    <main className="popup-shell">
      <PopupHeader onOpenSettings={controller.openOptionsPage} />

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Button
        id="target-currency"
        type="button"
        variant="outline"
        className="h-auto w-full justify-between gap-3 px-3 py-2.5 text-start"
        autoFocus={lastChoice === "target"}
        onClick={() => openPicker("target")}
      >
        <span className="grid min-w-0">
          <span className="text-xs leading-4 font-normal text-muted-foreground group-hover/button:text-foreground">{t("convertPricesTo")}</span>
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="text-2xl leading-8 font-semibold tracking-tight">{settings.targetCurrency}</span>
            <span className="truncate text-sm font-normal" title={targetName}>{targetName}</span>
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="text-muted-foreground rtl:-scale-x-100" />
      </Button>

      <SiteControl
        settings={settings}
        hostname={controller.currentHostname}
        siteIsAllowed={controller.currentSiteIsAllowed}
        needsReload={controller.pageNeedsReload}
        siteCurrency={siteCurrency}
        focusSiteCurrency={lastChoice === "site"}
        onPickSiteCurrency={() => openPicker("site")}
        onResetSiteCurrency={() => controller.updateSiteCurrency(null)}
        onSiteChange={(enabled) => {
          // The site currency comes back with the site, and must not take focus from this switch.
          setLastChoice(null);
          controller.setCurrentSiteEnabled(enabled);
        }}
        onEnabledChange={(enabled) => {
          setLastChoice(null);
          controller.updateSetting("enabled", enabled);
        }}
        onReload={controller.reloadPage}
      />

      <Separator />

      <ManualConversionPanel
        input={controller.manualInput}
        result={controller.manualResult}
        feedback={manualFeedback}
        unitExample={getUnitExample(settings)}
        isConverting={controller.isManualConverting}
        copyLabel={controller.copyLabel}
        inputRef={controller.manualInputRef}
        onInputChange={controller.updateManualInput}
        onBlur={controller.formatManualInput}
        onPaste={controller.formatPastedManualInput}
        onCopy={controller.copyManualResult}
      />

      {__EUC_DIAGNOSTICS__ ? <DiagnosticsPanel /> : null}

      <PopupFooter
        rateStatus={controller.rateStatus}
        isRefreshing={controller.isRefreshingRates}
        onRefresh={controller.refreshRates}
      />
    </main>
  );
}
