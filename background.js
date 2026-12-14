importScripts("site.js");

let pendingChange = Promise.resolve();
const actionUpdates = new Map();

chrome.tabs.onActivated.addListener(({ tabId }) => refreshAction(tabId));
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url !== undefined || change.status !== undefined) refreshAction(tabId);
});
chrome.runtime.onStartup.addListener(refreshActiveActions);
chrome.runtime.onInstalled.addListener(refreshActiveActions);

function refreshActiveActions() {
  chrome.tabs.query({ active: true })
    .then((tabs) => tabs.forEach(({ id }) => refreshAction(id)))
    .catch(console.error);
}

function refreshAction(tabId) {
  const previous = actionUpdates.get(tabId) ?? Promise.resolve();
  const update = previous.then(async () => {
    try {
      if (actionUpdates.get(tabId) !== update) return;
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      if (!tab) return;
      const site = tab.url && siteFor(tab.url);
      const enabled = site && await siteEnabled(site);

      const icon = enabled ? "on" : "off";
      await Promise.all([
        chrome.action.setIcon({
          tabId,
          path: { 16: `icons/${icon}-16.png`, 32: `icons/${icon}-32.png` },
        }),
        chrome.action.setTitle({
          tabId,
          title: enabled ? "Redirect blocking enabled" : "Redirect blocking disabled",
        }),
      ]);
    } catch (error) {
      console.error(error);
    } finally {
      if (actionUpdates.get(tabId) === update) actionUpdates.delete(tabId);
    }
  });
  actionUpdates.set(tabId, update);
  return update;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === "site-enabled" && sender.frameId === 0 && sender.url) {
    const site = siteFor(sender.url);
    if (!site) return;
    siteEnabled(site).then(respond, () => respond(null));
    return true;
  }

  if (message.type !== "set-site" || sender.url !== chrome.runtime.getURL("popup.html")) return;
  const site = siteFor(message.url);
  if (!site) {
    respond({ ok: false, error: "Unsupported site." });
    return;
  }

  // Request access in the same turn as the popup click, before awaiting anything.
  const permission = message.enabled
    ? chrome.permissions.request({ origins: [site.pattern] })
    : Promise.resolve(true);

  permission.then(async (granted) => {
    if (!granted) return { ok: false, denied: true };

    const change = pendingChange.then(() => setSite(site, message.enabled));
    pendingChange = change.catch(() => {});
    await change;
    return { ok: true };
  }).then(
    respond,
    (error) => respond({ ok: false, error: error.message }),
  );
  return true;
});

async function setSite(site, enabled) {
  if (await siteEnabled(site) !== enabled) {
    if (enabled) {
      await chrome.scripting.registerContentScripts([{
        id: site.scriptId,
        matches: [site.pattern],
        js: ["guard.js"],
        runAt: "document_start",
      }]);
    } else {
      await chrome.scripting.unregisterContentScripts({ ids: [site.scriptId] });
    }
  }

  const tabs = await chrome.tabs.query({ url: site.pattern });
  // Tabs can close or navigate while the change is being applied.
  await Promise.allSettled(tabs.flatMap(({ id: tabId }) => [
    applyGuard(tabId, site.hostname, enabled),
    refreshAction(tabId),
  ]));
}

async function applyGuard(tabId, hostname, enabled) {
  if (!enabled) {
    return chrome.tabs.sendMessage(tabId, { type: "disable", hostname }, { frameId: 0 });
  }

  const [page] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => location.hostname,
  });
  if (page.result === hostname) {
    await chrome.scripting.executeScript({
      target: { tabId, documentIds: [page.documentId] },
      files: ["guard.js"],
    });
  }
}
