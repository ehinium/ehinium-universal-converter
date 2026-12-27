import { Switch } from "../../components/ui/switch";
import { SegmentedControl } from "../../components/SegmentedControl";
import { conversionModeOptions } from "../../settings/conversion-mode-options";
import type { UserSettings } from "../../types/settings";
import { t } from "../../i18n";
import { OptionsSection } from "./OptionsSection";
import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";

type GeneralSectionProps = {
  settings: UserSettings;
  onEnabledChange: (enabled: boolean) => void;
  onModeChange: (mode: UserSettings["converterMode"]) => void;
};

export function GeneralSection({
  settings,
  onEnabledChange,
  onModeChange,
}: GeneralSectionProps) {
  return (
    <OptionsSection id="general" title={t("general")}>
      <SettingsGroup>
        <SettingsRow
          label={t("convertWebPages")}
          description={t("convertWebPagesHint")}
          htmlFor="extension-enabled"
          inline
        >
          <Switch
            id="extension-enabled"
            checked={settings.enabled}
            aria-describedby="extension-enabled-description"
            onCheckedChange={onEnabledChange}
          />
        </SettingsRow>
        <SettingsRow
          label={t("whatToConvert")}
        >
          <SegmentedControl
            id="conversion-mode"
            items={conversionModeOptions}
            value={settings.converterMode}
            ariaLabel={t("whatToConvert")}
            onValueChange={onModeChange}
          />
        </SettingsRow>
      </SettingsGroup>
    </OptionsSection>
  );
}
