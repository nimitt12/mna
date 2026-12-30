// Builds the whole site into public/ from src/ (templates) and content/ (text and data).
// Run `node scripts/build-pages.mjs` after any change. Also runs on `firebase deploy` and on Vercel.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PUBLIC = `${ROOT}public/`;
const read = (path) => readFileSync(`${ROOT}${path}`, 'utf8');
const json = (path) => JSON.parse(read(path));

const site = json('content/site.json');
const services = json('content/services.json');
const guides = json('content/guides.json');
// Unlisted guides keep their page but are left out of the guide lists
const listedGuides = guides.filter((g) => !g.unlisted);
const faq = json('content/faq.json');
const { categories, rules } = json('content/deadlines.json');
const layout = read('src/layout.html');
const home = read('src/home.html');
const dueDates = read('src/due-dates.html');
const nextDate = read('src/next-date.html');

const DUE_DATES = '/services/taxation/#due-dates';
const COUNTRIES = ['India', 'United Arab Emirates', 'United States', 'Canada'];

// The live address: site.json first, then whatever domain Vercel is deploying to
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const ORIGIN = (site.url || (vercel ? `https://${vercel}` : 'http://localhost:8080')).replace(/\/$/, '');
const TODAY = new Date().toISOString().slice(0, 10);
const VERSION = createHash('md5').update(read('public/assets/css/main.css') + read('public/assets/js/main.js')).digest('hex').slice(0, 8);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
// JSON inside <script> must not be able to close the tag
const inlineJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c');
const arrow = '<svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg>';
const digits = (s) => s.replace(/\D/g, '');

function fill(template, values) {
    return template.replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
        if (!(key in values)) throw new Error(`No value for {{${key}}}`);
        return values[key];
    });
}

/* ---------------------------------------------------------------- shared */

const nav = [
    ['services', 'Services'],
    ['due-dates', 'Due dates'],
    ['tax-calculator', 'Tax calculator'],
    ['about', 'About'],
    ['guides', 'Guides'],
    ['faq', 'Questions'],
    ['contact', 'Contact']
];

// The due date calendar lives on the Taxation page; every other item has a page of its own
const navHref = (slug) => (slug === 'due-dates' ? DUE_DATES : `/${slug}/`);
const navItem = (current) => ([slug, label]) =>
    `<a href="${navHref(slug)}" data-scroll="${slug}"${current === slug ? ' aria-current="page"' : ''}>${label}</a>`;

const phoneLink = site.phone && `<a href="tel:+${digits(site.phone)}">${esc(site.phone)}</a>`;
const mailLink = site.email && `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`;
const waLink = site.whatsapp && `<a href="https://wa.me/${digits(site.whatsapp)}" target="_blank" rel="noopener">${esc(site.whatsapp)}</a>`;
const addressHtml = site.address && (site.mapUrl
    ? `<a href="${esc(site.mapUrl)}" target="_blank" rel="noopener">${esc(site.address)}</a>`
    : esc(site.address));
const socials = Object.entries(site.socials).filter(([, url]) => url);
const reachable = Boolean(site.email || site.whatsapp);

const contactDetails = [
    ['Phone', phoneLink], ['WhatsApp', waLink], ['Email', mailLink], ['Office', addressHtml], ['Hours', site.hours && esc(site.hours)]
].filter(([, value]) => value);

const deadlineData = inlineJson({ categories, rules: rules.map(({ when, ...rule }) => rule) });

const blocks = {
    'site.name': esc(site.name),
    // Keeps "M & A" on one line in running text
    'site.nameText': esc(site.name).replace('M &amp; A', 'M&nbsp;&amp;&nbsp;A'),
    'site.tagline': esc(site.tagline),
    servicesList: services.map((s, i) => `
                        <li><a href="/services/${s.slug}/" class="service" data-sheet="${i}">
                            <span class="service__name">${esc(s.name)}</span>
                            ${arrow}
                        </a></li>`).join(''),
    servicesSheets: services.map((s, i) => `
                        <div class="leaf${i ? '' : ' is-on'}">
                            <p class="leaf__title">${esc(s.name)}</p>
                            <ul>${s.panel.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>
                        </div>`).join(''),
    guidesList: listedGuides.map((g) => `
                    <a class="guide" href="/guides/${g.slug}/">
                        <h3>${esc(g.title)}</h3>
                        <p>${esc(g.summary)}</p>
                        <span class="guide__more">Read the guide ${arrow}</span>
                    </a>`).join(''),
    faqList: faq.map(([q, a]) => `
                    <details name="faq">
                        <summary>${esc(q)}<svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg></summary>
                        <p>${a}</p>
                    </details>`).join(''),
    contactDetails: contactDetails.length
        ? contactDetails.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')
        : '<div><dt>Phone, email and office</dt><dd>These will be listed here soon.</dd></div>',
    countryOptions: ['India', 'UAE', 'USA', 'Canada', 'Other'].map((name) => `<option>${name}</option>`).join(''),
    serviceOptions: [...services.map((s) => s.name), 'Other'].map((name) => `<option>${esc(name)}</option>`).join(''),
    formActions: [
        site.whatsapp && `<button type="submit" class="btn btn--green" data-via="whatsapp" data-to="${digits(site.whatsapp)}">Send on WhatsApp</button>`,
        site.email && `<button type="submit" class="btn ${site.whatsapp ? 'btn--ink-line' : 'btn--green'}" data-via="email" data-to="${esc(site.email)}">Send by email</button>`,
        !reachable && '<button type="submit" class="btn btn--green" data-via="copy">Copy my message</button>'
    ].filter(Boolean).join(''),
    formNote: reachable
        ? 'Opens your own app with the message filled in. This website does not store it.'
        : 'Online enquiries open soon. For now this copies your message, so you can send it to us yourself.'
};

const homeMain = fill(home, blocks);

function section(id) {
    const at = homeMain.indexOf(`id="${id}"`);
    const start = homeMain.lastIndexOf('        <section', at);
    const end = homeMain.indexOf('</section>', at) + '</section>'.length;
    if (at < 0 || start < 0) throw new Error(`Section #${id} not found`);
    return homeMain.slice(start, end);
}

/* ------------------------------------------------------------ structured data */

const ORG = `${ORIGIN}/#firm`;
const countries = (names) => names.map((name) => ({ '@type': 'Country', name }));
const firm = {
    '@type': 'AccountingService',
    '@id': ORG,
    name: site.name,
    ...(site.alternateName && { alternateName: site.alternateName }),
    url: `${ORIGIN}/`,
    description: site.description,
    logo: `${ORIGIN}/img/icon-512.png`,
    image: `${ORIGIN}/img/og-image.png`,
    areaServed: countries(COUNTRIES),
    knowsAbout: services.map((s) => s.name),
    ...(site.phone && { telephone: site.phone }),
    ...(site.email && { email: site.email }),
    ...(site.address && { address: site.address }),
    ...(socials.length && { sameAs: socials.map(([, url]) => url) })
};

function jsonLd(page, url) {
    const graph = [
        firm,
        { '@type': 'WebSite', '@id': `${ORIGIN}/#website`, url: `${ORIGIN}/`, name: site.name, inLanguage: 'en-IN', publisher: { '@id': ORG } },
        { '@type': page.type || 'WebPage', '@id': `${url}#webpage`, url, name: page.title, description: page.description, isPartOf: { '@id': `${ORIGIN}/#website` }, about: { '@id': ORG }, inLanguage: 'en-IN' }
    ];
    if (page.crumbs) {
        graph.push({
            '@type': 'BreadcrumbList',
            itemListElement: [['Home', '/'], ...page.crumbs, [page.crumb, page.path]].map(([name, path], i) => ({
                '@type': 'ListItem', position: i + 1, name, item: `${ORIGIN}${path}`
            }))
        });
    }
    if (page.schema) graph.push(page.schema);
    return inlineJson({ '@context': 'https://schema.org', '@graph': graph });
}

/* ------------------------------------------------------------------ pages */

const built = [];

function write(page, main) {
    const url = `${ORIGIN}${page.path}`;
    const current = page.path.split('/')[1];
    const link = (href, label) => `<li><a href="${href}">${esc(label)}</a></li>`;
    const html = fill(layout, {
        ...blocks,
        title: esc(page.title),
        description: esc(page.description),
        robots: page.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large',
        ogType: page.ogType || 'website',
        url,
        origin: ORIGIN,
        version: VERSION,
        year: TODAY.slice(0, 4),
        jsonLd: jsonLd(page, url),
        navLinks: nav.slice(0, 5).map(navItem(current)).join('\n            '),
        menuLinks: nav.map(navItem(current)).join('\n            '),
        menuContact: phoneLink || mailLink ? `<p class="menu__contact">${[phoneLink, mailLink].filter(Boolean).join('')}</p>` : '',
        footerServices: services.map((s) => link(`/services/${s.slug}/`, s.name)).join(''),
        footerSite: [...nav.map(([slug, label]) => link(navHref(slug), label)), link('/privacy/', 'Privacy')].join(''),
        footerContact: [phoneLink, mailLink, addressHtml].filter(Boolean).map((v) => `<li>${v}</li>`).join('')
            + socials.map(([name, href]) => `<li><a href="${esc(href)}" target="_blank" rel="me noopener">${esc(name)}</a></li>`).join('')
            + link('/contact/', 'Send a message'),
        deadlines: deadlineData,
        navClass: page.path === '/' ? '' : ' nav--on-navy',
        main
    });
    const file = page.file || `${page.path.slice(1)}index.html`;
    mkdirSync(dirname(`${PUBLIC}${file}`), { recursive: true });
    writeFileSync(`${PUBLIC}${file}`, html);
    if (!page.noindex) built.push(page.path);
    console.log(`✓ ${file}`);
}

const hero = (page) => `        <header class="page-hero cloth${page.aside ? ' page-hero--aside' : ''}">
            <div class="container">${page.crumbs ? `
                <nav aria-label="Breadcrumb">
                    <ol class="crumbs">
                        ${[['Home', '/'], ...page.crumbs].map(([name, path]) => `<li><a href="${path}">${esc(name)}</a></li>`).join('')}
                        <li><span aria-current="page">${esc(page.crumb)}</span></li>
                    </ol>
                </nav>` : ''}
                <h1>${esc(page.heading)}</h1>
                <p class="page-hero__lede">${esc(page.lede)}</p>${page.aside ? `
                ${page.aside.trim()}` : ''}
            </div>
            <div class="stitch" aria-hidden="true"></div>
        </header>`;

const wrap = (page, body) => `    <main id="main" class="page">\n${hero(page)}\n${body}\n    </main>`;

const cta = `        <section class="ask"><div class="container">
            <p>Have a question, or a deadline coming up?</p>
            <a href="/contact/" class="btn btn--green">Talk to us</a>
        </div></section>`;

// Home
write({
    path: '/',
    file: 'index.html',
    title: `${site.name} | Tax and Management Consultancy`,
    description: site.description
}, homeMain);

// One page per homepage section, so search engines can index them separately
const sectionPages = [
    { slug: 'services', crumb: 'Services', type: 'CollectionPage', title: 'Services: tax, audit, compliance, accounting and advisory', description: `Taxation, audit, corporate compliances, accounting, payroll, advisory and funding support from ${site.name} in India, the UAE, the US and Canada.`, heading: 'Areas of expertise', lede: 'Taxation, audit, compliance, accounting and advisory, from one team.' },
    { slug: 'tax-calculator', crumb: 'Tax calculator', title: 'Old vs new tax regime calculator, 2026-27', description: 'Compare income tax in India under the old and new regimes for tax year 2026-27, with rebate, marginal relief, surcharge and cess worked out.', heading: 'Tax calculator', lede: 'Compare both Indian tax regimes with your own figures, including rebate, marginal relief, surcharge and cess.' },
    { slug: 'about', crumb: 'About', type: 'AboutPage', title: 'About us', description: `${site.name} is a tax and management consultancy with 15 years of experience and active operations in India, the UAE and the US.`, heading: `About ${site.name}`, lede: 'Tax and management consultancy with 15 years of experience and active operations in India, the UAE and the US.' },
    { slug: 'guides', crumb: 'Guides', type: 'CollectionPage', title: 'Insights and Guides', description: 'Practical guidance on choosing a business structure, picking a tax regime in India, and keeping monthly accounts.', heading: 'Insights and Guides', lede: 'Practical guidance to help you make informed tax, accounting and business decisions.' },
    { slug: 'faq', crumb: 'Questions', type: 'FAQPage', title: 'Common questions', description: `Common questions about working with ${site.name}: services, countries covered, how to get started and what to provide.`, heading: 'Questions', lede: 'What people usually ask before the work starts.' },
    { slug: 'contact', crumb: 'Contact', type: 'ContactPage', title: 'Contact', description: `Contact ${site.name} about taxation, audit, corporate compliances, accounting, payroll, advisory or funding.`, heading: 'Contact', lede: 'Call, message or email us, or use the form below.' }
];

for (const page of sectionPages) {
    const full = { ...page, path: `/${page.slug}/`, title: `${page.title} | ${site.name}`, crumbs: [] };
    let body = section(page.slug);
    // The page header already carries the title, so the section's own heading steps back
    if (['services', 'tax-calculator', 'guides'].includes(page.slug)) body = body.replace(/ {16}<div class="section__head">[\s\S]*?<\/div>\n/, '').replace('class="section ', 'class="section section--lead ');
    if (page.slug === 'faq') {
        full.type = 'WebPage';
        full.schema = { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) };
    }
    if (page.slug !== 'contact') body += `\n${cta}`;
    write(full, wrap(full, body));
}

// Services
const ledgerRow = ({ name, text, links = [] }) => `
                        <div><dt>${esc(name)}</dt><dd>${esc(text)}${links.length ? `<span class="ledger__links">${links.map(([label, href]) => `<a href="${href}"${href.startsWith('#') ? ` data-scroll="${href.slice(1)}"` : ''}>${esc(label)}</a>`).join('')}</span>` : ''}</dd></div>`;

services.forEach((s, i) => {
    const next = services[(i + 1) % services.length];
    const guide = guides.find((g) => g.slug === s.guide);
    if (!guide) throw new Error(`Unknown guide "${s.guide}" on service ${s.slug}`);
    const page = {
        path: `/services/${s.slug}/`, title: `${s.title} | ${site.name}`, description: `${s.lede.split('. ')[0].replace(/\.$/, '')}.`,
        crumb: s.name, crumbs: [['Services', '/services/']], heading: s.title, lede: s.lede,
        schema: { '@type': 'Service', name: s.title, serviceType: s.name, description: s.lede, provider: { '@id': ORG }, areaServed: countries(s.areas || COUNTRIES) },
        aside: s.calendar && nextDate
    };
    const dates = rules.filter((r) => s.cats.includes(r.cat) && r.when && (s.cats.length === 1 || r.main || r.cat === s.cats[0]));
    write(page, wrap(page, `        <section class="section detail">
            <div class="container">${s.groups.map((group) => `
                <div class="scope">
                    <h2>${esc(group.title)}</h2>
                    <dl class="ledger">${group.items.map(ledgerRow).join('')}
                    </dl>
                </div>`).join('')}
            </div>
        </section>${s.calendar ? `\n${dueDates.trimEnd()}` : ''}${dates.length ? `
        <section class="section when">
            <div class="container">
                <h2>Dates that apply in India</h2>
                <ul class="when__list">${dates.map((r) => `
                    <li><span class="when__date">${esc(r.when)}</span><span class="when__what"><strong>${esc(r.title)}</strong> ${esc(r.note)}</span></li>`).join('')}
                </ul>
                <p class="fineprint">Standard statutory dates, last reviewed in December 2026. Extensions are common. <a href="${DUE_DATES}">See the full calendar</a>.</p>
            </div>
        </section>` : ''}
        <nav class="onward" aria-label="More">
            <div class="container onward__grid">
                <a href="/guides/${guide.slug}/"><span>Related guide</span><strong>${esc(guide.title)}</strong></a>
                <a href="/services/${next.slug}/"><span>Next service</span><strong>${esc(next.name)}</strong></a>
            </div>
        </nav>
${cta}`));
});

// Guides
const longDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
for (const g of guides) {
    const service = services.find((s) => s.slug === g.service);
    const page = {
        path: `/guides/${g.slug}/`, title: `${g.title} | ${site.name}`, description: g.summary, ogType: 'article',
        crumb: g.title, crumbs: [['Guides', '/guides/']], heading: g.title, lede: g.summary,
        schema: { '@type': 'Article', headline: g.title, description: g.summary, datePublished: g.date, dateModified: g.date, author: { '@id': ORG }, publisher: { '@id': ORG }, image: `${ORIGIN}/img/og-image.png` }
    };
    const more = listedGuides.filter((other) => other !== g).slice(0, 2);
    write(page, wrap(page, `        <article class="section prose">
            <div class="container">
                ${read(`content/guides/${g.slug}.html`).trim()}
                <p class="fineprint">Reviewed on ${longDate(g.date)}. General information, not advice on your case. Need help with this? See <a href="/services/${service.slug}/">${esc(service.name)}</a>.</p>
            </div>
        </article>
        <nav class="onward" aria-label="More guides">
            <div class="container onward__grid">${more.map((m) => `
                <a href="/guides/${m.slug}/"><span>Read next</span><strong>${esc(m.title)}</strong></a>`).join('')}
            </div>
        </nav>
${cta}`));
}

// Legal pages
for (const [slug, crumb, lede] of [
    ['disclaimer', 'Disclaimer', 'How to use the information on this website.'],
    ['privacy', 'Privacy', 'What this website does with your information. In short: very little.']
]) {
    const page = { path: `/${slug}/`, title: `${crumb} | ${site.name}`, description: lede, crumb, crumbs: [], heading: crumb, lede };
    write(page, wrap(page, `        <article class="section prose"><div class="container">\n${fill(read(`src/${slug}.html`), blocks)}</div></article>`));
}

// 404
const missing = { path: '/404/', file: '404.html', noindex: true, title: `Page not found | ${site.name}`, description: 'This page does not exist.', heading: 'No entry on this page', lede: 'The address may be mistyped, or the page may have moved.' };
write(missing, wrap(missing, `        <section class="section"><div class="container lost">
            <a href="/" class="btn btn--green">Go to the homepage</a>
            <a href="/services/" class="btn btn--ink-line">See services</a>
        </div></section>`));

/* ------------------------------------------------------- sitemap and friends */

writeFileSync(`${PUBLIC}sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${built.map((path) => `    <url><loc>${ORIGIN}${path}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}
</urlset>
`);
writeFileSync(`${PUBLIC}robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
writeFileSync(`${PUBLIC}site.webmanifest`, `${JSON.stringify({
    name: site.name, short_name: 'M & A', description: site.description, start_url: '/', display: 'standalone',
    background_color: '#ffffff', theme_color: '#1c395d',
    icons: [192, 512].map((n) => ({ src: `/img/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' }))
}, null, 4)}\n`);
writeFileSync(`${PUBLIC}llms.txt`, `# ${site.name}

> ${site.description}

## Services

${services.map((s) => `- [${s.name}](${ORIGIN}/services/${s.slug}/): ${s.lede}`).join('\n')}

## Tools and guides

- [Due dates](${ORIGIN}${DUE_DATES}): statutory calendar for GST, income tax, TDS, company law, PF and ESI
- [Tax calculator](${ORIGIN}/tax-calculator/): Indian old and new regime compared for 2026-27
${listedGuides.map((g) => `- [${g.title}](${ORIGIN}/guides/${g.slug}/): ${g.summary}`).join('\n')}
`);
console.log('✓ sitemap.xml, robots.txt, site.webmanifest, llms.txt');

const blank = ['url', 'phone', 'whatsapp', 'email', 'address', 'hours'].filter((key) => !site[key]);
if (blank.length) console.warn(`\n! Still blank in content/site.json: ${blank.join(', ')}`);
