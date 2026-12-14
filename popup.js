const menu = document.querySelector("main");
const siteLabel = document.getElementById("site");
const statusLabel = document.getElementById("status-label");
const statusBadge = document.getElementById("status-badge");
const toggle = document.getElementById("toggle");
const notice = document.getElementById("notice");

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = tab?.url && siteFor(tab.url);
  if (!site) {
    statusLabel.textContent = "Open an HTTP or HTTPS page.";
    return;
  }

  let enabled = await siteEnabled(site);
  siteLabel.textContent = site.hostname;
  toggle.hidden = false;
  render();

  toggle.addEventListener("click", async () => {
    toggle.disabled = true;
    notice.hidden = true;
    try {
      if (!enabled && !await chrome.permissions.request({ origins: [site.pattern] })) {
        showNotice("Site access is required to block redirects.");
        return;
      }

      const result = await chrome.runtime.sendMessage({
        type: "set-site",
        url: tab.url,
        enabled: !enabled,
      });
      if (!result?.ok) throw new Error(result?.error);
      enabled = await siteEnabled(site);
      render();
    } catch (error) {
      console.error(error);
      showNotice("Could not update blocking for this site.");
    } finally {
      toggle.disabled = false;
    }
  });

  function render() {
    menu.dataset.state = enabled ? "on" : "off";
    statusLabel.textContent = "Blocking:";
    statusBadge.textContent = enabled ? "ENABLED" : "DISABLED";
    statusBadge.hidden = false;
    toggle.textContent = enabled ? "Unblock redirects" : "Block redirects";
  }
}

function showNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

init().catch((error) => {
  console.error(error);
  statusLabel.textContent = "Could not read the blocking setting for this site.";
});
