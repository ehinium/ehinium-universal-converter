import { useState } from "react";
import { SegmentedControl } from "../../components/SegmentedControl";
import { useTheme } from "../../components/theme-context";
import { t } from "../../i18n";
import type { ThemePreference } from "../../types/theme";

const preferences: Array<{ value: ThemePreference; label: string }> = [
  { value: "system", label: t("themeSystem") },
  { value: "light", label: t("themeLight") },
  { value: "dark", label: t("themeDark") },
];

export function ThemePreferenceControl() {
  const { preference, setThemePreference } = useTheme();
  const [error, setError] = useState<string | null>(null);

  async function selectPreference(nextPreference: ThemePreference): Promise<void> {
    setError(null);
    const saved = await setThemePreference(nextPreference);
    if (!saved) setError(t("themeNotSaved"));
  }

  return (
    <div className="grid gap-1.5">
      <SegmentedControl
        items={preferences}
        value={preference}
        ariaLabel={t("theme")}
        onValueChange={(nextPreference) => void selectPreference(nextPreference)}
      />
      {error ? <p className="text-xs text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}
