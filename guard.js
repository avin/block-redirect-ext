(() => {
  if (globalThis.redirectGuard) {
    globalThis.redirectGuard.enable();
    return;
  }

  let enabled = true;
  let revision = 0;
  let allowedUrl;
  let toast;
  const approvedForms = new WeakSet();
  const styles = new CSSStyleSheet();
  styles.replaceSync(`
    :host {
      all: initial !important;
      position: fixed !important;
      inset: 16px 16px auto auto !important;
      z-index: 2147483647 !important;
      color-scheme: light dark !important;
      direction: ltr !important;
      unicode-bidi: isolate !important;
    }
    section {
      box-sizing: border-box;
      width: min(390px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      overflow: auto;
      padding: 16px;
      border: 2px solid light-dark(#b42332, #ff9a9f);
      background: light-dark(#fff, #202535);
      box-shadow: 0 6px 24px #0004;
      color: light-dark(#1d263b, #eef1fa);
      font: 14px/1.45 system-ui, sans-serif;
      animation: redirect-guard-flash 700ms step-end 4;
    }
    @keyframes redirect-guard-flash {
      50% { border-color: light-dark(#d5d9e3, #454d64); }
    }
    @media (prefers-reduced-motion: reduce) {
      section { animation: none; }
    }
    p { margin: 0; }
    .url {
      margin: 6px 0 14px;
      overflow-wrap: anywhere;
      user-select: text;
      unicode-bidi: isolate;
    }
    button {
      appearance: none;
      padding: 6px 12px;
      border: 1px solid transparent;
      border-radius: 0;
      font: inherit;
      cursor: pointer;
    }
    .proceed {
      background: light-dark(#2449c5, #a9bbff);
      color: light-dark(white, #101c51);
    }
    .dismiss {
      margin-inline-start: 8px;
      background: transparent;
      color: inherit;
      border-color: light-dark(#d5d9e3, #626b81);
    }
  `);

  globalThis.redirectGuard = { enable: () => setEnabled(true) };
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "disable" && message.hostname === location.hostname) setEnabled(false);
  });
  window.addEventListener("pageshow", async (event) => {
    if (!event.persisted) return;
    const currentRevision = revision;
    const setting = await chrome.runtime.sendMessage({ type: "site-enabled" }).catch(() => null);
    if (revision === currentRevision && typeof setting === "boolean") setEnabled(setting);
  });

  navigation.addEventListener("navigate", (event) => {
    if (!enabled || !event.isTrusted || !event.cancelable || event.defaultPrevented) return;
    if (event.navigationType !== "push" && event.navigationType !== "replace") return;
    if (event.destination.sameDocument || event.downloadRequest !== null) return;

    const url = new URL(event.destination.url);
    if (url.protocol !== "http:" && url.protocol !== "https:") return;
    const source = event.sourceElement;

    if (allowedUrl === url.href) {
      allowedUrl = undefined;
      return;
    }
    if (source && approvedForms.delete(source)) {
      queueMicrotask(() => source.remove());
      return;
    }
    if (event.userInitiated && (source instanceof HTMLAnchorElement || source instanceof HTMLAreaElement)) return;

    const form = source instanceof HTMLFormElement ? source : source?.form;
    const submission = form && captureSubmission(event, source, form, url);
    event.preventDefault();
    showToast(url.href, submission, () => {
      if (submission) {
        submit(submission);
      } else {
        allowedUrl = url.href;
        try {
          if (event.navigationType === "replace") location.replace(url.href);
          else location.assign(url.href);
        } finally {
          allowedUrl = undefined;
        }
      }
    });
  });

  function setEnabled(value) {
    revision += 1;
    enabled = value;
    if (!enabled) dismissToast();
  }

  function captureSubmission(event, source, form, url) {
    const post = event.formData !== null;
    const entries = post ? [...event.formData] : [...url.searchParams];
    const encoding = source !== form && source.hasAttribute("formenctype")
      ? source.formEnctype
      : form.enctype;

    return { url: url.href, post, entries, encoding };
  }

  function submit({ url, post, entries, encoding }) {
    const form = document.createElement("form");
    form.hidden = true;
    form.action = url;
    form.target = "_self";
    form.method = post ? "post" : "get";
    form.enctype = encoding;
    form.acceptCharset = "UTF-8";
    form.addEventListener("formdata", ({ formData }) => {
      for (const [name, value] of entries) formData.append(name, value);
    }, { once: true });

    document.documentElement.append(form);
    approvedForms.add(form);
    try {
      HTMLFormElement.prototype.submit.call(form);
    } finally {
      // The navigate event cleans up successful submissions. CSP can prevent it.
      setTimeout(() => form.remove(), 1000);
    }
  }

  function dismissToast() {
    toast?.remove();
    toast = undefined;
  }

  function showToast(url, submission, proceed) {
    dismissToast();
    const host = document.createElement("redirect-guard-toast");
    toast = host;
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.adoptedStyleSheets = [styles];

    const panel = document.createElement("section");
    panel.lang = "en";
    const message = document.createElement("p");
    message.setAttribute("role", "status");
    const title = document.createElement("strong");
    title.textContent = submission ? "Form submission blocked" : "Redirect blocked";
    const address = document.createElement("p");
    address.className = "url";
    address.dir = "ltr";
    address.textContent = url;
    message.append(title);

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "proceed";
    confirmButton.textContent = "Continue";
    confirmButton.addEventListener("click", (event) => {
      if (!event.isTrusted || toast !== host || !enabled) return;
      dismissToast();
      proceed();
    });

    const dismissButton = document.createElement("button");
    dismissButton.type = "button";
    dismissButton.className = "dismiss";
    dismissButton.textContent = "Dismiss";
    dismissButton.addEventListener("click", (event) => {
      if (event.isTrusted && toast === host) dismissToast();
    });

    panel.append(message, address, confirmButton, dismissButton);
    shadow.append(panel);
    if (document.documentElement) {
      document.documentElement.append(host);
    } else {
      document.addEventListener("DOMContentLoaded", () => {
        if (toast === host) document.documentElement.append(host);
      }, { once: true });
    }
  }
})();
