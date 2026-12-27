import type { LucideIcon } from "lucide-react";
import { t } from "../../i18n";
import { CircleDollarSign, Globe2, Info, Palette, Ruler, SlidersHorizontal } from "lucide-react";

export type OptionsSectionId =
  | "general"
  | "currencies"
  | "units"
  | "website-rules"
  | "appearance"
  | "about";

export const navigationItems: Array<{
  id: OptionsSectionId;
  label: string;
  icon: LucideIcon;
}> = [
  { id: "general", label: t("general"), icon: SlidersHorizontal },
  { id: "currencies", label: t("currencies"), icon: CircleDollarSign },
  { id: "units", label: t("units"), icon: Ruler },
  { id: "website-rules", label: t("websiteRules"), icon: Globe2 },
  { id: "appearance", label: t("appearance"), icon: Palette },
  { id: "about", label: t("about"), icon: Info },
];
