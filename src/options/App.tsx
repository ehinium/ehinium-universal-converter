import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { AppearanceSection } from "./components/AppearanceSection";
import { AboutSection } from "./components/AboutSection";
import { CurrenciesSection } from "./components/CurrenciesSection";
import { FirstRunSetup } from "./components/FirstRunSetup";
import { GeneralSection } from "./components/GeneralSection";
import { OptionsHeader } from "./components/OptionsHeader";
import { OptionsNavigation } from "./components/OptionsNavigation";
import { navigationItems, type OptionsSectionId } from "./components/options-navigation";
import { UnitsSection } from "./components/UnitsSection";
import { WebsiteRulesSection } from "./components/WebsiteRulesSection";
import { t } from "../i18n";
import { parseDomainList } from "../services/domainList";
import { cn } from "../lib/utils";
import { useSettingsController } from "../settings/useSettingsController";

/** The section holding focus while it is on screen, otherwise the last one that passed the top third. */
function findCurrentSection(): OptionsSectionId {
  const sections = navigationItems.map(({ id }) => ({ id, element: document.getElementById(id) }));
  const topOf = (element: HTMLElement | null) => element?.getBoundingClientRect().top ?? Infinity;
  const focused = sections.find(({ element }) => element?.contains(document.activeElement));

  if (focused?.element) {
    const { top, bottom } = focused.element.getBoundingClientRect();
    // 120 px: the part behind the sticky header and section menu is not on screen.
    if (top < window.innerHeight && bottom > 120) return focused.id;
  }

  // A tall window shows several sections at the top and at the end of the page.
  const { scrollHeight } = document.documentElement;
  if (window.scrollY <= 0) return navigationItems[0].id;
  if (window.scrollY + window.innerHeight >= scrollHeight - 2) {
    return navigationItems[navigationItems.length - 1].id;
  }

  return (
    sections.findLast(({ element }) => topOf(element) <= window.innerHeight / 3)?.id ??
    navigationItems[0].id
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState<OptionsSectionId>("general");
  // The background page opens this address once, after installing.
  const [isFirstRun, setIsFirstRun] = useState(() => new URLSearchParams(window.location.search).has("setup"));
  const controller = useSettingsController("options");
  const { settings, whitelistDraft, blacklistDraft, isLoading, isSaving } = controller;
  const settingsReady = !isLoading && settings !== null;
  const sectionsAreShown = settingsReady && !isFirstRun;

  useEffect(() => {
    if (!sectionsAreShown) return;

    const update = () => setActiveSection(findCurrentSection());
    window.addEventListener("scroll", update, { passive: true });
    document.addEventListener("focusin", update);
    return () => {
      window.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
    };
  }, [sectionsAreShown]);

  function closeSetup(): void {
    // The plain address, so that "Settings" in the popup finds this tab again.
    window.history.replaceState(null, "", window.location.pathname);
    flushSync(() => setIsFirstRun(false));
    // The button that was pressed is gone.
    document.getElementById("general")?.focus({ preventScroll: true });
  }

  function selectSection(section: OptionsSectionId): void {
    const target = document.getElementById(section);
    if (!target) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    target.focus({ preventScroll: true });
    setActiveSection(section);
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }

  const isSavedList = (draft: string, stored: readonly string[]): boolean => {
    // Lists from earlier versions can hold several sites in one line.
    if (draft === stored.join("\n")) return true;
    const { domains, invalid } = parseDomainList(draft, stored);
    return invalid.length === 0 && domains.join() === stored.join();
  };
  const rulesAreSaved =
    settings !== null &&
    isSavedList(whitelistDraft, settings.whitelist) &&
    isSavedList(blacklistDraft, settings.blacklist);

  return (
    <div className="options-page min-h-screen bg-background text-foreground">
      <OptionsHeader
        status={
          !settingsReady ? "" : t(isSaving ? "saving" : rulesAreSaved ? "allChangesSaved" : "rulesNotSaved")
        }
        error={settingsReady ? controller.error : null}
      />
      <main className="mx-auto grid w-full max-w-[1120px] gap-6 px-6 pb-24 sm:px-8 lg:grid-cols-[192px_minmax(0,1fr)] lg:gap-10 lg:pt-8 lg:pb-16">
        {isFirstRun ? null : <OptionsNavigation activeSection={activeSection} onSectionSelect={selectSection} />}
        <div className={cn("w-full max-w-[780px] min-w-0", isFirstRun && "max-lg:pt-6 lg:col-start-2")}>
          {isLoading ? (
            <p className="text-sm text-muted-foreground" role="status">{t("loadingSettings")}</p>
          ) : settings && isFirstRun ? (
            <FirstRunSetup
              settings={settings}
              currencies={controller.currencies}
              onTargetCurrencyChange={controller.updateTargetCurrency}
              onToggleFavorite={controller.toggleFavorite}
              onUnitSystemChange={(unitSystem) => controller.updateSetting("unitSystem", unitSystem)}
              onClose={closeSetup}
            />
          ) : settings ? (
            <div className="grid gap-10">
              <GeneralSection
                settings={settings}
                onEnabledChange={(enabled) => controller.updateSetting("enabled", enabled)}
                onModeChange={(mode) => controller.updateSetting("converterMode", mode)}
              />
              <CurrenciesSection
                settings={settings}
                currencies={controller.currencies}
                rateStatus={controller.rateStatus}
                isRefreshingRates={controller.isRefreshingRates}
                onSettingChange={controller.updateSetting}
                onTargetCurrencyChange={controller.updateTargetCurrency}
                onToggleFavorite={controller.toggleFavorite}
                onRefreshRates={controller.refreshRates}
              />
              <UnitsSection settings={settings} onSettingChange={controller.updateSetting} />
              <WebsiteRulesSection
                settings={settings}
                whitelistDraft={whitelistDraft}
                blacklistDraft={blacklistDraft}
                onDraftChange={controller.updateDomainDraft}
                onSave={controller.saveDomains}
              />
              <AppearanceSection settings={settings} onSettingChange={controller.updateSetting} />
              <AboutSection />
            </div>
          ) : (
            <Alert variant="destructive">
              <AlertTitle>{t("settingsNotLoaded")}</AlertTitle>
              <AlertDescription>{t("reloadSettingsPage")}</AlertDescription>
            </Alert>
          )}
        </div>
      </main>
    </div>
  );
}
