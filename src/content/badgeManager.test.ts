import { Window } from "happy-dom";
import {
  createBadge,
  getBadgeVisibleText,
  getBadgeColorContext,
  insertBadgeAfter,
  insertBadgeAfterTextNode,
  refreshBadgeColorContext,
  removeBadges,
  serializeBadgeKey,
} from "./badgeManager";
import { getHoverTarget, registerHoverConversionTarget, registerHoverTarget } from "./hoverRegistry";

const window = new Window();

Object.assign(globalThis, {
  window,
  document: window.document,
  Element: window.Element,
  HTMLElement: window.HTMLElement,
  getComputedStyle: window.getComputedStyle.bind(window),
});

Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: window.navigator,
});

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (actual !== expected) {
    throw new Error(
      `${description}: expected ${String(expected)}, received ${String(actual)}`
    );
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

const TINT = "color-mix(in srgb, currentColor 7%, transparent)";

function createStyledContainer(
  color: string,
  backgroundColor: string
): { container: HTMLElement; source: HTMLElement } {
  const container = document.createElement("div");
  const source = document.createElement("span");

  container.style.backgroundColor = backgroundColor;
  container.style.color = color;
  source.style.color = color;
  source.textContent = "100 AED";
  container.append(source);
  document.body.append(container);

  return { container, source };
}

expectEqual(
  serializeBadgeKey({
    amount: 10000000,
    sourceCurrency: "IRR",
    targetCurrency: "USD",
  }),
  "10000000|IRR|USD",
  "large amount badge identity"
);

{
  let copiedText: string | null = null;
  let parentClicks = 0;
  const parent = document.createElement("button");
  const badge = createBadge("$4.70", "AED 16.99 → $4.70");

  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText(value: string): Promise<void> {
        copiedText = value;
        return Promise.resolve();
      },
    },
  });

  parent.addEventListener("click", () => {
    parentClicks++;
  });
  parent.append(badge);
  document.body.append(parent);

  badge.click();
  await new Promise((resolve) => setTimeout(resolve, 0));

  expectEqual(copiedText, "$4.70", "copied badge value");
  expectEqual(getBadgeVisibleText(badge), "Copied", "temporary copied feedback");
  expectEqual(badge.hasAttribute("title"), false, "badge native title tooltip");
  expectEqual(badge.getAttribute("role"), "button", "badge role button");
  expectEqual(badge.getAttribute("tabindex"), "0", "badge tabindex");
  expectEqual(
    badge.getAttribute("aria-label"),
    "Copied. $4.70",
    "copied badge aria label"
  );
  expectEqual(
    getHoverTarget(badge)?.content,
    "AED 16.99 → $4.70",
    "registered hover tooltip"
  );
  expectEqual(parentClicks, 0, "parent click count");
  expectEqual(badge.style.cursor, "pointer", "clickable cursor");
  expectEqual(badge.style.zIndex, "auto", "badge remains in local stacking context");

  await wait(950);

  expectEqual(getBadgeVisibleText(badge), "$4.70", "restored badge value");
  expectEqual(
    badge.getAttribute("aria-label"),
    "AED 16.99 is $4.70. Click to copy.",
    "restored badge aria label"
  );
}

{
  let copiedText: string | null = null;
  const badge = createBadge("$4.63", "AED 16.99 → $4.63");

  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText(value: string): Promise<void> {
        copiedText = value;
        return Promise.resolve();
      },
    },
  });

  document.body.append(badge);
  badge.dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    }) as unknown as Event
  );
  await Promise.resolve();

  expectEqual(copiedText, "$4.63", "enter key copied value");
}

{
  let copiedText: string | null = null;
  const badge = createBadge("$4.63", "AED 16.99 → $4.63");
  const event = new window.KeyboardEvent("keydown", {
    key: " ",
    bubbles: true,
    cancelable: true,
  });

  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText(value: string): Promise<void> {
        copiedText = value;
        return Promise.resolve();
      },
    },
  });

  document.body.append(badge);
  badge.dispatchEvent(event as unknown as Event);
  await Promise.resolve();

  expectEqual(copiedText, "$4.63", "space key copied value");
  expectEqual(event.defaultPrevented, true, "space key prevents scrolling");
}

{
  const badge = createBadge("$4.63", "AED 16.99 → $4.63");

  document.body.append(badge);
  badge.dispatchEvent(new window.FocusEvent("focus") as unknown as Event);

  const tooltip = document.querySelector<HTMLElement>(
    '[data-ehinium-tooltip="true"]'
  );

  expectEqual(tooltip?.textContent, "AED 16.99 → $4.63\nPress Enter to copy", "focus tooltip content");
  expectEqual(tooltip?.style.visibility, "visible", "focus tooltip visible");

  badge.dispatchEvent(new window.FocusEvent("blur") as unknown as Event);

  expectEqual(tooltip?.style.visibility, "hidden", "blur tooltip hidden");
}

{
  const badge = createBadge("22 lb", "22 lb");

  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText(): Promise<void> {
        return Promise.reject(new Error("Clipboard unavailable"));
      },
    },
  });

  document.body.append(badge);
  badge.click();
  await new Promise((resolve) => setTimeout(resolve, 0));

  expectEqual(getBadgeVisibleText(badge), "Copy failed", "failed copy says so");
}

{
  const legacyBadge = document.createElement("span");
  legacyBadge.setAttribute("data-ehinium-badge", "true");
  legacyBadge.setAttribute("title", "AED 16.99 → $4.70");

  registerHoverTarget(legacyBadge, "AED 16.99 → $4.70");

  expectEqual(
    legacyBadge.hasAttribute("title"),
    false,
    "legacy extension-owned hover title removed"
  );
  expectEqual(
    getHoverTarget(legacyBadge)?.content,
    "AED 16.99 → $4.70",
    "legacy extension-owned hover content"
  );
}

{
  const websiteElement = document.createElement("span");
  websiteElement.setAttribute("title", "Website title");

  registerHoverTarget(websiteElement, "Conversion tooltip");

  expectEqual(
    websiteElement.getAttribute("title"),
    "Website title",
    "website title preserved during hover registration"
  );
}

{
  const root = document.createElement("div");
  const legacyConverted = document.createElement("span");

  legacyConverted.setAttribute("data-ehinium-converted", "true");
  legacyConverted.setAttribute("title", "Old conversion tooltip");
  root.append(legacyConverted);
  document.body.append(root);

  removeBadges(root);

  expectEqual(
    legacyConverted.hasAttribute("title"),
    false,
    "legacy extension-owned cleanup title removed"
  );
}

{
  const { source } = createStyledContainer("rgb(20, 20, 20)", "rgb(255, 255, 255)");
  const badge = createBadge("$27.23", "100 AED → $27.23");

  insertBadgeAfter(source, badge);

  expectEqual(
    badge.style.getPropertyValue("--euc-badge-color"),
    "currentColor",
    "light container badge text color"
  );
  expectEqual(
    badge.style.getPropertyValue("--euc-badge-background"),
    TINT,
    "light container badge background color"
  );
}

{
  const { source } = createStyledContainer("rgb(255, 255, 255)", "rgb(20, 20, 20)");
  const badge = createBadge("$27.23", "100 AED → $27.23");

  insertBadgeAfter(source, badge);

  expectEqual(
    badge.style.getPropertyValue("--euc-badge-color"),
    "currentColor",
    "dark container badge text color"
  );
  expectEqual(
    badge.style.getPropertyValue("--euc-badge-background"),
    TINT,
    "dark container badge background color"
  );
}

{
  const outer = document.createElement("div");
  const sourcePrice = document.createElement("span");
  const source = document.createElement("span");
  const badge = createBadge("$27.23", "100 AED → $27.23");

  outer.style.backgroundColor = "rgb(255, 255, 255)";
  sourcePrice.className = "a-price";
  sourcePrice.style.backgroundColor = "rgb(20, 20, 20)";
  source.style.color = "rgb(255, 255, 255)";
  source.textContent = "100 AED";
  sourcePrice.append(source);
  outer.append(sourcePrice);
  document.body.append(outer);

  insertBadgeAfter(source, badge);

  expectEqual(
    badge.style.getPropertyValue("--euc-badge-color"),
    "rgb(17, 24, 39)",
    "different background fallback badge text color"
  );
  expectEqual(
    badge.style.getPropertyValue("--euc-badge-background"),
    "rgb(237, 238, 240)",
    "different background fallback badge background"
  );
}

{
  const container = document.createElement("div");
  const wrapper = document.createElement("span");
  const source = document.createTextNode("100 AED");
  const badge = createBadge("$27.23", "100 AED → $27.23", "compact");

  container.style.backgroundColor = "rgb(255, 255, 255)";
  wrapper.style.color = "rgb(20, 20, 20)";
  wrapper.append(source);
  container.append(wrapper);
  document.body.append(container);

  insertBadgeAfterTextNode(source, badge);

  expectEqual(
    badge.style.getPropertyValue("--euc-badge-color"),
    "currentColor",
    "transparent nested compact badge text color"
  );
  expectEqual(
    badge.style.getPropertyValue("--euc-badge-background"),
    TINT,
    "transparent nested compact badge background"
  );
}

{
  const { source, container } = createStyledContainer(
    "rgb(20, 20, 20)",
    "rgb(255, 255, 255)"
  );
  const context = getBadgeColorContext(source, container);

  expectEqual(
    context?.isSharedBackground,
    true,
    "shared background color context"
  );
  expectEqual(context?.isParentColorReadable, true, "inside the source its own colour fits");
}

{
  const { source } = createStyledContainer(
    "rgba(255, 255, 255, 0.6)",
    "rgb(20, 20, 20)"
  );
  const badge = createBadge("$27.23", "100 AED → $27.23");

  insertBadgeAfter(source, badge);

  expectEqual(
    badge.style.getPropertyValue("--euc-badge-color"),
    "currentColor",
    "semi-transparent badge text color"
  );
  expectEqual(
    badge.style.getPropertyValue("--euc-badge-background"),
    TINT,
    "semi-transparent badge background"
  );
}

{
  const { source } = createStyledContainer(
    "rgba(20, 20, 20, 0.5)",
    "rgb(255, 255, 255)"
  );
  const badge = createBadge("$27.23", "100 AED → $27.23", "minimal");

  insertBadgeAfter(source, badge);

  expectEqual(
    badge.style.getPropertyValue("--euc-badge-color"),
    "currentColor",
    "minimal badge derived translucent text color"
  );
}

// Gradient text is transparent: the minimal badge inside it shows the gradient too, a pill would hide it.
for (const [badgeStyle, color] of [["minimal", "currentColor"], ["default", "rgb(17, 24, 39)"]] as const) {
  const { container, source } = createStyledContainer("rgba(0, 0, 0, 0)", "rgb(255, 255, 255)");
  const badge = createBadge("$27.23", "100 AED → $27.23", badgeStyle);
  insertBadgeAfterTextNode(source.firstChild as Text, badge);
  expectEqual(badge.style.getPropertyValue("--euc-badge-color"), color, `${badgeStyle} badge in gradient text`);
  container.remove();
}

// Amazon UK swatches: a badge moved out of the tile's inner box lands on the
// tile's rim, blue once the swatch is selected (the inner box only looks white).
// It takes an opaque light pill; light text on a dark page keeps its colours.
{
  const tile = document.createElement("span");
  const inner = document.createElement("span");
  const price = document.createElement("span");
  const moved = createBadge("$29.41", "21.99 GBP → $29.41");

  tile.style.backgroundColor = "rgb(33, 98, 161)";
  price.style.color = "rgb(86, 89, 89)";
  price.textContent = "from £21.99";
  inner.append(price);
  tile.append(inner, moved);
  document.body.append(tile);
  refreshBadgeColorContext(moved, price);
  expectEqual(moved.style.getPropertyValue("--euc-badge-color"), "rgb(17, 24, 39)", "moved badge text");
  expectEqual(moved.style.getPropertyValue("--euc-badge-background"), "rgb(237, 238, 240)", "moved badge takes an opaque pill");
  tile.remove();

  const darkPage = document.createElement("div");
  const title = document.createElement("span");
  const badge = createBadge("81.28 cm", "32 in → 81.28 cm");
  darkPage.style.backgroundColor = "rgb(20, 20, 20)";
  darkPage.style.color = "rgb(240, 240, 240)";
  title.textContent = "32 Inches";
  darkPage.append(title, badge);
  document.body.append(darkPage);
  refreshBadgeColorContext(badge, title);
  expectEqual(badge.style.getPropertyValue("--euc-badge-color"), "currentColor", "light text on a dark page keeps its colour");
  darkPage.remove();
}

// White text whose own background no computed colour tells (a gradient): the
// badge after it lies on the white page and may not take the white.
// The page behind a translucent card counts, not the card.
for (const badgeStyle of ["default", "minimal"] as const) for (const card of ["rgb(250, 250, 250)", "rgba(0, 0, 0, 0.05)"]) {
  const { container, source } = createStyledContainer("rgb(255, 255, 255)", card);
  document.body.style.backgroundColor = "rgb(255, 255, 255)";
  const after = createBadge("$27.23", "100 AED → $27.23", badgeStyle);
  insertBadgeAfter(source, after);
  expectEqual(after.style.getPropertyValue("--euc-badge-color"), "rgb(17, 24, 39)", `${badgeStyle} badge after white text on ${card}`);
  expectEqual(
    badgeStyle === "minimal" ? after.style.backgroundColor : after.style.getPropertyValue("--euc-badge-background"),
    "rgb(237, 238, 240)",
    `${badgeStyle} badge brings its own background`
  );
  document.body.style.backgroundColor = "";

  const inside = createBadge("$27.23", "100 AED → $27.23", badgeStyle);
  insertBadgeAfterTextNode(source.firstChild as Text, inside);
  expectEqual(inside.style.getPropertyValue("--euc-badge-color"), "currentColor", `${badgeStyle} badge inside it shares its background`);
  container.remove();
}

// Beside a price with colours of its own, the badge takes the colour of the text around
// both. Where that is hard to read (or worse than a pale price), it brings its own background.
for (const [around, page, price, tag, defaultColor, minimalColor] of [
  ["rgb(96, 100, 108)", "rgb(255, 255, 255)", "rgb(200, 0, 0)", "", "currentColor", "currentColor"],
  ["rgb(150, 150, 150)", "rgb(255, 255, 255)", "rgb(180, 180, 180)", "", "currentColor", "currentColor"],
  // Amazon: a black price in a blue link.
  ["rgb(33, 98, 161)", "rgb(255, 255, 255)", "rgb(15, 17, 17)", "", "rgb(17, 24, 39)", "currentColor"],
  ["rgb(160, 200, 255)", "rgb(20, 20, 20)", "rgb(255, 255, 255)", "", "currentColor", "currentColor"],
  ["rgb(150, 150, 150)", "rgb(255, 255, 255)", "rgb(200, 0, 0)", "", "rgb(17, 24, 39)", "rgb(17, 24, 39)"],
  ["rgb(0, 0, 0)", "rgb(20, 20, 20)", "rgb(255, 255, 255)", "", "rgb(17, 24, 39)", "rgb(17, 24, 39)"],
  ["rgba(0, 0, 0, 0.3)", "rgb(255, 255, 255)", "rgb(0, 0, 0)", "", "rgb(17, 24, 39)", "rgb(17, 24, 39)"],
  // An orange price that is weak on white: it may lie on a dark photo, where nobody sees the dark text colour.
  ["rgb(34, 34, 34)", "rgb(255, 255, 255)", "rgb(255, 153, 0)", "", "rgb(17, 24, 39)", "rgb(17, 24, 39)"],
  // Gradient text.
  ["rgb(20, 20, 20)", "rgb(255, 255, 255)", "rgba(0, 0, 0, 0)", "", "rgb(17, 24, 39)", "currentColor"],
  // A tag: only the minimal badge, which has no tint, trusts the page beside it.
  ["rgb(20, 20, 20)", "rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(200, 0, 0)", "rgb(17, 24, 39)", "currentColor"],
  ["rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(255, 255, 255)", "rgb(200, 0, 0)", "rgb(17, 24, 39)", "rgb(17, 24, 39)"],
] as const) for (const [badgeStyle, color] of [["default", defaultColor], ["minimal", minimalColor]] as const) {
  const { container, source } = createStyledContainer(price, page);
  container.style.color = around;
  source.style.backgroundColor = tag;
  const badge = createBadge("$27.23", "100 AED → $27.23", badgeStyle);
  insertBadgeAfter(source, badge);
  const label = `${badgeStyle} badge beside ${price}, in ${around} text on ${page}`;
  expectEqual(badge.style.getPropertyValue("--euc-badge-color"), color, label);
  const background = badgeStyle === "minimal" ? badge.style.backgroundColor : badge.style.getPropertyValue("--euc-badge-background");
  expectEqual(background, color !== "currentColor" ? "rgb(237, 238, 240)" : badgeStyle === "minimal" ? "" : TINT, `background: ${label}`);
  container.remove();
}

// The page switches its theme: an inherited colour follows, and no copy of the old one is left.
{
  const { container, source } = createStyledContainer("rgb(20, 20, 20)", "rgb(255, 255, 255)");
  const badge = createBadge("$27.23", "100 AED → $27.23", "minimal");
  container.style.color = "rgb(255, 255, 255)";
  insertBadgeAfter(source, badge);
  expectEqual(badge.style.backgroundColor, "rgb(237, 238, 240)", "a box while the text around is unreadable");
  container.style.color = "rgb(20, 20, 20)";
  refreshBadgeColorContext(badge, source);
  expectEqual(badge.style.backgroundColor, "", "no box left once it is readable");
  expectEqual(badge.style.getPropertyValue("color"), "inherit", "the colour is inherited");
  expectEqual(badge.style.getPropertyPriority("color"), "important", "a page rule for every span does not win");
  expectEqual(/rgb\(/u.test(badge.style.cssText), false, "no fixed colour on the badge");
  container.remove();
}

// No background anywhere (a dark colour scheme, or a white page with pale text): a pill is
// readable on both, and the minimal badge takes the colour of the text it lies in.
for (const [badgeStyle, color] of [["default", "rgb(17, 24, 39)"], ["minimal", "currentColor"]] as const) {
  const source = document.createElement("p");
  source.style.color = "rgb(240, 240, 240)";
  source.textContent = "100 AED";
  document.body.append(source);
  const badge = createBadge("$27.23", "100 AED → $27.23", badgeStyle);
  insertBadgeAfterTextNode(source.firstChild as Text, badge);
  expectEqual(badge.style.getPropertyValue("--euc-badge-color"), color, `${badgeStyle} badge on a page without a background`);
  source.remove();
}

// Chrome computes oklch(), lab() and color-mix() to themselves, not to rgb().
// A canvas pixel converts them, once per colour. Alpha is kept.
{
  const pixels: Record<string, number[]> = {
    "oklch(0.968 0.007 247.896)": [241, 245, 249, 255],
    "oklab(0.968 -0.003 -0.006 / 0.6)": [241, 245, 249, 153],
    "oklch(0.208 0.042 265.755)": [15, 23, 42, 255],
  };
  let reads = 0;
  class FakeCanvas {
    getContext() {
      let fill = "transparent";
      return {
        clearRect: () => {},
        fillRect: () => {},
        get fillStyle() { return fill; },
        // As a real canvas: an unreadable value is ignored.
        set fillStyle(value: string) { if (value === "transparent" || value in pixels) fill = value; },
        getImageData: () => { reads += 1; return { data: pixels[fill] ?? [0, 0, 0, 0] }; },
      };
    }
  }
  Object.assign(globalThis, { OffscreenCanvas: FakeCanvas });
  const realStyle = globalThis.getComputedStyle;
  const colors = new Map<Element, { color: string; backgroundColor: string }>();
  globalThis.getComputedStyle = ((element: Element) => new Proxy(realStyle(element), {
    get: (style, name) => colors.get(element)?.[name as "color"] ?? Reflect.get(style, name),
  })) as typeof getComputedStyle;

  const contextOf = (color: string, backgroundColor: string) => {
    const { container, source } = createStyledContainer("", "");
    colors.set(source, { color, backgroundColor: "rgba(0, 0, 0, 0)" });
    colors.set(container, { color, backgroundColor });
    const context = getBadgeColorContext(source, container);
    container.remove();
    return context;
  };

  const context = contextOf("oklch(0.968 0.007 247.896)", "oklch(0.208 0.042 265.755)");
  expectEqual(context?.isSharedBackground, true, "oklch page background");
  expectEqual(context?.isParentColorReadable, true, "light oklch text on a dark oklch page");
  const firstReads = reads;
  contextOf("oklch(0.968 0.007 247.896)", "oklch(0.208 0.042 265.755)");
  expectEqual(reads, firstReads, "a known colour is not converted again");
  expectEqual(contextOf("oklch(0.208 0.042 265.755)", "oklch(0.208 0.042 265.755)")?.isSharedBackground, false, "dark oklch text on a dark oklch page");
  expectEqual(contextOf("oklab(0.968 -0.003 -0.006 / 0.6)", "oklch(0.208 0.042 265.755)")?.isSharedBackground, true, "translucent oklab text");
  expectEqual(contextOf("not-a-color(1)", "rgb(255, 255, 255)")?.isSharedBackground, false, "unreadable colour");

  globalThis.getComputedStyle = realStyle;
  Reflect.deleteProperty(globalThis, "OffscreenCanvas");
}

// A tile whose price and list price both lost their badges shows both on hover;
// a hover conversion without `combine` replaces the earlier one.
{
  const tile = document.createElement("span");
  const label = document.createElement("span");
  document.body.append(tile, label);
  registerHoverConversionTarget(tile, "₹7,999.00 → $84.22", "7999|INR|USD", true);
  registerHoverConversionTarget(tile, "₹20,000.00 → $210.57", "20000|INR|USD", true);
  expectEqual(registerHoverConversionTarget(tile, "₹7,999.00 → $84.22", "7999|INR|USD", true), false, "same conversion registers once");
  expectEqual(getHoverTarget(tile)?.content, "₹7,999.00 → $84.22\n₹20,000.00 → $210.57", "combined hover conversions");
  registerHoverConversionTarget(label, "10 kg → 22.05 lb", "unit|10|kg");
  registerHoverConversionTarget(label, "20 kg → 44.09 lb", "unit|20|kg");
  expectEqual(getHoverTarget(label)?.content, "20 kg → 44.09 lb", "hover conversion replaced");
  tile.remove();
  label.remove();
}

{
  // Plain http page with a password field in focus: Chrome reports success without a copy event.
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
  Object.assign(document, { execCommand: () => true });
  const badge = createBadge("$4.64", "AED 16.99 → $4.64");
  document.body.append(badge);
  badge.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }) as unknown as Event);
  await wait(0);

  expectEqual(badge.getAttribute("aria-label")?.startsWith("Copied"), false, "nothing copied is not reported as copied");
}
