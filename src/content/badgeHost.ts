import { t } from "../i18n";
import type { BadgeStyle } from "../types/settings";
import { markBadgeRemovalIntentional } from "./badgeLifecycle";
import { copyText } from "./copyText";
import { registerHoverTarget } from "./hoverRegistry";
import { querySelectorAllDeep } from "./shadowRoots";
import { hideTooltip, showTooltipNextTo } from "./tooltip";

export type BadgeEncapsulationDiagnostic = {
  hostSelector: string;
  protectedHost: boolean;
  translateAttribute: string | null;
  notranslateClassPresent: boolean;
  shadowRootPresent: boolean;
  shadowMode: "closed";
  lightDomChildCount: number;
  visibleTextInLightDom: boolean;
  legacyBadgeMigrated: boolean;
  foreignLightDomContaminationRemoved: boolean;
};

export type TranslationProtectionDiagnostic = {
  hostSelector: string;
  translatorMutationInsideHostDetected: boolean;
  foreignWrapperCount: number;
  authoritativeTextSource: "badge-controller";
  scannerExcluded: true;
  duplicateVisibleTextPrevented: boolean;
  warnings: string[];
};

type BadgeHostState = {
  shadowRoot: ShadowRoot;
  visibleBadge: HTMLElement;
  value: string;
  copyValue: string;
  ariaLabel: string;
  hoverContent: string;
  badgeStyle: BadgeStyle;
  legacyBadgeMigrated: boolean;
  contaminationRemoved: boolean;
  translatorMutationDetected: boolean;
  foreignWrapperCount: number;
  authoritativeCopyUsed: boolean;
  warnings: string[];
};

type LegacyAuthority = {
  value: string;
  ariaLabel: string;
  hoverContent: string;
  badgeStyle: BadgeStyle;
};

const controllers = new WeakMap<HTMLElement, BadgeHostState>();
const legacyAuthorities = new WeakMap<HTMLElement, LegacyAuthority>();
const HOST_SELECTOR = '[data-euc-badge-host="true"]';
const COPY_FEEDBACK_DURATION_MS = 900;
const copyFeedbackTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
const SHADOW_STYLE = `
:host {
  display: inline-block;
  vertical-align: baseline;
  contain: style;
  white-space: nowrap;
  line-height: normal;
  unicode-bidi: isolate;
}
[data-euc-shadow-badge="true"] {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--euc-badge-background, rgba(17, 24, 39, 0.08));
  color: var(--euc-badge-color, rgb(17, 24, 39));
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  vertical-align: baseline;
  text-decoration: none;
  /* Inherited text styles of the page (a capitalized title reads "139.7 Cm"). */
  text-transform: none;
  font-style: normal;
  font-variant: normal;
  letter-spacing: normal;
  word-spacing: normal;
  text-indent: 0;
  text-shadow: none;
}
:host([data-ehinium-badge-style="compact"]) [data-euc-shadow-badge="true"] {
  padding: 1px 4px;
  font-size: 10px;
}
:host([data-ehinium-badge-style="minimal"]) [data-euc-shadow-badge="true"] {
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: var(--euc-badge-color, rgba(17, 24, 39, 0.68));
  font-weight: 500;
  text-decoration: underline dotted;
  text-underline-offset: 2px;
}
:host(:focus-visible) [data-euc-shadow-badge="true"] {
  outline: 2px solid currentColor;
  outline-offset: 2px;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.75);
}
`;

function selector(host: HTMLElement): string {
  if (host.id) return `#${host.id}`;
  return `${host.tagName.toLowerCase()}[data-euc-badge-host="true"]`;
}

function applyHostInvariant(host: HTMLElement, badgeStyle: BadgeStyle): void {
  host.setAttribute("data-euc-badge-host", "true");
  host.setAttribute("data-euc-owned", "true");
  host.setAttribute("data-euc-badge", "true");
  host.setAttribute("data-ehinium-converted", "true");
  host.setAttribute("translate", "no");
  host.setAttribute("data-ehinium-badge-style", badgeStyle);
  host.classList.add("ehinium-converter-host", "notranslate");
  host.style.display = "inline-block";
  host.style.verticalAlign = "baseline";
  host.style.marginInlineStart = badgeStyle === "compact" ? "4px" : "6px";
  host.style.whiteSpace = "nowrap";
  host.style.flexShrink = "0";
  host.style.textDecoration = "none";
  host.style.pointerEvents = "auto";
  host.style.cursor = "pointer";
  host.style.position = "relative";
  host.style.zIndex = "auto";
}

function keyboardActivation(event: KeyboardEvent): boolean {
  return event.key === "Enter" || event.key === " " || event.key === "Spacebar";
}

async function copyAuthoritativeValue(host: HTMLElement, state: BadgeHostState): Promise<void> {
  if (!state.copyValue) return;
  const copied = await copyText(state.copyValue);
  if (copied) state.authoritativeCopyUsed = true;
  const existing = copyFeedbackTimers.get(host);
  if (existing !== undefined) clearTimeout(existing);
  const feedback = t(copied ? "copied" : "copyFailed");
  state.visibleBadge.textContent = feedback;
  host.setAttribute("aria-label", `${feedback}. ${state.copyValue}`);
  const timer = setTimeout(() => {
    state.visibleBadge.textContent = state.value;
    host.setAttribute("aria-label", state.ariaLabel);
    copyFeedbackTimers.delete(host);
  }, COPY_FEEDBACK_DURATION_MS);
  copyFeedbackTimers.set(host, timer);
}

function installHostInteraction(host: HTMLElement, state: BadgeHostState): void {
  host.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void copyAuthoritativeValue(host, state);
  });
  host.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  host.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  host.addEventListener("keydown", (event) => {
    if (!keyboardActivation(event)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void copyAuthoritativeValue(host, state);
  });
  host.addEventListener("focus", () => {
    showTooltipNextTo(host, `${state.hoverContent}\n${t("pressEnterToCopy")}`);
  });
  host.addEventListener("blur", hideTooltip);
  registerHoverTarget(host, state.hoverContent);
}

function attachController(
  host: HTMLElement,
  value: string,
  ariaLabel: string,
  hoverContent: string,
  badgeStyle: BadgeStyle,
  legacyBadgeMigrated: boolean,
  copyValue = value
): BadgeHostState | null {
  if (controllers.has(host)) return controllers.get(host)!;
  if (host.shadowRoot) return null;
  host.replaceChildren();
  applyHostInvariant(host, badgeStyle);
  let shadowRoot: ShadowRoot;
  try {
    shadowRoot = host.attachShadow({ mode: "closed" });
  } catch {
    return null;
  }
  const style = host.ownerDocument.createElement("style");
  style.textContent = SHADOW_STYLE;
  const visibleBadge = host.ownerDocument.createElement("span");
  visibleBadge.setAttribute("data-euc-shadow-badge", "true");
  // The direction of its own text, not of the page: "81.28 cm" and "$12.34" on a right-to-left page,
  // "۱۲ تومان" on a left-to-right one. Only here: the host's margin is on the page's side of the price.
  visibleBadge.dir = "auto";
  visibleBadge.textContent = value;
  shadowRoot.append(style, visibleBadge);
  const state: BadgeHostState = {
    shadowRoot, visibleBadge, value, copyValue, ariaLabel, hoverContent, badgeStyle,
    legacyBadgeMigrated, contaminationRemoved: false, translatorMutationDetected: false,
    foreignWrapperCount: 0,
    authoritativeCopyUsed: false,
    warnings: [legacyBadgeMigrated ? "Legacy light-DOM badge migrated" : "Badge text rendered inside shadow root"],
  };
  controllers.set(host, state);
  host.setAttribute("aria-label", ariaLabel);
  host.dataset.ehiniumAriaLabel = ariaLabel;
  host.dataset.eucBadgeValue = value;
  installHostInteraction(host, state);
  // t() keeps them in the browser's language: Chrome stops answering on pages that stay open during an update.
  for (const key of ["clickToCopy", "pressEnterToCopy", "copied", "copyFailed"] as const) t(key);
  return state;
}

export function createProtectedBadgeHost(
  value: string,
  ariaLabel: string,
  hoverContent: string,
  badgeStyle: BadgeStyle,
  copyValue = value
): HTMLElement {
  const host = document.createElement("span");
  if (!attachController(host, value, ariaLabel, hoverContent, badgeStyle, false, copyValue)) {
    throw new Error("Unable to create protected badge host");
  }
  return host;
}

export function cloneProtectedBadgeHost(source: HTMLElement): HTMLElement {
  const sourceState = controllers.get(source);
  if (!sourceState) throw new Error("Cannot clone an unprotected badge host");
  const clone = createProtectedBadgeHost(
    sourceState.value, sourceState.ariaLabel, sourceState.hoverContent, sourceState.badgeStyle, sourceState.copyValue
  );
  for (const attribute of source.getAttributeNames()) {
    if (attribute === "class" || attribute === "style") continue;
    clone.setAttribute(attribute, source.getAttribute(attribute) ?? "");
  }
  clone.className = source.className;
  clone.style.cssText = source.style.cssText;
  applyHostInvariant(clone, sourceState.badgeStyle);
  return clone;
}

export function getBadgeVisibleText(host: HTMLElement | null | undefined): string {
  return host ? controllers.get(host)?.visibleBadge.textContent ?? "" : "";
}

export function setBadgeVisibleText(host: HTMLElement, value: string): void {
  const state = controllers.get(host);
  if (!state) return;
  state.visibleBadge.textContent = value;
}

export function setBadgeAriaLabel(host: HTMLElement, value: string): void {
  const state = controllers.get(host);
  if (!state) return;
  state.ariaLabel = value;
  host.dataset.ehiniumAriaLabel = value;
  host.setAttribute("aria-label", value);
}

export type BadgeTextBox = { top: number; right: number; bottom: number; left: number };

/**
 * Where the badge draws its text: its box without the padding. A clipping box
 * that only trims the padding leaves the value readable. Null for elements
 * that are not protected badges.
 */
export function getBadgeTextBox(host: HTMLElement): BadgeTextBox | null {
  const badge = controllers.get(host)?.visibleBadge;
  if (!badge) return null;
  const rect = badge.getBoundingClientRect();
  const style = getComputedStyle(badge);
  const padding = (value: string) => parseFloat(value) || 0;
  return {
    top: rect.top + padding(style.paddingTop),
    right: rect.right - padding(style.paddingRight),
    bottom: rect.bottom - padding(style.paddingBottom),
    left: rect.left + padding(style.paddingLeft),
  };
}

export function getBadgeCopyValue(host: HTMLElement): string {
  return controllers.get(host)?.copyValue ?? "";
}

export function getBadgeHoverContent(host: HTMLElement): string {
  return controllers.get(host)?.hoverContent ?? "";
}

export function getBadgeShadowStyleText(host: HTMLElement): string {
  return controllers.has(host) ? SHADOW_STYLE : "";
}

export function setBadgeColorVariables(host: HTMLElement, color: string, background: string | null): void {
  clearBadgeColorVariables(host);
  host.style.color = color;
  host.style.setProperty("--euc-badge-color", color);
  if (background !== null) host.style.setProperty("--euc-badge-background", background);
}

/** The text around the badge, now and after the page changes its colours. */
export function inheritBadgeColor(host: HTMLElement): void {
  setBadgeColorVariables(host, "currentColor", "color-mix(in srgb, currentColor 7%, transparent)");
  host.style.setProperty("color", "inherit", "important");
}

export function clearBadgeColorVariables(host: HTMLElement): void {
  host.style.removeProperty("color");
  host.style.removeProperty("background-color");
  host.style.removeProperty("-webkit-text-fill-color");
  host.style.removeProperty("--euc-badge-color");
  host.style.removeProperty("--euc-badge-background");
}

export function isProtectedBadgeHost(host: Element | null): host is HTMLElement {
  return host instanceof HTMLElement && controllers.has(host);
}

export function sanitizeProtectedBadgeHost(host: HTMLElement): boolean {
  const state = controllers.get(host);
  if (!state || host.childNodes.length === 0) return false;
  const wrappers = [...host.childNodes].filter((node) => node instanceof Element).length;
  host.replaceChildren();
  state.contaminationRemoved = true;
  state.translatorMutationDetected = true;
  state.foreignWrapperCount += wrappers;
  if (!state.warnings.includes("Foreign light-DOM badge content removed")) {
    state.warnings.push("Foreign light-DOM badge content removed");
  }
  return true;
}

export function handleBadgeHostMutations(mutations: readonly MutationRecord[]): void {
  const affected = new Set<HTMLElement>();
  for (const mutation of mutations) {
    const target = mutation.target instanceof Element
      ? mutation.target.closest<HTMLElement>(HOST_SELECTOR)
      : mutation.target.parentElement?.closest<HTMLElement>(HOST_SELECTOR);
    if (target) affected.add(target);
    for (const node of mutation.addedNodes) {
      if (node instanceof Element) {
        if (node.matches(HOST_SELECTOR)) affected.add(node as HTMLElement);
        const owner = node.closest<HTMLElement>(HOST_SELECTOR);
        if (owner) affected.add(owner);
      }
    }
  }
  for (const host of affected) sanitizeProtectedBadgeHost(host);
}

export function registerLegacyBadgeAuthoritativeState(
  host: HTMLElement,
  value: string,
  ariaLabel: string,
  hoverContent: string,
  badgeStyle: BadgeStyle = "default"
): void {
  legacyAuthorities.set(host, { value, ariaLabel, hoverContent, badgeStyle });
}

export function reconcileBadgeHosts(root: ParentNode = document): void {
  const badges: HTMLElement[] = [];
  if (root instanceof HTMLElement && root.matches('[data-ehinium-converted]')) badges.push(root);
  badges.push(...root.querySelectorAll<HTMLElement>('[data-ehinium-converted]'));
  for (const host of badges) {
    if (controllers.has(host)) {
      sanitizeProtectedBadgeHost(host);
      continue;
    }
    const authority = legacyAuthorities.get(host);
    if (!authority) {
      markBadgeRemovalIntentional(host);
      host.remove();
      continue;
    }
    if (!attachController(host, authority.value, authority.ariaLabel, authority.hoverContent, authority.badgeStyle, true)) {
      markBadgeRemovalIntentional(host);
      host.remove();
    }
  }
}

/** Read from the page: a list of its own would keep every removed badge in memory. */
function getProtectedHosts(): HTMLElement[] {
  return querySelectorAllDeep<HTMLElement>(HOST_SELECTOR).filter((host) => controllers.has(host));
}

export function getBadgeEncapsulationDiagnostics(): BadgeEncapsulationDiagnostic[] {
  return getProtectedHosts().map((host) => {
    const state = controllers.get(host)!;
    return {
      hostSelector: selector(host), protectedHost: true,
      translateAttribute: host.getAttribute("translate"),
      notranslateClassPresent: host.classList.contains("notranslate"),
      shadowRootPresent: !!state.shadowRoot, shadowMode: "closed",
      lightDomChildCount: host.childNodes.length,
      visibleTextInLightDom: (host.textContent ?? "").trim().length > 0,
      legacyBadgeMigrated: state.legacyBadgeMigrated,
      foreignLightDomContaminationRemoved: state.contaminationRemoved,
    };
  });
}

export function getTranslationProtectionDiagnostics(): TranslationProtectionDiagnostic[] {
  return getProtectedHosts().map((host) => {
    const state = controllers.get(host)!;
    return {
      hostSelector: selector(host), translatorMutationInsideHostDetected: state.translatorMutationDetected,
      foreignWrapperCount: state.foreignWrapperCount,
      authoritativeTextSource: "badge-controller", scannerExcluded: true,
      duplicateVisibleTextPrevented: host.childNodes.length === 0,
      warnings: [
        ...state.warnings,
        ...(state.authoritativeCopyUsed ? ["Authoritative copy value used"] : []),
        ...(state.translatorMutationDetected ? ["Extension-owned translation mutation ignored"] : []),
      ],
    };
  });
}

export function forgetBadgeHost(host: HTMLElement): void {
  controllers.delete(host);
  legacyAuthorities.delete(host);
}
