# Redirect Blocker

Redirect Blocker pauses client-side redirects and form submissions on the sites you choose. A notification shows the destination URL and lets you continue the blocked action.

## Install

1. In Chrome 144 or later, open `chrome://extensions`.
2. Turn on **Developer mode** and click **Load unpacked**.
3. Select the folder that contains `manifest.json`.

## Use

1. Open a site, click **Redirect Blocker** in the Chrome toolbar, and select **Block redirects**.
2. Grant access to the site when Chrome asks. Blocking turns on automatically for the exact hostname shown in the popup, across its HTTP and HTTPS pages.
3. When a notification appears, select **Continue** to follow the redirect or submit the form. Select **Dismiss** to stay on the page.

The toolbar icon is red when blocking is enabled and gray when it is disabled. To turn blocking off, open the popup and select **Unblock redirects**.

## Scope

- The extension blocks client-side navigations in the current tab, including JavaScript redirects, meta refresh, the HTTP `Refresh` header, and GET and POST form submissions.
- Ordinary link clicks and server-side HTTP 3xx redirects proceed normally. Forms that submit via JavaScript without navigating the page are outside the extension's scope.
- If Chrome restores a page from its back-forward cache and that page was first opened before blocking was enabled, reload the page to activate blocking.
