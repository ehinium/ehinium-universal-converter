import { Button } from "../../components/ui/button";
import { t } from "../../i18n";
import { cn } from "../../lib/utils";
import { navigationItems, type OptionsSectionId } from "./options-navigation";

type OptionsNavigationProps = {
  activeSection: OptionsSectionId;
  onSectionSelect: (section: OptionsSectionId) => void;
};

export function OptionsNavigation({
  activeSection,
  onSectionSelect,
}: OptionsNavigationProps) {
  return (
    <nav
      aria-label={t("settingsSections")}
      className="sticky top-15 z-10 -mx-6 overflow-x-auto border-b bg-background px-6 py-2 sm:-mx-8 sm:px-8 lg:top-23 lg:mx-0 lg:self-start lg:overflow-visible lg:border-0 lg:p-0"
    >
      <div className="flex gap-1 lg:grid">
        {navigationItems.map(({ id, label, icon: Icon }) => {
          const selected = activeSection === id;
          return (
            <Button
              key={id}
              type="button"
              variant="ghost"
              size="sm"
              aria-current={selected ? "location" : undefined}
              className={cn(
                "h-9 justify-start px-2.5 text-sm text-muted-foreground",
                selected && "bg-secondary text-secondary-foreground hover:bg-secondary"
              )}
              onClick={() => onSectionSelect(id)}
            >
              <Icon aria-hidden="true" />
              {label}
            </Button>
          );
        })}
      </div>
    </nav>
  );
}
