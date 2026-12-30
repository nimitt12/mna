# M & A Consultancy

Source for the M & A Consultancy website. It is a static site in plain HTML, CSS and JavaScript, with no framework and no dependencies.

## Layout

```
content/
  site.json               phone, email, address, web address, social links
  services.json           the five services: text, home panel lines, related dates
  deadlines.json          statutory due dates, as repeating rules
  guides.json, guides/    guide titles, and their text as HTML
  faq.json                common questions
src/
  layout.html             head, header, menu and footer for every page
  home.html               homepage sections (also reused as separate pages)
  due-dates.html          the due date calendar, shown on the Taxation page
  next-date.html          the countdown stamp at the top of the Taxation page
  disclaimer.html, privacy.html
scripts/
  build-pages.mjs         builds everything into public/
public/
  assets/, img/           stylesheet, script and images (edit these directly)
  everything else         generated, don't edit by hand
```

## Preview

```bash
node scripts/build-pages.mjs
python3 -m http.server 8080 -d public
```

Then open <http://localhost:8080/>.

## Before going live

Fill in `content/site.json` and rebuild. Blank fields are left off the website, and the build lists what is still missing.

- `url`: the full address, such as `https://example.com`. Search engines and link previews need it.
- `phone`, `whatsapp`: with country code, such as `+91 98765 43210`.
- `whatsapp`, `email`: either one switches on the contact form's send button.

## Keeping tax information current

- **Due dates**: `content/deadlines.json`. `months` are the months the date falls in (1 is January), and `when` is the wording used on service pages.
- **Tax calculator**: `REGIMES` and `LIMITS` in `public/assets/js/main.js`. Also update the year in `src/home.html` and in `scripts/build-pages.mjs`.
- **Guides**: the slab tables and limits are written out in `content/guides/`.

Review all three after each Union Budget, then update the "last reviewed" month in `src/due-dates.html` and `scripts/build-pages.mjs`.

## Deploy

`vercel.json` and `firebase.json` are both set up to run the build and serve `public/`. Both also redirect the addresses of pages that have moved.
# mna
