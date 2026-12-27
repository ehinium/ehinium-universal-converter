import {
  EHINIUM_IGNORE_ATTRIBUTE,
  EHINIUM_TOOLTIP_CLASS,
  EUC_OWNED_ATTRIBUTE,
} from "./domExclusions";
import { composedParent, containsComposed } from "./shadowRoots";

const TOOLTIP_OFFSET = 12;
const VIEWPORT_MARGIN = 8;

let tooltipElement: HTMLDivElement | null = null;
let tooltipOwner: Element | null = null;
let visible = false;
// Measured when the text changes, not on every pointer move.
let box = { width: 0, height: 0, right: 0, bottom: 0 };
let backdropStyle: CSSStyleSheet | null = null;

function getTooltipElement(): HTMLDivElement {
  if (tooltipElement?.isConnected) {
    return tooltipElement;
  }

  const element = document.createElement("div");

  element.classList.add(EHINIUM_TOOLTIP_CLASS);
  element.setAttribute(EHINIUM_IGNORE_ATTRIBUTE, "true");
  element.setAttribute(EUC_OWNED_ATTRIBUTE, "true");
  element.setAttribute("data-ehinium-tooltip", "true");
  element.setAttribute("role", "tooltip");
  // Page rules for "div" or "[popover]" must not resize, move or hide it.
  element.style.all = "initial";
  element.style.display = "block";
  element.style.position = "fixed";
  element.style.inset = "auto";
  element.style.margin = "0";
  element.style.pointerEvents = "none";
  element.style.zIndex = "2147483647";
  element.style.width = "max-content";
  element.style.maxWidth = "280px";
  element.style.boxSizing = "border-box";
  element.style.padding = "6px 9px";
  element.style.border = "1px solid rgba(255, 255, 255, 0.18)";
  element.style.borderRadius = "6px";
  element.style.backgroundColor = "rgba(24, 29, 38, 0.96)";
  element.style.color = "#ffffff";
  element.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.22)";
  element.style.font =
    '12px/1.4 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  element.style.whiteSpace = "pre-wrap";
  // On a right-to-left page "249 EUR → $266.18" would otherwise be reordered.
  element.style.direction = "ltr";
  // Each line takes the direction of its own text: the hint below the result can be Persian.
  element.style.unicodeBidi = "plaintext";
  element.style.textAlign = "start";
  element.style.opacity = "0";
  element.style.visibility = "hidden";
  element.style.transition = "opacity 140ms ease, visibility 140ms ease";

  document.documentElement.append(element);
  tooltipElement = element;
  visible = false;

  return element;
}

/** `closest()` across shadow roots and slots. */
function isInDialog(owner: Element | null): boolean {
  for (let current = owner; current; current = current.assignedSlot ?? composedParent(current)) {
    if (current.matches("dialog, [popover]")) return true;
  }
  return false;
}

/** Only an open popover is painted above a modal dialog. Opening one repaints the page, so not on every hover. */
function openAboveDialog(tooltip: HTMLElement): void {
  if (!tooltip.showPopover) return;
  if (!backdropStyle) {
    // The page's own ::backdrop style would cover the dialog, and inline styles can't reach it.
    backdropStyle = new CSSStyleSheet();
    backdropStyle.replaceSync("[data-ehinium-tooltip]::backdrop{display:none!important}");
  }
  // Again each time: a page that assigns its own list drops it.
  if (!document.adoptedStyleSheets.includes(backdropStyle)) document.adoptedStyleSheets.push(backdropStyle);
  tooltip.setAttribute("popover", "manual");
  tooltip.showPopover();
}

/**
 * Shown below `y`, or above `top` where the window ends.
 * `owner`: the element the text belongs to, so the tooltip can go away with it.
 */
export function showTooltip(
  x: number,
  y: number,
  content: string,
  owner: Element | null = null,
  top = y
): void {
  const tooltip = getTooltipElement();
  const changed = !visible || tooltip.textContent !== content;

  tooltipOwner = owner;
  if (changed) {
    tooltip.textContent = content;
  }
  if (!visible) {
    visible = true;
    if (document.fullscreenElement || isInDialog(owner)) {
      openAboveDialog(tooltip);
    }
    tooltip.style.visibility = "visible";
    tooltip.style.opacity = "1";
  }

  if (changed) {
    box = {
      width: tooltip.offsetWidth,
      height: tooltip.offsetHeight,
      right: window.innerWidth - VIEWPORT_MARGIN,
      bottom: window.innerHeight - VIEWPORT_MARGIN,
    };
  }

  const left = Math.min(x + TOOLTIP_OFFSET, box.right - box.width);
  const below = y + TOOLTIP_OFFSET;
  const placedTop = below + box.height <= box.bottom ? below : top - TOOLTIP_OFFSET - box.height;

  tooltip.style.left = `${Math.max(VIEWPORT_MARGIN, left)}px`;
  tooltip.style.top = `${Math.max(VIEWPORT_MARGIN, placedTop)}px`;
}

/** For keyboard focus, where there is no pointer to follow. */
export function showTooltipNextTo(owner: Element, content: string): void {
  const { left, top, bottom } = owner.getBoundingClientRect();
  showTooltip(left, bottom, content, owner, top);
}

/** Focusing a price below the window scrolls to it after the tooltip has opened, so that one follows. */
export function updateTooltipOnScroll(event: Event): void {
  const owner = tooltipOwner;
  // A ticker or a chat elsewhere on the page scrolls too.
  if (owner && !containsComposed(event.target as Node, owner)) return;

  if (!owner?.matches(":focus")) {
    hideTooltip();
    return;
  }

  const { top, bottom } = owner.getBoundingClientRect();
  if (bottom > 0 && top < window.innerHeight) {
    showTooltipNextTo(owner, tooltipElement?.textContent ?? "");
  } else {
    hideTooltip();
    // Smooth scrolling is still on its way to it.
    tooltipOwner = owner;
  }
}

export function hideTooltip(): void {
  tooltipOwner = null;
  if (!tooltipElement || !visible) {
    return;
  }

  visible = false;
  tooltipElement.style.opacity = "0";
  tooltipElement.style.visibility = "hidden";
  // Also closes it.
  tooltipElement.removeAttribute("popover");
}

export function hideTooltipOfRemovedOwner(): void {
  if (tooltipOwner && !tooltipOwner.isConnected) {
    hideTooltip();
  }
}
