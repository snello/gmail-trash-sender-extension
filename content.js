function extractEmailFromElement(el) {
  if (!el) return null;
  const attrs = ["email", "data-email", "email-address", "data-hovercard-id"];
  for (const attr of attrs) {
    const val = el.getAttribute && el.getAttribute(attr);
    if (val && val.includes("@")) return val.trim();
  }
  const text = (el.textContent || "").trim();
  const match = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return match ? match[0] : null;
}

function isVisible(el) {
  if (!el) return false;
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function findSenderEmail() {
  const selectors = [
    "span.gD[email]",
    "span.gD[data-email]",
    "span.gD[data-hovercard-id]",
    "span[email]",
    "span[data-email]",
    "span[data-hovercard-id]",
    "a[email]",
    "a[data-email]",
    "a[data-hovercard-id]",
  ];

  // Gmail keeps multiple messages in the DOM; prefer the last visible one.
  const contexts = [
    ...document.querySelectorAll('div[role="listitem"]'),
    ...document.querySelectorAll("div.adn.ads"),
    ...document.querySelectorAll("div.nH.if"),
    document,
  ];

  for (const ctx of contexts.reverse()) {
    for (const sel of selectors) {
      const matches = Array.from(ctx.querySelectorAll(sel)).reverse();
      for (const el of matches) {
        if (!isVisible(el)) continue;
        const email = extractEmailFromElement(el);
        if (email) return email;
      }
    }
  }

  return null;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "GET_SENDER") {
    const email = findSenderEmail();
    sendResponse({ email });
  }
});
