import { SegmentedControl } from "../../components/SegmentedControl";
import type { CurrencyDefinition } from "../../data/currencies";
import { t, type MessageKey } from "../../i18n";
import { RateStatus } from "../../settings/components/RateStatus";
import type { CombinedRateStatus } from "../../popup/rateStatus";
import type { NumberFormat, UserSettings } from "../../types/settings";
import { formatBadgeCurrency } from "../../utils/displayFormatting";
import { CurrencyField } from "./CurrencyField";
import { OptionsSection } from "./OptionsSection";
import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";

type CurrenciesSectionProps = {
  settings: UserSettings;
  currencies: readonly CurrencyDefinition[];
  rateStatus: CombinedRateStatus;
  isRefreshingRates: boolean;
  onSettingChange: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => void;
  onTargetCurrencyChange: (currency: string) => void;
  onToggleFavorite: (currency: string) => void;
  onRefreshRates: () => void;
};

// Long enough for the three formats to differ.
const EXAMPLE_PRICE = 12345.67;
const priceFormats: ReadonlyArray<[NumberFormat, MessageKey]> = [
  ["exact", "formatExact"],
  ["whole", "formatWhole"],
  ["short", "formatShort"],
];

export function CurrenciesSection({
  settings,
  currencies,
  rateStatus,
  isRefreshingRates,
  onSettingChange,
  onTargetCurrencyChange,
  onToggleFavorite,
  onRefreshRates,
}: CurrenciesSectionProps) {
  return (
    <OptionsSection id="currencies" title={t("currencies")}>
      <SettingsGroup>
        <SettingsRow
          label={t("targetCurrency")}
          description={t("targetCurrencyHint")}
          htmlFor="target-currency"
        >
          <CurrencyField
            id="target-currency"
            label={t("targetCurrency")}
            currencies={currencies}
            value={settings.targetCurrency}
            favorites={settings.favoriteCurrencies}
            describedBy="target-currency-description"
            onChange={onTargetCurrencyChange}
            onToggleFavorite={onToggleFavorite}
          />
        </SettingsRow>
        <SettingsRow label={t("priceFormat")} description={t("priceFormatHint")}>
          <div className="grid gap-1.5">
            <SegmentedControl
              items={priceFormats.map(([value, label]) => ({ value, label: t(label) }))}
              value={settings.numberFormat}
              ariaLabel={t("priceFormat")}
              ariaDescribedBy="price-format-example"
              onValueChange={(numberFormat) => onSettingChange("numberFormat", numberFormat)}
            />
            <p id="price-format-example" dir="auto" className="text-center text-[0.8125rem] leading-5 text-muted-foreground tabular-nums">
              {formatBadgeCurrency(EXAMPLE_PRICE, settings.targetCurrency, settings.numberFormat)}
            </p>
          </div>
        </SettingsRow>
        <SettingsRow label={t("exchangeRates")} description={t("exchangeRatesHint")}>
          <RateStatus
            status={rateStatus}
            isRefreshing={isRefreshingRates}
            onRefresh={onRefreshRates}
          />
        </SettingsRow>
      </SettingsGroup>
    </OptionsSection>
  );
}
