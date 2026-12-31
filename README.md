# Codex usage

See how much of your Codex subscription you’ve used and when your allowance
resets, without leaving Pi Roam. The meter sits at the right end of the
conversation footer. It shows account usage, not the cost of this conversation.

You need to be a **Pi owner** using **OpenAI Codex** with its standard
saved sign-in (OAuth). The separate **OpenAI** provider, API keys and custom
provider configurations don’t work.

The meter checks your account automatically. It uses Roam’s saved sign-in to
ask ChatGPT for usage figures. It doesn’t send a prompt or make a model request.
See [what the server sends to ChatGPT](#what-the-server-sends) before you
[install the plugin](#install-from-github).

## Read the meter

1. Open a conversation that uses **OpenAI Codex**. Look for the OpenAI logo
   (or `C` if the logo is unavailable) after Roam’s conversation figures.
2. The meter shows the percentage **used**, not what’s left. For example,
   `5h 37% · W 2%` means you’ve used 37% of your five-hour allowance and 2%
   of your weekly allowance. ChatGPT may report just one window. The meter warns
   above 70% usage in any window and turns red above 90%.
3. Click or tap the meter to refresh it. For each window you’ll see the
   percentages used and free, the time left and the reset time on your local
   clock. Compare these with the ChatGPT usage page for the same account. Press
   **Escape** or click outside to close.

For example, `Resets in 76m` beside `2026-12-25 18:30` means the reported
reset is 76 minutes away, at 18:30 local time. **Reset due** means that time
has passed. It doesn’t confirm that your allowance has renewed.

## Missing or unexpected figures

- **No meter:** Check that you’re signed in as a Pi owner and that this
  conversation uses **OpenAI Codex**. Switching to another provider clears
  the reading. The meter also stays hidden until the first check finishes.
- **The meter shows `?`:** No reliable reading is available. That’s not zero
  usage. Reopen the meter to retry. Check the Codex sign-in and permissions.
  You need **Manage** permission on the provider, and the session’s agents
  need **Use**.
- **You changed accounts:** If you replace the login on the same provider,
  reopen the meter to refresh it. The previous account’s figures can stay on
  screen until the refresh finishes. A failed refresh replaces them with `?`.
  If you’re unsure which account you’re seeing, compare the figures with
  that account’s ChatGPT usage page.

### When the numbers change

The plugin checks usage when you open a conversation and every five minutes
while the tab is visible. When you return to a hidden tab, it checks again
if at least a minute has passed since the last attempt.

The countdown updates locally while the details are open. It shows days above
24 hours, hours above 90 minutes and otherwise whole minutes rounded up.
A change in the countdown doesn’t mean the server fetched new figures.

## What the server sends

The plugin asks Roam for the selected account’s current credential. It sends
the bearer token and ChatGPT account ID to
`https://chatgpt.com/backend-api/wham/usage` and refuses redirects. The plugin
stores no credentials and reads no terminal Pi files. Only window lengths,
percentages and reset times go to the browser.

Like [pi-codex-usage](https://github.com/7h145/pi-codex-usage/tree/132f558c0a401dcad5d91a74a63160aa6c5f912f)
(MIT), this plugin relies on an undocumented endpoint. OpenAI doesn’t support
this integration. The endpoint can change or stop working.

## Install from GitHub

Tested with Pi Roam 1.12.0. You need to be a Pi owner.
Review the source first: the plugin runs with access to your Pi’s data.

Open **Settings → This Pi → Plugins**. Under **Add and update**, choose
**Add plugin**. Paste this URL and confirm the installation:

`https://github.com/7h145/pi-roam-codex-usage`

Or run this command in a terminal on the machine running Roam. It targets
the Pi named `default` and asks you to confirm before installing:

```sh
pi-roam plugin install https://github.com/7h145/pi-roam-codex-usage
```

Roam downloads its own copy with Git. It checks the repository’s default
branch for updates but doesn’t install them automatically.

Open an [OpenAI Codex conversation](#read-the-meter) and look for the meter.
To disable the plugin, switch off **Codex usage** in **Plugins**.

## Install from a local folder

Use this method **instead of GitHub** if you want to manage the files yourself.
As a Pi owner, review the code before loading it. Roam watches the folder you
register, so keep it private and on persistent storage, separate from the
checkout where you edit code.

### 1. Prepare and check a private copy

Run this from the plugin’s source directory on the machine running Roam
(inside the container if you use one). You don’t need `npm install`.
The commands stop if the destination already exists. Otherwise they copy
the files and print the folder’s path if the check succeeds. **They don’t
load the plugin.**

```sh
(
  set -eu
  umask 077
  dest="$HOME/.local/share/pi/thias/codex-usage"
  mkdir -p "${dest%/*}"
  mkdir "$dest"
  cp plugin.json package.json tsconfig.json biome.json README.md LICENSE ./*.ts ./*.tsx ./*.module.css "$dest/"
  pi-roam plugin check "$dest"
  printf '%s\n' "$dest"
)
```

Roam 1.12.0 warns about missing npm package metadata, including the licence
field. The [MIT licence](LICENSE) is in the folder. Roam also notes that
`codex-usage` becomes `codex_usage` in tool names.

### 2. Load the plugin

With Pi Roam running, choose **one** method:

- In **Settings → This Pi → Plugins → Add and update → Add plugin**, enter
  the printed path and confirm.
- For the Pi named `default`, you can instead run this in a terminal on the
  same machine and confirm the installation:

```sh
pi-roam plugin install "$HOME/.local/share/pi/thias/codex-usage"
```

Open an [OpenAI Codex conversation](#read-the-meter) and look for the meter.

## Develop and test

The plugin runs on Roam 1.12.0, but the full `check.sh` suite targets the
1.10.0 SDK. Roam 1.12.0 doesn’t export `v1/testing/page`, so the simulated
footer test won’t compile with that SDK.

To run the usage, provider and server tests with Node.js 26.15.1 or later,
run this from the source directory. It installs the 1.12.0 SDK **outside**
the plugin in a temporary directory, tests a copy and removes both on exit.

```sh
(
  set -eu
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"' EXIT
  npm install --prefix "$work" --ignore-scripts @earendil-works/pi-roam@1.12.0
  mkdir -p "$work/plugins/codex-usage"
  cp -R ./*.ts ./*.tsx ./*.module.css ./*.json README.md LICENSE test "$work/plugins/codex-usage/"
  cd "$work/plugins/codex-usage"
  npm test
)
```

These tests use synthetic credentials, simulated usage responses and a
disposable Roam server. They don’t install the plugin in your Pi or check the
live ChatGPT endpoint or browser layout.

If you have a **1.10.0 release directory**, `./check.sh /path/to/that/release`
also runs TypeScript, Biome, Roam’s plugin checker and the simulated page test.
It copies the release’s installed packages and installs development tools from
npm in a temporary directory.

### Where to change things

- `web.tsx` adds the footer button and popover. `web.module.css` styles both
  with Roam’s theme tokens. `display.ts` formats the readings and reset times.
- `own.ts` defines the request and response. `server.ts` checks access before
  `usage.ts` contacts ChatGPT.
