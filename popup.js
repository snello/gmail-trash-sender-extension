const statusEl = document.getElementById("status");
const senderEl = document.getElementById("sender");
const domainEl = document.getElementById("domain");
const countSenderEl = document.getElementById("count-sender");
const countDomainEl = document.getElementById("count-domain");
const trashSenderBtn = document.getElementById("trash-sender");
const trashDomainBtn = document.getElementById("trash-domain");
const cancelBtn = document.getElementById("cancel");

const port = chrome.runtime.connect({ name: "popup" });

let currentSender = null;
let currentDomain = null;
let senderCount = null;
let domainCount = null;

function setStatus(text) {
  statusEl.textContent = text;
}

function setSender(email) {
  senderEl.textContent = email || "—";
}

function setDomain(domain) {
  domainEl.textContent = domain || "—";
}

function setCount(el, count) {
  el.textContent = typeof count === "number" ? String(count) : "—";
}

function enableTrashButtons() {
  trashSenderBtn.disabled = !(senderCount > 0);
  trashDomainBtn.disabled = !(domainCount > 0);
}

function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs && tabs[0]);
    });
  });
}

async function requestSender() {
  const tab = await getActiveTab();
  if (!tab || !tab.id) {
    throw new Error("No active Gmail tab found.");
  }

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tab.id, { type: "GET_SENDER" }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error("Unable to read sender. Open a Gmail message first."));
        return;
      }
      if (!response || !response.email) {
        reject(new Error("No sender detected. Open a Gmail message first."));
        return;
      }
      resolve(response.email);
    });
  });
}

port.onMessage.addListener((msg) => {
  if (!msg || !msg.type) return;

  if (msg.type === "COUNT_RESULT") {
    if (msg.error) {
      setStatus(msg.error);
      return;
    }

    if (msg.target === "sender") {
      senderCount = msg.count;
      setCount(countSenderEl, senderCount);
    } else if (msg.target === "domain") {
      domainCount = msg.count;
      setCount(countDomainEl, domainCount);
    }

    if (senderCount !== null && domainCount !== null) {
      setStatus("Ready.");
    }
    enableTrashButtons();
    return;
  }

  if (msg.type === "TRASH_PROGRESS") {
    const processed = msg.processed ?? 0;
    const total = msg.total ?? 0;
    const scope = msg.target === "domain" ? "domain" : "sender";
    setStatus(`Trashing ${processed} of ${total} (${scope})…`);
    return;
  }

  if (msg.type === "TRASH_DONE") {
    if (msg.error) {
      setStatus(msg.error);
      return;
    }

    const scope = msg.target === "domain" ? "domain" : "sender";
    setStatus(`Moved ${msg.trashed} messages to Trash (${scope}).`);
    if (scope === "sender") senderCount = 0;
    if (scope === "domain") domainCount = 0;
    setCount(countSenderEl, senderCount);
    setCount(countDomainEl, domainCount);
    enableTrashButtons();
  }
});

trashSenderBtn.addEventListener("click", () => {
  if (!currentSender) return;
  setStatus("Starting sender trash…");
  trashSenderBtn.disabled = true;
  port.postMessage({ type: "TRASH", target: "sender", value: currentSender });
});

trashDomainBtn.addEventListener("click", () => {
  if (!currentDomain) return;
  setStatus("Starting domain trash…");
  trashDomainBtn.disabled = true;
  port.postMessage({ type: "TRASH", target: "domain", value: currentDomain });
});

cancelBtn.addEventListener("click", () => window.close());

function deriveDomain(email) {
  const parts = (email || "").split("@");
  return parts.length === 2 ? parts[1] : null;
}

(async () => {
  try {
    setStatus("Detecting sender…");
    const sender = await requestSender();
    currentSender = sender;
    currentDomain = deriveDomain(sender);
    setSender(sender);
    setDomain(currentDomain);

    setStatus("Counting…");
    senderCount = null;
    domainCount = currentDomain ? null : 0;
    port.postMessage({ type: "COUNT", target: "sender", value: sender });
    if (currentDomain)
      port.postMessage({
        type: "COUNT",
        target: "domain",
        value: currentDomain,
      });
  } catch (err) {
    setStatus(err.message || String(err));
  }
})();
