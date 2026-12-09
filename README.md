# Hopper

Short links on your own site, kept in your own Google Sheet. `yoursite/talk` goes to your slides.

Each copy is separate: your repository, your sheet, your script, your password. Nothing is sent to the author.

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

Follow these steps once.

1. On GitHub, press **Use this template**, or fork this repository.
2. Make an empty Google Sheet and open **Extensions → Apps Script**.
3. Replace the code in `Code.gs` with `script/Code.gs`. Press **+ → HTML**, name it `Admin`, paste `script/Admin.html`, and save.
4. In **Project Settings → Script properties**, add `SITE_URL` with your site's address.
5. **Deploy → New deployment → Web app**: *Execute as* yourself, *Who has access* **Only myself**. Authorize it. This is your **admin address**.
6. **Deploy → New deployment → Web app**: *Execute as* yourself, *Who has access* **Anyone**. This is your **public address**.
7. In your repository, open **Settings → Secrets and variables → Actions → Variables**. Add `SCRIPT_URL` (public) and `ADMIN_URL` (admin).
8. Open **Settings → Pages** and set *Source* to **GitHub Actions**. Add your own domain there if you have one.
9. Open **Actions → Publish → Run workflow**.

After changing the script, use **Deploy → Manage deployments → pencil → New version** on both deployments, so their addresses stay the same.

If several Google accounts are signed in to one browser, Google may fail to open the admin address. Use a browser profile with only your own.

## Make it yours

Colours and fonts are at the top of `site/style.css`.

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
