import { Button } from "../../components/ui/button";
import { t } from "../../i18n";
import { getRateNotice, type CombinedRateStatus } from "../rateStatus";

type PopupFooterProps = {
  rateStatus: CombinedRateStatus;
  isRefreshing: boolean;
  onRefresh: () => void;
};

export function PopupFooter({ rateStatus, isRefreshing, onRefresh }: PopupFooterProps) {
  const notice = getRateNotice(rateStatus);
  if (!notice) return null;

  return (
    <footer className="flex items-center justify-between gap-3 text-xs leading-5">
      <p role="status" className={notice.failed ? "text-destructive" : "text-muted-foreground"}>{notice.text}</p>
      {notice.failed ? (
        <Button type="button" variant="outline" size="sm" aria-disabled={isRefreshing} onClick={isRefreshing ? undefined : onRefresh}>
          {t(isRefreshing ? "trying" : "tryAgain")}
        </Button>
      ) : null}
    </footer>
  );
}
