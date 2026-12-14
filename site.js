function siteFor(url) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return null;

  return {
    hostname,
    pattern: `*://${hostname}/*`,
    scriptId: `site-${encodeURIComponent(hostname)}`,
  };
}

async function siteEnabled(site) {
  const scripts = await chrome.scripting.getRegisteredContentScripts({ ids: [site.scriptId] });
  return scripts.length > 0;
}
