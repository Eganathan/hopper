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

## Make it yours

Colours and fonts are at the top of `site/style.css`.

## How it is protected

- Signing in takes your password **and a 6-digit code** from an authenticator app.
- It gives the browser a temporary pass: 12 hours, or 7 days if you ask to stay signed in. The password is never stored in the browser.
- A device that gets the password or code wrong must wait from the 5th time (30 seconds, doubling); at the 10th it is blocked for a day.
- The right password with wrong codes, 5 times, means someone knows your password: all sign-ins stop for a day. Changing `PASSWORD` unlocks at once and signs everyone out.
- So someone without your password cannot lock you out.
- The `audit` tab of your sheet records sign-ins and failures (the last 500).

What it cannot do:

- **Block an IP address.** Google does not tell the script who is calling. The "device" and "browser" in the audit are what the browser says, and can be faked.
- **Stop slow password guessing** by someone who keeps inventing new devices. Use a long random password; the code still stands behind it.
- **Stop code guessing or heavy traffic.** Do not treat a short link as private.

Turn on two-step sign-in for your Google and GitHub accounts too. Whoever controls either one controls your links.

## Reusing the two-step sign-in

`script/TwoStep.gs` works in any Google Apps Script project. Add the file, run `setUpTwoStep` once, then call `twoStepCheck(code)`. It does not limit attempts; your code must.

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
2. Make an empty Google Sheet. Open **Extensions → Apps Script**, replace the code with `script/Code.gs`. Press **+ → Script**, name it `TwoStep`, paste `script/TwoStep.gs`, and save.
3. In **Project Settings → Script properties**, add `PASSWORD` with a value of 12 characters or more.
4. Choose `setUpTwoStep` in the toolbar and press **Run**. The log shows a key: in your authenticator app choose **Enter a setup key** and type it.
5. Press **Deploy → New deployment → Web app**. Set *Execute as* to yourself and *Who has access* to **Anyone**. Google warns that the app is unverified: it is your own script.
6. Copy the web app address.
7. In your repository, open **Settings → Secrets and variables → Actions → Variables** and add `SCRIPT_URL` with that address.
8. Open **Settings → Pages** and set *Source* to **GitHub Actions**. Add your own domain there if you have one.
9. Open **Actions → Publish → Run workflow**.

After changing `Code.gs`, use **Deploy → Manage deployments → Edit → New version** so the address stays the same.

## Tests

```sh
node --test tests/*.test.mjs
```
