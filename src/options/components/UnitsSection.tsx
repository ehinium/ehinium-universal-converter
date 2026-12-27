import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { t, type MessageKey } from "../../i18n";
import type { UserSettings } from "../../types/settings";
import { OptionsSection } from "./OptionsSection";
import { SettingsGroup } from "./SettingsGroup";
import { SettingsRow } from "./SettingsRow";

type UnitsSectionProps = {
  settings: UserSettings;
  onSettingChange: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => void;
};

type UnitSelectProps<Value extends string> = {
  id: string;
  label: string;
  description?: string;
  labels: Record<Value, MessageKey>;
  value: Value;
  onChange: (value: Value) => void;
};

function UnitSelect<Value extends string>({ id, label, description, labels, value, onChange }: UnitSelectProps<Value>) {
  return (
    <SettingsRow label={label} description={description} htmlFor={id}>
      <Select value={value} onValueChange={(nextValue) => onChange(nextValue as Value)}>
        <SelectTrigger id={id} className="w-full" aria-describedby={description ? `${id}-description` : undefined}>
          <SelectValue>{t(labels[value])}</SelectValue>
        </SelectTrigger>
        <SelectContent position="popper" collisionPadding={8} className="w-[var(--radix-select-trigger-width)]">
          {Object.entries<MessageKey>(labels).map(([unit, unitLabel]) => (
            <SelectItem key={unit} value={unit}>{t(unitLabel)}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </SettingsRow>
  );
}

export function UnitsSection({ settings, onSettingChange }: UnitsSectionProps) {
  return (
    <OptionsSection id="units" title={t("units")} description={t("unitsHint")}>
      <SettingsGroup>
        <UnitSelect
          id="unit-system"
          label={t("measurementSystem")}
          description={t("measurementSystemHint")}
          labels={{ auto: "auto", metric: "metric", imperial: "imperial" }}
          value={settings.unitSystem}
          onChange={(value) => onSettingChange("unitSystem", value)}
        />
        <UnitSelect
          id="length-target"
          label={t("length")}
          labels={{ auto: "auto", mm: "unitMm", cm: "unitCm", m: "unitM", km: "unitKm", in: "unitIn", ft: "unitFt", yd: "unitYd", mi: "unitMi" }}
          value={settings.targetLengthUnit}
          onChange={(value) => onSettingChange("targetLengthUnit", value)}
        />
        <UnitSelect
          id="weight-target"
          label={t("weight")}
          labels={{ auto: "auto", mg: "unitMg", g: "unitG", kg: "unitKg", oz: "unitOz", lb: "unitLb" }}
          value={settings.targetWeightUnit}
          onChange={(value) => onSettingChange("targetWeightUnit", value)}
        />
        <UnitSelect
          id="temperature-target"
          label={t("temperature")}
          labels={{ auto: "auto", c: "unitC", f: "unitF" }}
          value={settings.targetTemperatureUnit}
          onChange={(value) => onSettingChange("targetTemperatureUnit", value)}
        />
      </SettingsGroup>
    </OptionsSection>
  );
}
