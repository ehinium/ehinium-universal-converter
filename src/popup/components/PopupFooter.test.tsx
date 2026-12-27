import { createElement, expect, expectEqual, mount } from "../../components/ui/test-harness";
import type { CombinedRateStatus } from "../rateStatus";

Object.defineProperty(globalThis, "React", {
  configurable: true,
  value: await import("react"),
});
const { PopupFooter } = await import("./PopupFooter");

const fresh: CombinedRateStatus = {
  response: { base: "USD", date: "2026-07-20", rates: { USD: 1 }, provider: "frankfurter+fawaz" },
  fetchedAt: Date.now() - 26 * 60 * 1000,
  lastErrorAt: null,
};
let refreshes = 0;
const footer = (rateStatus: CombinedRateStatus, isRefreshing = false) =>
  createElement(PopupFooter, { rateStatus, isRefreshing, onRefresh: () => { refreshes += 1; } });
const text = () => document.querySelector("footer p")?.textContent;

const view = await mount(footer(fresh));
expectEqual(text(), "Rates updated 26 minutes ago", "age of the rates");
expectEqual(document.querySelector("footer button"), null, "nothing to do while rates work");

const updatedAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
await view.rerender(footer({ ...fresh, iranianBridgeStatus: { state: "fresh", updatedAt } }));
expectEqual(text(), "Toman rate updated 1 hour ago", "Toman rate is the one that matters for IRT");

await view.rerender(footer({ response: null, fetchedAt: null, lastErrorAt: null }));
expectEqual(document.querySelector("footer"), null, "no rates needed yet: nothing to report");

await view.rerender(footer({ response: null, fetchedAt: null, lastErrorAt: 1 }));
expectEqual(text(), "Couldn't load exchange rates.", "failure");
document.querySelector<HTMLButtonElement>("footer button")?.click();
expectEqual(refreshes, 1, "a failure can be retried from the popup");

await view.rerender(footer({ ...fresh, lastErrorAt: 1 }, true));
expectEqual(text(), "Couldn't refresh exchange rates. Using saved rates.", "failure with saved rates");
const button = document.querySelector<HTMLButtonElement>("footer button");
button?.click();
expectEqual(refreshes, 1, "a running retry is not started twice");
expect(button && !button.disabled, "the button keeps focus while it retries");

await view.rerender(footer({ ...fresh, iranianBridgeStatus: { state: "misconfigured" } }));
expectEqual(text(), "Toman rate isn't available right now.", "missing Toman rate");
await view.unmount();
