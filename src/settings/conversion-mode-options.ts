import { t } from "../i18n";
import type { ConverterMode } from "../types/settings";

export const conversionModeOptions: ReadonlyArray<{
  value: ConverterMode;
  label: string;
}> = [
  { value: "currencies", label: t("currencies") },
  { value: "units", label: t("units") },
  { value: "everything", label: t("both") },
];
