# Codex usage

This optional Pi Roam plugin shows how much of your Codex subscription allowance you've **used**. It adds a small button at the right end of the footer, after Roam's conversation figures.

Look for the OpenAI logo (or `C` if the logo is unavailable). `5h 37% · W 2%` means 37% used in the five-hour window and 2% used in the weekly window. The button warns above 70% and turns red above 90% in either window. `?` means no reliable reading, not zero usage.

Click or tap the meter to see each window's used and free percentages, time left and local reset time (for example, `Resets in 76m` alongside `2026-12-25 18:30`). The countdown shows days above 24 hours, hours above 90 minutes and otherwise whole minutes rounded up. It updates locally while the popover is open. **Reset due** means the reported reset time has passed, not that a new allowance is confirmed.

Opening the popover refreshes the reading. Press **Escape** or click outside to close it. If usage is unavailable, reopen it to retry.

Each visible conversation also checks on opening and every five minutes. Returning to a hidden tab checks if at least a minute has passed since the last attempt. Switching providers clears the reading. After replacing a login on the same provider, reopen the popover for a fresh reading.

## Requirements and privacy

- Use **OpenAI Codex** with its standard stored OAuth sign-in, not **OpenAI**, an API key or a customized provider. The meter is for Pi owners who can manage the conversation's provider. The session's agents must have **Use** on it.
- Like [pi-codex-usage](https://github.com/7h145/pi-codex-usage/tree/132f558c0a401dcad5d91a74a63160aa6c5f912f) (MIT), this plugin relies on an undocumented ChatGPT endpoint. It can change or stop working. This is a prototype for Roam 1.10.0, not an OpenAI-supported integration.
- The server asks Roam for the selected provider's current credential. It sends the bearer token and ChatGPT account ID to `https://chatgpt.com/backend-api/wham/usage`, refusing redirects. It makes no model request, reads no terminal Pi files and stores no credentials. Only window lengths, percentages and reset times go to the page. A failed refresh replaces the reading with `?`.

## Install from a local folder

A server plugin runs with access to the Pi's data. Review the code first. Roam watches the registered folder rather than taking a snapshot. In RIB, keep a private copy on the instance's persistent data volume so you can detach the project without losing the plugin.

From the plugin's source directory **inside the target RIB container**, prepare and check the folder. This stops if the destination already exists. The plugin needs no `npm install` at runtime.

```sh
(
  set -eu
  umask 077
  dest="$HOME/.local/share/pi/rib-plugins/codex-usage"
  mkdir -p "${dest%/*}"
  mkdir "$dest"
  cp plugin.json package.json tsconfig.json biome.json README.md LICENSE ./*.ts ./*.tsx ./*.module.css "$dest/"
  pi-roam plugin check "$dest"
)
```

To load the plugin, enter the folder's absolute path in **Settings → This Pi → Plugins → Add and update → Add plugin**. Alternatively, run `pi-roam plugin install "$HOME/.local/share/pi/rib-plugins/codex-usage"` inside the container. Either action runs the plugin in this Pi. Switch off **Codex usage** in **Plugins** to stop it.

Open an OpenAI Codex conversation as the owner. Compare the percentages and reset times with the usage page for the same account. Switch to another provider and check that the meter disappears.

## Develop and test

`web.tsx` contributes the footer with `composerPart` and uses Roam's `Popover` for the details. `web.module.css` styles both with Roam's theme tokens. `own.ts` defines the request and response shared with `server.ts`, which checks access. `usage.ts` handles the ChatGPT request and `display.ts` formats the result.

In the RIB container, from this directory, pass the installed release directory to the check script:

```sh
./check.sh /opt/pi/install/pi-roam/202612211633
```

The script installs development tools from npm in a temporary directory and copies Roam's installed packages there. It runs TypeScript, Biome, Roam's plugin checker, server tests and a simulated page test. These use a disposable Roam server, synthetic credentials and simulated usage responses. They don't install the plugin in your Pi or check the live endpoint or browser layout.
