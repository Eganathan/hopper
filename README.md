# goto

Short links on your own site, kept in your own Google Sheet. `yoursite/talk` goes to your slides.

Each copy is separate: your repository, your sheet, your script, your password. Nothing is sent to the author.

## What visitors get

| Address | Result |
|---|---|
| `yoursite/code` | Goes straight to the page |
| `yoursite` | A box to type a code, and your public links |
| `yoursite/admin` | Add, edit and delete links, protected by your password |

A link is listed on the home page only if you tick "Show on home page". A short link is not private: anyone who guesses the code can follow it.

## Try it on your machine

You need Node 20 or newer. Google is imitated, running the same script file.

```sh
node dev.mjs
```

To try your real sheet before publishing, give it your script's address:

```sh
SCRIPT_URL=https://script.google.com/macros/s/.../exec node dev.mjs
```

## Set up your own

Follow these steps once.

1. On GitHub, press **Use this template**, or fork this repository.
2. Make an empty Google Sheet. Open **Extensions → Apps Script**, replace the code with `script/Code.gs`, and save.
3. In **Project Settings → Script properties**, add `PASSWORD` with a value of 12 characters or more.
4. Press **Deploy → New deployment → Web app**. Set *Execute as* to yourself and *Who has access* to **Anyone**. Google warns that the app is unverified: it is your own script.
5. Copy the web app address.
6. In your repository, open **Settings → Secrets and variables → Actions → Variables** and add `SCRIPT_URL` with that address.
7. Open **Settings → Pages** and set *Source* to **GitHub Actions**. Add your own domain there if you have one.
8. Open **Actions → Publish → Run workflow**.

After changing `Code.gs`, use **Deploy → Manage deployments → Edit → New version** so the address stays the same.

## Tests

```sh
node --test tests/script.test.mjs
```
