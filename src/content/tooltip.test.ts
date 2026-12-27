import { Window } from "happy-dom";
import { EHINIUM_TOOLTIP_CLASS } from "./domExclusions";
import {
  hideTooltip,
  hideTooltipOfRemovedOwner,
  showTooltip,
  showTooltipNextTo,
  updateTooltipOnScroll,
} from "./tooltip";

const window = new Window();

Object.assign(globalThis, {
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
});

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (actual !== expected) {
    throw new Error(
      `${description}: expected ${String(expected)}, received ${String(actual)}`
    );
  }
}

function getTooltipCount(): number {
  return document.querySelectorAll(`[data-ehinium-tooltip="true"]`).length;
}

showTooltip(10, 20, "869,900 AMD → $2,372.30");

const tooltip = document.querySelector<HTMLElement>(
  `[data-ehinium-tooltip="true"]`
);

expectEqual(getTooltipCount(), 1, "custom tooltip count after first show");
expectEqual(
  tooltip?.classList.contains(EHINIUM_TOOLTIP_CLASS),
  true,
  "custom tooltip class"
);
expectEqual(
  tooltip?.textContent,
  "869,900 AMD → $2,372.30",
  "custom tooltip content"
);
expectEqual(tooltip?.style.visibility, "visible", "custom tooltip visible");
expectEqual(tooltip?.hasAttribute("title"), false, "custom tooltip native title");

showTooltip(30, 40, "869,900 AMD → $2,372.30");

expectEqual(getTooltipCount(), 1, "custom tooltip count after repeated show");

hideTooltip();

expectEqual(tooltip?.style.visibility, "hidden", "custom tooltip hidden");

expectEqual(tooltip?.style.direction, "ltr", "tooltip keeps its order on right-to-left pages");

// Measured size in a 1000 x 600 window: the tooltip stays inside it.
Object.defineProperties(tooltip, { offsetWidth: { value: 200 }, offsetHeight: { value: 30 } });
Object.defineProperties(window, { innerWidth: { value: 1000 }, innerHeight: { value: 600 } });
showTooltip(100, 100, "a");
expectEqual(`${tooltip?.style.left} ${tooltip?.style.top}`, "112px 112px", "below the pointer by default");
showTooltip(990, 100, "a");
expectEqual(tooltip?.style.left, "792px", "kept inside the right edge");
showTooltip(100, 590, "a");
expectEqual(tooltip?.style.top, "548px", "moved above the pointer at the bottom edge");

const owner = document.createElement("span");
document.body.append(owner);
showTooltip(10, 10, "b", owner);
hideTooltipOfRemovedOwner();
expectEqual(tooltip?.style.visibility, "visible", "tooltip stays while its price is on the page");
owner.remove();
hideTooltipOfRemovedOwner();
expectEqual(tooltip?.style.visibility, "hidden", "tooltip goes away with its price");

const focused = document.createElement("button");
document.body.append(focused);
focused.getBoundingClientRect = () => ({ left: 40, top: 570, bottom: 590 }) as DOMRect;
focused.focus();
showTooltipNextTo(focused, "c");
expectEqual(tooltip?.style.top, "528px", "flipped tooltip does not cover the focused price");
const pageScroll = { target: document } as unknown as Event;
focused.getBoundingClientRect = () => ({ left: 40, top: 700, bottom: 720 }) as DOMRect;
updateTooltipOnScroll(pageScroll);
expectEqual(tooltip?.style.visibility, "hidden", "tooltip waits while its focused price is outside the window");
focused.getBoundingClientRect = () => ({ left: 40, top: 300, bottom: 320 }) as DOMRect;
updateTooltipOnScroll(pageScroll);
expectEqual(`${tooltip?.style.visibility} ${tooltip?.style.top}`, "visible 332px", "tooltip follows the focused price");
focused.blur();
updateTooltipOnScroll({ target: document.createElement("div") } as unknown as Event);
expectEqual(tooltip?.style.visibility, "visible", "scrolling something else leaves the tooltip alone");
updateTooltipOnScroll(pageScroll);
expectEqual(tooltip?.style.visibility, "hidden", "any other tooltip goes away on scroll");

// A component inside a dialog shows the price in its shadow root.
Object.assign(globalThis, { CSSStyleSheet: class { replaceSync(): void {} } });
Object.defineProperty(document, "adoptedStyleSheets", { configurable: true, writable: true, value: [] });
let opened = 0;
Object.assign(tooltip!, { showPopover: () => { opened += 1; } });
const dialog = document.createElement("dialog");
const component = document.createElement("div");
const priceInComponent = document.createElement("span");
component.attachShadow({ mode: "open" }).append(priceInComponent);
dialog.append(component);
document.body.append(dialog);
showTooltip(10, 10, "d", priceInComponent);
expectEqual(opened, 1, "tooltip opens above the dialog around a web component");
hideTooltip();
document.adoptedStyleSheets = [];
showTooltip(10, 10, "d", priceInComponent);
expectEqual(document.adoptedStyleSheets.length, 1, "backdrop style returns after the page replaced its style sheets");
