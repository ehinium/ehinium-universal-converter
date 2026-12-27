import { DomainListField } from "../../settings/components/DomainListField";
import type { UserSettings } from "../../types/settings";
import { t } from "../../i18n";
import { OptionsSection } from "./OptionsSection";
import { SettingsGroup } from "./SettingsGroup";

type WebsiteRulesSectionProps = {
  settings: UserSettings;
  whitelistDraft: string;
  blacklistDraft: string;
  onDraftChange: (key: "whitelist" | "blacklist", value: string) => void;
  onSave: (key: "whitelist" | "blacklist") => void;
};

export function WebsiteRulesSection({
  settings,
  whitelistDraft,
  blacklistDraft,
  onDraftChange,
  onSave,
}: WebsiteRulesSectionProps) {
  return (
    <OptionsSection
      id="website-rules"
      title={t("websiteRules")}
      description={t("websiteRulesHint")}
    >
      <SettingsGroup>
        <DomainListField
          id="blacklist-domains"
          label={t("neverConvertOn")}
          stored={settings.blacklist}
          value={blacklistDraft}
          placeholder="example.com"
          description={
            t(settings.whitelist.length > 0 ? "blockedStayOff" : "popupSitesAppear")
          }
          onChange={(value) => onDraftChange("blacklist", value)}
          onSave={() => onSave("blacklist")}
        />
        <DomainListField
          id="whitelist-domains"
          label={t("onlyConvertOn")}
          stored={settings.whitelist}
          value={whitelistDraft}
          placeholder={"amazon.com\nebay.co.uk"}
          description={
            t(settings.whitelist.length > 0 ? "otherSitesOff" : "leaveEmpty")
          }
          onChange={(value) => onDraftChange("whitelist", value)}
          onSave={() => onSave("whitelist")}
        />
      </SettingsGroup>
    </OptionsSection>
  );
}
