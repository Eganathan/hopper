# Hopper

Short links on your own site, kept in your own Google Sheet. `yoursite/talk` goes to your slides.

Each copy is separate: your repository, your sheet, your script. Nothing is sent to the author.

## What visitors get

| Address | Result |
|---|---|
| `yoursite/code` | Goes straight to the page |
| `yoursite` | A box to type a code, and your public links |
| `yoursite/admin` | Sends you to your admin page, which only your Google account can open |

A link is listed on the home page only if you tick "Show on home page". A short link is not private: anyone who guesses the code can follow it.

## How it is protected

The one script is deployed twice:

| Deployment | Who has access | What it can do |
|---|---|---|
| Public | Anyone | Read: open a code, list the public links |
| Admin | Only myself | Add, edit and delete |

- There is no Hopper password. Google signs you in, with your account's two-step sign-in. **Turn that on.**
- The public address accepts no changes at all.
- Before every change the script also checks that the caller is its owner, so choosing the wrong *Who has access* cannot open it up. That check relies on *Execute as* being **yourself** on both deployments. Keep the sheet private as well.
- The `audit` tab of your sheet records every change (the last 500).

What it cannot do: stop someone guessing codes, or sending many requests until Google's daily limit is reached.

## Speed

Google can take a few seconds to answer. A device saves what it has seen: the home page shows the saved public list at once and updates it, and a link opened or listed in the last hour opens without waiting. After you edit a link, a device that saw it may use the old address for up to an hour.

## Set up your own

It takes about fifteen minutes, once. You need a GitHub account and a Google account.

### 1. Your copy of the code

On GitHub, press **Use this template** (or fork it). On a fork, open the **Actions** tab and enable workflows: GitHub turns them off for forks.

### 2. The sheet and script

1. Make an empty Google Sheet. Open **Extensions → Apps Script**.
2. Replace everything in `Code.gs` with [`script/Code.gs`](script/Code.gs).
3. Press **+ → HTML**, name it `Admin`, and replace everything in it with [`script/Admin.html`](script/Admin.html). Save both.
4. In **Project Settings → Script properties**, add `SITE_URL` with the address your links will have, for example `https://go.example.com/`.

### 3. Two deployments

Both are **Deploy → New deployment**, gear → **Web app**, with **Execute as: Me**.

| | Who has access | What you copy |
|---|---|---|
| First | **Only myself** | your admin address |
| Second | **Anyone** | your public address |

Google warns that the app is unverified, because it is your own script and Google has not reviewed it. Choose **Advanced → Go to (your project)** to allow it.

**Check "Execute as" says Me, not "User accessing the web app".** The owner check depends on it.

Open the admin address. You should see "Your links".

### 4. Publish

1. In your repository, open **Settings → Secrets and variables → Actions → Variables**. Add `SCRIPT_URL` (public address) and `ADMIN_URL` (admin address).
2. Open **Settings → Pages** and set *Source* to **GitHub Actions**. Add your own domain there if you have one.
3. Open **Actions → Publish → Run workflow**.

### Later

To change the script, paste the new files, then **Deploy → Manage deployments → pencil → New version** on **both** deployments. A *new* deployment would get a different address.

### If something goes wrong

| You see | Do this |
|---|---|
| "Not set up yet" on your site | Add the variables, then run **Publish** again |
| Google "unable to open the file" on the admin address | Several Google accounts are signed in. Use a browser profile with only yours |
| `owner-only` on the admin address | Sign in with the account that owns the sheet, and check **Execute as: Me** |
| "Rhino runtime is deprecated" | The deployment holds an old version. Make a **New deployment** and update the variable |
| An old address still opens after an edit | Your device saved it for up to an hour. Add `?fresh` to the short link |

## Make it yours

To name yourself in the footer, add the `OWNER_NAME` variable, and `HOME_URL` for where the name links to.

Colours are at the top of `site/style.css`, once for light and once for dark (`:root[data-theme=dark]`). To keep your look apart from the code, put it in a stylesheet of its own and add its address as the `THEME_URL` variable: publishing adds it after the plain one.

The **QR** button in the admin page opens [tools.eknath.dev](https://tools.eknath.dev/tools/barcode/) with your short link after the `#`, which browsers do not send to a server. Change `QR` in `script/Admin.html` to use another.

## Try it on your machine

You need Node 20 or newer. Google is imitated, running the same files.

```sh
node dev.mjs
```

## Tests

```sh
node --test tests/*.test.mjs
```

## Extra: two-step codes for other projects

`extras/TwoStep.gs` checks authenticator app codes in any Google Apps Script project. Hopper does not use it. Add the file, run `setUpTwoStep` once, then call `twoStepCheck(code)`. It does not limit attempts; your code must.
