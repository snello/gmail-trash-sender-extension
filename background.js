const GMAIL_API_BASE = "https://www.googleapis.com/gmail/v1/users/me";
const LIST_PAGE_SIZE = 500;
const BATCH_CHUNK_SIZE = 500;

async function getAuthToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(
          chrome.runtime.lastError || new Error("Failed to get auth token"),
        );
        return;
      }
      resolve(token);
    });
  });
}

async function fetchWithAuth(url, options = {}) {
  let token;
  try {
    token = await getAuthToken();
  } catch (err) {
    throw err;
  }

  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    await new Promise((resolve) =>
      chrome.identity.removeCachedAuthToken({ token }, resolve),
    );
    const retryToken = await getAuthToken();
    const retryRes = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${retryToken}`,
      },
    });
    return retryRes;
  }

  return res;
}

function buildQuery(target) {
  // target: { type: "sender" | "domain", value: string }
  // Exclude any messages that already have user-created labels
  return `in:anywhere from:${target.value} has:nouserlabels`;
}

async function listMessageIds(target) {
  const ids = [];
  let pageToken = undefined;

  while (true) {
    const params = new URLSearchParams({
      q: buildQuery(target),
      maxResults: String(LIST_PAGE_SIZE),
    });
    if (pageToken) params.set("pageToken", pageToken);

    const url = `${GMAIL_API_BASE}/messages?${params.toString()}`;
    const res = await fetchWithAuth(url);

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`List failed (${res.status}): ${text}`);
    }

    const data = await res.json();
    if (Array.isArray(data.messages)) {
      for (const msg of data.messages) {
        if (msg && msg.id) ids.push(msg.id);
      }
    }

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return ids;
}

async function batchModify(ids) {
  const url = `${GMAIL_API_BASE}/messages/batchModify`;
  const res = await fetchWithAuth(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ids,
      addLabelIds: ["TRASH"],
      removeLabelIds: ["INBOX"],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Batch modify failed (${res.status}): ${text}`);
  }
}

function chunkArray(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

async function countMessages(target) {
  const ids = await listMessageIds(target);
  return { count: ids.length };
}

async function trashMessages(target, onProgress) {
  const ids = await listMessageIds(target);
  const total = ids.length;
  let processed = 0;

  const chunks = chunkArray(ids, BATCH_CHUNK_SIZE);
  for (const chunk of chunks) {
    if (chunk.length === 0) continue;
    await batchModify(chunk);
    processed += chunk.length;
    if (onProgress) onProgress({ processed, total });
  }

  return { trashed: total };
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "popup") return;

  port.onMessage.addListener((msg) => {
    (async () => {
      if (!msg || !msg.type) return;

      if (msg.type === "COUNT" && msg.target && msg.value) {
        const target = { type: msg.target, value: msg.value };
        try {
          const result = await countMessages(target);
          port.postMessage({
            type: "COUNT_RESULT",
            target: msg.target,
            count: result.count,
          });
        } catch (err) {
          port.postMessage({
            type: "COUNT_RESULT",
            target: msg.target,
            error: err.message || String(err),
          });
        }
        return;
      }

      if (msg.type === "TRASH" && msg.target && msg.value) {
        const target = { type: msg.target, value: msg.value };
        try {
          const result = await trashMessages(target, ({ processed, total }) => {
            port.postMessage({
              type: "TRASH_PROGRESS",
              target: msg.target,
              processed,
              total,
            });
          });
          port.postMessage({
            type: "TRASH_DONE",
            target: msg.target,
            trashed: result.trashed,
          });
        } catch (err) {
          port.postMessage({
            type: "TRASH_DONE",
            target: msg.target,
            error: err.message || String(err),
          });
        }
      }
    })();
  });
});
