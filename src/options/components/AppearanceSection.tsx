import { SegmentedControl } from "../../components/SegmentedControl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import type { BadgeStyle, UserSettings } from "../../types/settings";
import { t, type MessageKey } from "../../i18n";
import { BadgePreview } from "./BadgePreview";
import { OptionsSection } from "./OptionsSection";
import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";
import { ThemePreferenceControl } from "./ThemePreferenceControl";

type AppearanceSectionProps = {
  settings: UserSettings;
  onSettingChange: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => void;
};

const badgeStyles: ReadonlyArray<[BadgeStyle, MessageKey]> = [
  ["default", "styleDefault"],
  ["compact", "styleCompact"],
  ["minimal", "styleMinimal"],
];

export function AppearanceSection({
  settings,
  onSettingChange,
}: AppearanceSectionProps) {
  return (
    <OptionsSection id="appearance" title={t("appearance")}>
      <SettingsGroup>
        <SettingsRow label={t("theme")} description={t("themeHint")}>
          <ThemePreferenceControl />
        </SettingsRow>
        <SettingsRow label={t("badgeStyle")} description={t("badgeStyleHint")} descriptionId="badge-style-description">
          <div className="grid gap-1.5">
            <SegmentedControl
              items={badgeStyles.map(([value, label]) => ({ value, label: t(label) }))}
              value={settings.badgeStyle}
              ariaLabel={t("badgeStyle")}
              ariaDescribedBy="badge-style-description"
              onValueChange={(badgeStyle) => onSettingChange("badgeStyle", badgeStyle)}
            />
            <BadgePreview badgeStyle={settings.badgeStyle} />
          </div>
        </SettingsRow>
        <SettingsRow
          label={t("badgeVisibility")}
          description={t("badgeVisibilityHint")}
          htmlFor="badge-visibility"
        >
          <Select value={settings.badgeVisibility} onValueChange={(value) => onSettingChange("badgeVisibility", value as UserSettings["badgeVisibility"])}>
            <SelectTrigger id="badge-visibility" className="w-full" aria-describedby="badge-visibility-description"><SelectValue>{t(settings.badgeVisibility === "always" ? "alwaysShow" : "showOnHover")}</SelectValue></SelectTrigger>
            <SelectContent position="popper" collisionPadding={8} className="w-[var(--radix-select-trigger-width)]">
              <SelectItem value="always">{t("alwaysShow")}</SelectItem>
              <SelectItem value="hover">{t("showOnHover")}</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>
      </SettingsGroup>
    </OptionsSection>
  );
}
