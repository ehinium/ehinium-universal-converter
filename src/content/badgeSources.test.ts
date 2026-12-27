import { Window } from "happy-dom";
import type { UserSettings } from "../types/settings";
import { defaultSettings } from "../utils/defaultSettings";

const window = new Window();

Object.assign(globalThis, {
  window,
  document: window.document,
  DOMRect: window.DOMRect,
  localStorage: window.localStorage,
  Element: window.Element,
  HTMLElement: window.HTMLElement,
  KeyboardEvent: window.KeyboardEvent,
  MutationObserver: window.MutationObserver,
  Node: window.Node,
  NodeFilter: window.NodeFilter,
  Text: window.Text,
  getComputedStyle: window.getComputedStyle.bind(window),
});
Object.defineProperty(window.HTMLElement.prototype, "getBoundingClientRect", {
  configurable: true,
  value: () => ({ x: 0, y: 0, top: 0, right: 100, bottom: 20, left: 0, width: 100, height: 20, toJSON: () => ({}) }),
});

const { getBadgeVisibleText } = await import("./badgeManager");
const { describeSource, isBadgeOutdated, recordBadgeSource } = await import("./badgeSources");
const { scanConversionRoots } = await import("./conversionScan");
const { resetRenderedConversions } = await import("./domRenderer");
const { getHoverTarget, registerHoverConversionTarget } = await import("./hoverRegistry");
const { observeDomChanges } = await import("./observer");
const { startRevealWatcher } = await import("./revealWatcher");

const settings: UserSettings = {
  ...defaultSettings, enabled: true, targetCurrency: "USD", converterMode: "everything",
  badgeVisibility: "always", unitSystem: "imperial",
};
const scan = (roots: Node[], options: Partial<UserSettings> = {}) => scanConversionRoots(
  { roots, reason: "mutation" } as Parameters<typeof scanConversionRoots>[0],
  { ...settings, ...options },
  // One euro is two dollars.
  { getExchangeRates: async (base) => ({ base, date: "2026-01-01", rates: base === "USD" ? { USD: 1, EUR: 0.5 } : { EUR: 1, USD: 2 }, provider: "fawaz" }) }
);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const firstText = (selector: string) => find(selector).firstChild as Text;

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (actual !== expected) throw new Error(`${description}: expected ${String(expected)}, received ${String(actual)}`);
}

function highlight(text: Text, start: number, end: number): void {
  const part = text.splitText(start);
  part.splitText(end - start);
  const mark = document.createElement("mark");
  part.replaceWith(mark);
  mark.append(part);
}

/** The page's text with each badge in brackets. */
function shown(): string {
  const read = (node: Node): string => {
    if (node instanceof Text) return node.data;
    if (node instanceof HTMLElement && node.dataset.ehiniumBadge) return `[${getBadgeVisibleText(node)}]`;
    return [...node.childNodes].map(read).join("");
  };
  return read(find("main"));
}

const queued: Node[] = [];
const stopObserving = observeDomChanges((roots) => queued.push(...roots));
const stopWatching = startRevealWatcher((roots) => queued.push(...roots));
async function rescan(): Promise<void> {
  await settle();
  await scan(queued.splice(0));
  await settle();
}

const splitPrice = '<span class="a-price"><span class="a-price-symbol">€</span><span class="a-price-whole">33</span><span class="a-price-fraction">50</span></span>';
const cases: Record<string, [html: string, change: () => void, after: string, keepsBadge?: boolean]> = {
  "a minus in a text of its own": ["<div><span>Fee</span><span>-€<!-- -->37.46</span></div>", () => { find("div").append(" "); }, "Fee-€37.46[-$74.92] "],
  "a price turned into words": ["<p>€21</p>", () => { firstText("p").data = "Sold out"; }, "Sold out"],
  "a new price": ["<p>€20</p>", () => { firstText("p").data = "€30"; }, "€30[$60.00]"],
  "a clock beside the price": ["<p>€22 at 10:01</p>", () => { firstText("p").data = "€22 at 10:02"; }, "€22 at 10:02[$44.00]", true],
  "a row moved to the end": ["<ul><li>€21</li><li>€22</li><li>€23</li></ul>", () => { find("ul").append(find("li")); }, "€22[$44.00]€23[$46.00]€21[$42.00]", true],
  "a row added on top": ["<ul><li>€21</li><li>€22</li></ul>", () => {
    const row = document.createElement("li");
    row.textContent = "€20";
    find("ul").prepend(row);
  }, "€20[$40.00]€21[$42.00]€22[$44.00]", true],
  "one part of a split price": [`<p>${splitPrice}</p>`, () => { firstText(".a-price-whole").data = "36"; }, "€3650[$73.00]"],
  "the visible part of a split price": [`<p>${splitPrice.replace("€", '€</span><span class="a-offscreen">€33.50')}</p>`, () => { firstText(".a-price-whole").data = "37"; }, "€€33.503750[$75.00]"],
  "a price beside a new measurement": ["<p>€26 for 26 kg</p>", () => { firstText("p").data = "€26 for 27 kg"; }, "€26 for 27 kg[$52.00][59.52 lb]", true],
  "two prices that swap places": ["<p>€5 or €6</p>", () => { firstText("p").data = "€6 or €5"; }, "€6 or €5[$12.00][$10.00]"],
  "the first of two prices stays": ["<p>€5 or €6</p>", () => { firstText("p").data = "€5 or €7"; }, "€5 or €7[$10.00][$14.00]"],
  "two measurements that swap places": ["<p>12 kg, 40 cm</p>", () => { firstText("p").data = "40 cm, 12 kg"; }, "40 cm, 12 kg[15.75 in][26.46 lb]"],
  "two lines that swap their prices": ["<p>Adult €5<br>Child €3</p>", () => {
    const [adult, child] = [...find("p").childNodes].filter((node) => node instanceof Text) as Text[];
    [adult.data, child.data] = ["Adult €3", "Child €5"];
  }, "Adult €3[$6.00]Child €5[$10.00]"],
  "a line that takes the price of the next one": ["<p>Adult €5<br>Child €3</p>", () => { firstText("p").data = "Adult €3"; }, "Adult €3Child €3[$6.00]"],
  "two lines that swap their measurements": ["<p>Net 5 kg<br>Gross 7 kg</p>", () => {
    const [net, gross] = [...find("p").childNodes].filter((node) => node instanceof Text) as Text[];
    [net.data, gross.data] = ["Net 7 kg", "Gross 5 kg"];
  }, "Net 7 kg[15.43 lb]Gross 5 kg[11.02 lb]"],
  "a clock inside a price box": ['<div class="a-price"><b>€30</b><div id="clock">10:05</div></div>', () => { firstText("#clock").data = "10:06"; }, "€30[$60.00]10:06", true],
  "a number beside its currency icon": ['<div class="price"><span id="n">1200</span><i class="currency" data-currency="EUR"></i></div>', () => { firstText("#n").data = "1300"; }, "1300[$2,600.00]"],
  "a text split between two prices": ["<p>€30 or €40</p>", () => { firstText("p").splitText(4); find("p").append(" "); }, "€30 [$60.00]or €40[$80.00] "],
  "a highlighted number of a measurement": ["<p>Net weight 5 kg</p>", () => { highlight(firstText("p"), 11, 12); }, "Net weight 5 kg[11.02 lb]", true],
  "a highlighted part of a price": ["<p>Costs €25.00 now</p>", () => { highlight(firstText("p"), 7, 9); }, "Costs €25.00 now[$50.00]", true],
  "a highlighted price": ["<p>Costs €25.00 now</p>", () => { highlight(firstText("p"), 6, 12); }, "Costs €25.00[$50.00] now"],
  "the first of two measurements stays": ["<p>12 kg, 30 cm</p>", () => { firstText("p").data = "12 kg, 40 cm"; }, "12 kg, 40 cm[26.46 lb][15.75 in]"],
};

for (const [name, [html, change, after, keepsBadge]] of Object.entries(cases)) {
  document.body.innerHTML = `<main>${html}</main>`;
  await rescan();
  const badge = document.querySelector("[data-ehinium-badge]");
  expectEqual(!!badge, true, `${name}: badge at first`);
  change();
  await rescan();
  expectEqual(shown(), after, name);
  if (keepsBadge) expectEqual(badge!.isConnected, true, `${name}: the badge stays in place`);
}

// A closed tab: its new content gets a badge when it opens, and never shows the old one.
for (const change of [() => { firstText("p").data = "€26"; }, () => { find("section").innerHTML = "<p>€26</p>"; }]) {
  document.body.innerHTML = "<main><section><p>€25</p></section></main>";
  await rescan();
  find("section").hidden = true;
  change();
  await rescan();
  expectEqual(shown().includes("$50.00"), false, "a closed tab loses the badge of its old price");
  find("section").hidden = false;
  await new Promise((resolve) => setTimeout(resolve, 200));
  await rescan();
  expectEqual(shown(), "€26[$52.00]", "the tab opens with a badge for its new price");
}

// A component taken off the page while the settings change comes back with badges for the old ones.
{
  document.body.innerHTML = "<main><section><p>€25</p></section></main>";
  await rescan();
  const section = find("section");
  section.remove();
  resetRenderedConversions(document);
  find("main").append(section);
  await rescan();
  expectEqual(shown(), "€25[$50.00]", "a returning component has one badge");
}

// A badge beside its price that ends up elsewhere, and one that never sat beside it (after a currency icon).
{
  document.body.innerHTML = "<main><p>€25</p><div></div></main>";
  const badge = document.createElement("span");
  const record = () => recordBadgeSource(badge, describeSource(find("p"), { currency: "EUR", amount: 25 }, [firstText("p")]));
  find("p").append(badge);
  record();
  expectEqual(isBadgeOutdated(badge), false, "a badge in its price's element");
  find("div").append(badge);
  expectEqual(isBadgeOutdated(badge), true, "a badge moved away from its price");
  record();
  expectEqual(isBadgeOutdated(badge), false, "a badge placed in a box of its own");
}

// Conversions on hover: the price goes to another value and back, then away.
{
  document.body.innerHTML = "<main><p>€25</p></main>";
  const tooltip = () => getHoverTarget(find("p"))?.content ?? "none";
  for (const [text, content] of [["€25", "$50.00"], ["€26", "$52.00"], ["€25", "$50.00"], ["Sold out", "none"]]) {
    firstText("p").data = text;
    await scan([document.body], { badgeVisibility: "hover" });
    expectEqual(tooltip().endsWith(content), true, `hover on ${text}: ${tooltip()}`);
  }
}

// On hover too, a number whose currency is an icon beside it converts again.
{
  document.body.innerHTML = '<main><div class="price"><span id="n">1200</span><i class="currency" data-currency="EUR"></i></div></main>';
  resetRenderedConversions(document);
  await scan([document.body], { badgeVisibility: "hover" });
  queued.length = 0;
  for (const [text, content] of [["1300", "$2,600.00"], ["1200", "$2,400.00"]]) {
    firstText("#n").data = text;
    await settle();
    await scan(queued.splice(0), { badgeVisibility: "hover" });
    const target = getHoverTarget(find("#n")) ?? getHoverTarget(find(".price"));
    expectEqual(target?.content.endsWith(content), true, `hover on ${text} with an icon: ${target?.content}`);
  }
}

// Two equal prices of a tile share a conversion: it stays while one of them does.
{
  document.body.innerHTML = "<main><p>€25</p><s>€25</s></main>";
  const source = (selector: string) => ({ node: firstText(selector), isCurrent: () => !!document.querySelector(selector) });
  registerHoverConversionTarget(find("main"), "$50.00", "25", true, source("p"));
  registerHoverConversionTarget(find("main"), "$50.00", "25", true, source("s"));
  find("s").remove();
  expectEqual(getHoverTarget(find("main"))?.content, "$50.00", "the other equal price keeps the tooltip");
  find("p").remove();
  expectEqual(getHoverTarget(find("main")), null, "no tooltip without a price");
  // A measurement registered again while the price waits for its rate does not take its place.
  registerHoverConversionTarget(find("main"), "11.02 lb", "5 kg");
  registerHoverConversionTarget(find("main"), "$52.00", "26");
  registerHoverConversionTarget(find("main"), "11.02 lb", "5 kg");
  expectEqual(getHoverTarget(find("main"))?.content, "$52.00", "the tooltip keeps the latest new conversion");
}

stopObserving();
stopWatching();
await window.happyDOM.close();
