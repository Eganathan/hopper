# goto

Short links on your own site, kept in your own Google Sheet. `yoursite/talk` goes to your slides.

Each copy is separate: your repository, your sheet, your script, your password. Nothing is sent to the author.

## What visitors get

| Address | Result |
|---|---|
| `yoursite/code` | Goes straight to the page |
| `yoursite` | A box to type a code, and your public links |
| `yoursite/admin` | Sign in with your password, then add, edit and delete links |

A link is listed on the home page only if you tick "Show on home page". A short link is not private: anyone who guesses the code can follow it.

## Speed

Google can take a few seconds to answer. A device saves what it has seen: the home page shows the saved public list at once and updates it, and a link opened or listed in the last hour opens without waiting. So after you edit a link, a device that saw it may use the old address for up to an hour.

## How it is protected

- Signing in gives the browser a temporary pass: 12 hours, or 7 days if you ask to stay signed in. The password is never stored in the browser.
- Wrong passwords on a device: from the 5th it must wait 30 seconds, doubling each time; at the 10th it is blocked for a day.
- Fifteen wrong passwords in all lock every sign-in for a day. Whoever is already signed in stays in. Changing the `PASSWORD` property unlocks at once and signs everyone out.
- The `audit` tab of your sheet records sign-ins and wrong passwords (the last 500). After you sign in, the page says if there were wrong ones.

What it cannot do:

- **Block an IP address.** Google does not tell the script who is calling. The "device" and "browser" in the audit are what the browser says, and can be faked.
- **Stop someone locking you out of signing in** by guessing on purpose. Your links keep working, and you can edit the sheet or change the password.
- **Stop code guessing or heavy traffic.** Do not treat a short link as private.

Do these as well: use a long password you use nowhere else, and turn on two-step sign-in for your Google and GitHub accounts. Whoever controls either one controls your links.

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
