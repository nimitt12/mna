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
const faq = json('content/faq.json');
const { categories, rules } = json('content/deadlines.json');
const layout = read('src/layout.html');
const home = read('src/home.html');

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

const navItem = (current, cls = '') => ([slug, label]) =>
    `<a href="/${slug}/" data-scroll="${slug}"${cls}${current === slug ? ' aria-current="page"' : ''}>${label}</a>`;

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
    'site.tagline': esc(site.tagline),
    servicesList: services.map((s, i) => `
                        <li><a href="/services/${s.slug}/" class="service" data-sheet="${i}">
                            <span class="service__name">${esc(s.name)}</span>
                            <span class="service__sum">${esc(s.summary)}</span>
                            ${arrow}
                        </a></li>`).join(''),
    servicesSheets: services.map((s, i) => `
                        <div class="leaf${i ? '' : ' is-on'}">
                            <p class="leaf__title">${esc(s.name)}</p>
                            <ul>${s.work.map(([name]) => `<li>${esc(name)}</li>`).join('')}</ul>
                            <p class="leaf__ready"><span>Keep ready</span>${s.ready.slice(0, 3).map((r) => esc(r.split(/[:,(]/)[0].trim())).join(' / ')}</p>
                        </div>`).join(''),
    guidesList: guides.map((g) => `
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
    serviceOptions: [...services.map((s) => s.name), 'Something else'].map((name) => `<option>${esc(name)}</option>`).join(''),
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
const firm = {
    '@type': ['LegalService', 'AccountingService'],
    '@id': ORG,
    name: site.name,
    ...(site.alternateName && { alternateName: site.alternateName }),
    url: `${ORIGIN}/`,
    description: site.description,
    logo: `${ORIGIN}/img/icon-512.png`,
    image: `${ORIGIN}/img/og-image.png`,
    areaServed: { '@type': 'Country', name: 'India' },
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
        footerSite: [...nav.map(([slug, label]) => link(`/${slug}/`, label)), link('/privacy/', 'Privacy')].join(''),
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

const hero = (page) => `        <header class="page-hero cloth">
            <div class="container">${page.crumbs ? `
                <nav aria-label="Breadcrumb">
                    <ol class="crumbs">
                        ${[['Home', '/'], ...page.crumbs].map(([name, path]) => `<li><a href="${path}">${esc(name)}</a></li>`).join('')}
                        <li><span aria-current="page">${esc(page.crumb)}</span></li>
                    </ol>
                </nav>` : ''}
                <h1>${esc(page.heading)}</h1>
                <p class="page-hero__lede">${esc(page.lede)}</p>
            </div>
            <div class="stitch" aria-hidden="true"></div>
        </header>`;

const wrap = (page, body) => `    <main id="main" class="page">\n${hero(page)}\n${body}\n    </main>`;

const cta = `        <section class="ask"><div class="container">
            <p>Got a notice, a due date or a question?</p>
            <a href="/contact/" class="btn btn--green">Talk to us</a>
        </div></section>`;

// Home
write({
    path: '/',
    file: 'index.html',
    title: `${site.name} | Tax, accounts and legal services in India`,
    description: site.description
}, homeMain);

// One page per homepage section, so search engines can index them separately
const sectionPages = [
    { slug: 'services', crumb: 'Services', type: 'CollectionPage', title: 'Services: tax, GST, audit, registration and legal', description: `Income tax, GST, audit, company registration, ROC compliance, accounting, payroll, contracts and business advisory from ${site.name}.`, heading: 'Services', lede: 'Each page lists what the work includes, the papers to keep ready and the dates that apply.' },
    { slug: 'due-dates', crumb: 'Due dates', title: 'GST, income tax, TDS and ROC due dates', description: 'Month-by-month calendar of statutory due dates in India for GST, income tax, TDS, company law, PF and ESI. Filter it and add it to your calendar.', heading: 'Due dates', lede: 'A month-by-month calendar of the filings and payments most businesses and taxpayers in India deal with.' },
    { slug: 'tax-calculator', crumb: 'Tax calculator', title: 'Old vs new tax regime calculator, 2026-27', description: 'Compare income tax under the old and new regimes for tax year 2026-27, with rebate, marginal relief, surcharge and cess worked out.', heading: 'Tax calculator', lede: 'Compare both regimes with your own figures, including rebate, marginal relief, surcharge and cess.' },
    { slug: 'about', crumb: 'About', type: 'AboutPage', title: 'About the firm', description: `${site.name} is a law firm in India that handles chartered accountancy work alongside contracts, notices and disputes.`, heading: `About ${site.name}`, lede: 'A law firm in India for tax, accounts, registrations and the legal work around them.' },
    { slug: 'guides', crumb: 'Guides', type: 'CollectionPage', title: 'Guides to tax, GST and business registration', description: `Plain-language guides from ${site.name}: choosing a tax regime, picking a business structure, and when you need GST registration.`, heading: 'Guides', lede: 'Short, plain-language answers to the decisions that come before the paperwork.' },
    { slug: 'faq', crumb: 'Questions', type: 'FAQPage', title: 'Common questions', description: `Answers to common questions about missed due dates, tax and GST notices, regimes, registration and working with ${site.name}.`, heading: 'Questions', lede: 'What people usually ask before the work starts.' },
    { slug: 'contact', crumb: 'Contact', type: 'ContactPage', title: 'Contact', description: `Contact ${site.name} about income tax, GST, audit, company registration, accounting or legal work in India.`, heading: 'Contact', lede: 'Tell us what the work is and when it is due.' }
];

for (const page of sectionPages) {
    const full = { ...page, path: `/${page.slug}/`, title: `${page.title} | ${site.name}`, crumbs: [] };
    let body = section(page.slug);
    // The page header already carries the title, so the section's own heading steps back
    if (['services', 'due-dates', 'tax-calculator', 'guides'].includes(page.slug)) body = body.replace(/ {16}<div class="section__head">[\s\S]*?<\/div>\n/, '').replace('class="section ', 'class="section section--lead ');
    if (page.slug === 'faq') {
        full.type = 'WebPage';
        full.schema = { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) };
    }
    if (page.slug !== 'contact') body += `\n${cta}`;
    write(full, wrap(full, body));
}

// Services
services.forEach((s, i) => {
    const next = services[(i + 1) % services.length];
    const guide = guides.find((g) => g.slug === s.guide);
    if (!guide) throw new Error(`Unknown guide "${s.guide}" on service ${s.slug}`);
    const page = {
        path: `/services/${s.slug}/`, title: `${s.title} | ${site.name}`, description: `${s.lede.split('. ')[0].replace(/\.$/, '')}.`,
        crumb: s.name, crumbs: [['Services', '/services/']], heading: s.title, lede: s.lede,
        schema: { '@type': 'Service', name: s.title, serviceType: s.name, description: s.lede, provider: { '@id': ORG }, areaServed: { '@type': 'Country', name: 'India' } }
    };
    const dates = rules.filter((r) => s.cats.includes(r.cat) && r.when && (s.cats.length === 1 || r.main || r.cat === s.cats[0]));
    write(page, wrap(page, `        <section class="section detail">
            <div class="container detail__grid">
                <div>
                    <h2>What we do</h2>
                    <dl class="ledger">${s.work.map(([name, text]) => `
                        <div><dt>${esc(name)}</dt><dd>${esc(text)}</dd></div>`).join('')}
                    </dl>
                </div>
                <aside class="ready">
                    <h2>Papers to keep ready</h2>
                    <p>Tick off what you have. Don't wait for the full set before writing to us.</p>
                    <ul>${s.ready.map((item) => `
                        <li><label><input type="checkbox"><span class="ready__box"><svg class="icon" aria-hidden="true"><use href="#i-check"/></svg></span><span>${esc(item)}</span></label></li>`).join('')}
                    </ul>
                    <button type="button" class="btn btn--ink-line ready__copy">Copy this list</button>
                </aside>
            </div>
        </section>${dates.length ? `
        <section class="section when">
            <div class="container">
                <h2>Dates that apply</h2>
                <ul class="when__list">${dates.map((r) => `
                    <li><span class="when__date">${esc(r.when)}</span><span class="when__what"><strong>${esc(r.title)}</strong> ${esc(r.note)}</span></li>`).join('')}
                </ul>
                <p class="fineprint">Standard statutory dates, last reviewed in December 2026. Extensions are common. <a href="/due-dates/">See the full calendar</a>.</p>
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
    const more = guides.filter((other) => other !== g);
    write(page, wrap(page, `        <article class="section prose">
            <div class="container">
                ${read(`content/guides/${g.slug}.html`).trim()}
                <p class="fineprint">Reviewed on ${longDate(g.date)}. General information, not advice on your case. Need help with this? See <a href="/services/${service.slug}/">${esc(service.name.toLowerCase().replace('gst', 'GST'))}</a>.</p>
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

${services.map((s) => `- [${s.name}](${ORIGIN}/services/${s.slug}/): ${s.summary}`).join('\n')}

## Tools and guides

- [Due dates](${ORIGIN}/due-dates/): statutory calendar for GST, income tax, TDS, company law, PF and ESI
- [Tax calculator](${ORIGIN}/tax-calculator/): old and new regime compared for 2026-27
${guides.map((g) => `- [${g.title}](${ORIGIN}/guides/${g.slug}/): ${g.summary}`).join('\n')}
`);
console.log('✓ sitemap.xml, robots.txt, site.webmanifest, llms.txt');

const blank = ['url', 'phone', 'whatsapp', 'email', 'address', 'hours'].filter((key) => !site[key]);
if (blank.length) console.warn(`\n! Still blank in content/site.json: ${blank.join(', ')}`);
