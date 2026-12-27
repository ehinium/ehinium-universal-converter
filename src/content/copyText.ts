/** Copies on secure pages and, through the page's copy event, on plain http pages too. */
export async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fall through to the copy event.
  }

  // Sets the text directly, so focus and selection stay, and first, so the page can't replace it.
  let written = false;
  const onCopy = (event: ClipboardEvent): void => {
    event.preventDefault();
    event.stopImmediatePropagation();
    event.clipboardData?.setData("text/plain", value);
    written = true;
  };

  window.addEventListener("copy", onCopy, true);
  try {
    // It also reports success without a copy event, such as while a password field has focus.
    return document.execCommand("copy") && written;
  } catch {
    return false;
  } finally {
    window.removeEventListener("copy", onCopy, true);
  }
}
