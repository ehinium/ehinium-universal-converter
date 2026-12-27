import { useEffect, useRef, useState } from "react";
import { SegmentedControl } from "../../components/SegmentedControl";
import { Button } from "../../components/ui/button";
import type { CurrencyDefinition } from "../../data/currencies";
import { t } from "../../i18n";
import type { UserSettings } from "../../types/settings";
import { CurrencyField } from "./CurrencyField";
import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";

type FirstRunSetupProps = {
  settings: UserSettings;
  currencies: readonly CurrencyDefinition[];
  onTargetCurrencyChange: (currency: string) => void;
  onToggleFavorite: (currency: string) => void;
  onUnitSystemChange: (unitSystem: UserSettings["unitSystem"]) => void;
  onClose: () => void;
};

/** Shown once, in the tab that opens after installing. */
export function FirstRunSetup({
  settings,
  currencies,
  onTargetCurrencyChange,
  onToggleFavorite,
  onUnitSystemChange,
  onClose,
}: FirstRunSetupProps) {
  const [done, setDone] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const unitSystem = settings.unitSystem === "imperial" ? "imperial" : "metric";

  useEffect(() => {
    // The button that was pressed is gone.
    if (done) titleRef.current?.focus();
  }, [done]);

  function confirm(): void {
    // Storing the settings of a new install can fail, and then the shown system is not the stored one.
    if (settings.unitSystem !== unitSystem) onUnitSystemChange(unitSystem);
    // Reloading the tab must not bring the question back.
    window.history.replaceState(null, "", "?done");
    setDone(true);
  }

  return (
    <section aria-labelledby="setup-title" className="grid max-w-xl gap-4">
      <div className="grid gap-1">
        <h2 id="setup-title" ref={titleRef} tabIndex={-1} className="text-xl leading-7 font-semibold tracking-tight outline-none">
          {t(done ? "setupDoneTitle" : "setupTitle")}
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">{t(done ? "setupDoneText" : "setupText")}</p>
      </div>
      {done ? (
        <Button type="button" variant="outline" className="justify-self-start" onClick={onClose}>{t("allSettings")}</Button>
      ) : (
        <>
          <SettingsGroup>
            <SettingsRow label={t("convertPricesTo")} htmlFor="target-currency">
              <CurrencyField
                id="target-currency"
                label={t("convertPricesTo")}
                currencies={currencies}
                value={settings.targetCurrency}
                favorites={settings.favoriteCurrencies}
                onChange={onTargetCurrencyChange}
                onToggleFavorite={onToggleFavorite}
              />
            </SettingsRow>
            <SettingsRow label={t("convertMeasurementsTo")}>
              <SegmentedControl
                className="grid-cols-2"
                items={[
                  { value: "metric", label: t("metric") },
                  { value: "imperial", label: t("imperial") },
                ]}
                value={unitSystem}
                ariaLabel={t("convertMeasurementsTo")}
                onValueChange={onUnitSystemChange}
              />
            </SettingsRow>
          </SettingsGroup>
          <Button type="button" className="mt-2" onClick={confirm}>{t("looksRight")}</Button>
        </>
      )}
    </section>
  );
}
