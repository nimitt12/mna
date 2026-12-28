(() => {
    'use strict';

    const root = document.documentElement;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
    const el = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    };

    root.classList.add('is-ready');
    $$('.js-year').forEach((node) => { node.textContent = new Date().getFullYear(); });

    /* ------------------------------------------------------------------
       Toast and clipboard
       ------------------------------------------------------------------ */

    const toast = $('.toast');
    let toastTimer;
    function showToast(message) {
        toast.textContent = message;
        toast.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
    }

    async function copy(text, message) {
        try {
            await navigator.clipboard.writeText(text);
            showToast(message);
        } catch {
            window.prompt('Copy this text:', text);
        }
    }

    /* ------------------------------------------------------------------
       Header, menu, in-page links, thread that sews itself in
       ------------------------------------------------------------------ */

    const nav = $('.nav');
    const bar = $('.progress span');
    let ticking = false;
    const onScroll = () => {
        ticking = false;
        nav.classList.toggle('is-scrolled', window.scrollY > 24);
        const max = root.scrollHeight - window.innerHeight;
        bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    };
    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(onScroll);
    }, { passive: true });
    onScroll();

    const menu = $('.menu');
    const menuBtn = $('.nav__menu');
    function setMenu(open) {
        root.classList.toggle('menu-open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.textContent = open ? 'Close' : 'Menu';
        menu.inert = !open;
    }
    const menuIsOpen = () => root.classList.contains('menu-open');
    menuBtn.addEventListener('click', () => setMenu(!menuIsOpen()));
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !menuIsOpen()) return;
        setMenu(false);
        menuBtn.focus();
    });
    window.matchMedia('(min-width: 1061px)').addEventListener('change', () => setMenu(false));

    // Links to section pages scroll in place when that section is on this page
    document.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        const link = e.target.closest('a[data-scroll], a[href="#main"]');
        const target = link && document.getElementById(link.dataset.scroll || 'main');
        if (!target) return;
        e.preventDefault();
        setMenu(false);
        const top = link.dataset.scroll ? target.getBoundingClientRect().top + window.scrollY - (nav.offsetHeight - 2) : 0;
        window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
        target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        target.style.outline = 'none';
        history.replaceState(null, '', link.dataset.scroll ? `#${target.id}` : location.pathname);
    });

    if ('IntersectionObserver' in window) {
        const sew = new IntersectionObserver((entries) => entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('is-in');
            sew.unobserve(entry.target);
        }), { rootMargin: '0px 0px -5% 0px' });
        // clip-path hides the whole strip, so watch the box around it instead of the strip itself
        $$('.stitch').forEach((node) => {
            const rect = node.getBoundingClientRect();
            if (rect.top < window.innerHeight) requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('is-in')));
            else sew.observe(node);
        });
    } else {
        $$('.stitch').forEach((node) => node.classList.add('is-in'));
    }

    /* ------------------------------------------------------------------
       Due dates: rules from content/deadlines.json turned into real dates
       ------------------------------------------------------------------ */

    const { categories, rules } = JSON.parse($('#deadlines').textContent);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const DAY = 86400000;
    const daysUntil = (date) => Math.round((date - today) / DAY);
    const monthName = (date, style = 'long') => date.toLocaleDateString('en-IN', { month: style });
    const pad = (n) => String(n).padStart(2, '0');

    function periodLabel(rule, year, month) {
        if (rule.period === 'month') {
            const d = new Date(year, month - 1, 1);
            return `for ${monthName(d)} ${d.getFullYear()}`;
        }
        if (rule.period === 'quarter') {
            // The last quarter that had ended by the due date
            const end = new Date(year, Math.floor(month / 3) * 3 - 1, 1);
            const start = new Date(end.getFullYear(), end.getMonth() - 2, 1);
            return `for ${monthName(start)} to ${monthName(end)} ${end.getFullYear()}`;
        }
        if (rule.period === 'year') {
            // The last financial year (April to March) that had ended by the due date
            const from = (month >= 3 ? year : year - 1) - 1;
            return `for FY ${from}-${pad((from + 1) % 100)}`;
        }
        return '';
    }

    // month is 0-based here, 1-based in the rules
    function dueIn(year, month, cats) {
        return rules
            .filter((rule) => (rule.months === 'all' || rule.months.includes(month + 1)) && (!cats || cats.has(rule.cat)))
            .map((rule) => ({ ...rule, date: new Date(year, month, rule.day), label: periodLabel(rule, year, month) }))
            .sort((a, b) => a.date - b.date || Number(Boolean(b.main)) - Number(Boolean(a.main)));
    }

    const num = $('.js-next-days');
    if (num) {
        const next = [0, 1]
            .flatMap((offset) => {
                const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
                return dueIn(d.getFullYear(), d.getMonth());
            })
            .find((item) => item.date >= today);
        const left = daysUntil(next.date);
        num.textContent = left;
        $('.js-next-unit').textContent = left === 0 ? 'due today' : left === 1 ? 'day left' : 'days left';
        $('.js-next-title').textContent = next.title;
        $('.js-next-date').textContent = next.date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    }

    const list = $('.dates__list');
    if (list) {
        const cal = $('.dates__cal');
        const heading = $('.dates__month');
        const filters = $('.dates__filters');
        const icsBtn = $('.dates__ics');
        const active = new Set(Object.keys(categories));
        let view = new Date(today.getFullYear(), today.getMonth(), 1);

        const allOn = () => active.size === Object.keys(categories).length;

        const groupByDay = (items) => items.reduce((map, item) => map.set(item.day, [...(map.get(item.day) || []), item]), new Map());

        function dueRow(group) {
            const left = daysUntil(group[0].date);
            const row = el('li', `due${left < 0 ? ' is-past' : ''}`);
            const when = el('div');
            when.append(
                el('div', 'due__day', group[0].day),
                el('div', 'due__left', left < 0 ? 'passed' : left === 0 ? 'today' : left === 1 ? 'tomorrow' : left < 60 ? `${left} days` : monthName(group[0].date, 'short'))
            );
            const what = el('div');
            group.forEach((item) => {
                const entry = el('div', 'due__item');
                entry.append(el('p', 'due__title', [item.title, item.label].filter(Boolean).join(' ')));
                const meta = el('p', 'due__meta');
                meta.append(el('span', 'due__cat', categories[item.cat]), ` · ${item.note}`);
                entry.append(meta);
                what.append(entry);
            });
            row.append(when, what);
            return row;
        }

        function render() {
            const year = view.getFullYear();
            const month = view.getMonth();
            const items = dueIn(year, month, active);
            const byDay = groupByDay(items);

            heading.textContent = `${monthName(view)} ${year}`;

            cal.replaceChildren(...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => el('span', 'dow', d)));
            const lead = (view.getDay() + 6) % 7;
            const total = new Date(year, month + 1, 0).getDate();
            const cells = Math.ceil((lead + total) / 7) * 7;
            for (let i = 0; i < cells; i++) {
                const day = i - lead + 1;
                const cell = el('span', '', day > 0 && day <= total ? day : '');
                const left = daysUntil(new Date(year, month, day));
                if (byDay.has(day)) cell.classList.add(left < 0 ? 'is-past' : 'is-due');
                if (left === 0) cell.classList.add('is-today');
                cal.append(cell);
            }

            // Dates that are over fold away in the current month, so the next one is always on top
            const rows = [...byDay.values()].map(dueRow);
            const past = rows.filter((row) => row.classList.contains('is-past'));
            const isCurrent = year === today.getFullYear() && month === today.getMonth();
            list.replaceChildren(...rows);
            if (isCurrent && past.length) {
                past.forEach((row) => { row.hidden = true; });
                const toggle = el('button', 'dates__past', `Show ${past.length} earlier ${past.length === 1 ? 'date' : 'dates'}, already passed`);
                toggle.type = 'button';
                toggle.addEventListener('click', () => {
                    past.forEach((row) => { row.hidden = false; });
                    toggle.parentElement.remove();
                });
                const holder = el('li');
                holder.append(toggle);
                list.prepend(holder);
            }
            // Near the end of a month, look ahead into the next one
            if (isCurrent && rows.length - past.length < 3) {
                const ahead = new Date(year, month + 1, 1);
                const coming = groupByDay(dueIn(ahead.getFullYear(), ahead.getMonth(), active));
                if (coming.size) list.append(el('li', 'dates__ahead', `Then in ${monthName(ahead)}`), ...[...coming.values()].slice(0, 4).map(dueRow));
            }
            if (!list.children.length) list.append(el('li', 'dates__none', 'Nothing in this month for the categories you picked.'));
            icsBtn.disabled = !items.length;
        }

        const chips = [['all', 'Everything'], ...Object.entries(categories)].map(([key, label]) => {
            const chip = el('button', 'chip', label);
            chip.type = 'button';
            chip.addEventListener('click', () => {
                if (key === 'all') Object.keys(categories).forEach((c) => active.add(c));
                else if (allOn()) { active.clear(); active.add(key); }
                else if (active.has(key)) active.delete(key);
                else active.add(key);
                if (!active.size) Object.keys(categories).forEach((c) => active.add(c));
                syncChips();
                render();
            });
            return [key, chip];
        });
        const syncChips = () => chips.forEach(([key, chip]) => {
            chip.setAttribute('aria-pressed', String(key === 'all' ? allOn() : !allOn() && active.has(key)));
        });
        filters.append(...chips.map(([, chip]) => chip));
        syncChips();

        $$('[data-month]').forEach((btn) => btn.addEventListener('click', () => {
            view = new Date(view.getFullYear(), view.getMonth() + Number(btn.dataset.month), 1);
            render();
        }));

        icsBtn.addEventListener('click', () => {
            const text = (s) => s.replace(/[\\;,]/g, (c) => `\\${c}`);
            const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
            const events = dueIn(view.getFullYear(), view.getMonth(), active).flatMap((item) => [
                'BEGIN:VEVENT',
                `UID:${stamp(item.date)}-${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@mna-consultancy`,
                `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
                `DTSTART;VALUE=DATE:${stamp(item.date)}`,
                `SUMMARY:${text([item.title, item.label].filter(Boolean).join(' '))}`,
                `DESCRIPTION:${text(`${item.note} Confirm the date on the official portal.`)}`,
                'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Due in 3 days', 'TRIGGER:-P3D', 'END:VALARM',
                'END:VEVENT'
            ]);
            const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MNA Consultancy//Due dates//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
            const link = el('a');
            link.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
            link.download = `due-dates-${view.getFullYear()}-${pad(view.getMonth() + 1)}.ics`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            showToast('Calendar file downloaded. Open it to add the dates.');
        });

        render();
    }

    /* ------------------------------------------------------------------
       Revenue stamp: a guilloche rosette, the pattern printed on stamp
       paper and banknotes. It draws itself, turns slowly and bends
       towards the pointer.
       ------------------------------------------------------------------ */

    const art = $('.revenue__art');
    const ctx = art?.getContext('2d');
    if (ctx) {
        const TAU = Math.PI * 2;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const bands = [
            { r: 0.82, amp: 0.15, petals: 12, swell: 6, lines: 14, speed: 0.10, color: 'rgba(30, 144, 255, 0.65)' },
            { r: 0.66, amp: 0.11, petals: 18, swell: 9, lines: 12, speed: -0.14, color: 'rgba(9, 74, 148, 0.5)' },
            { r: 0.53, amp: 0.055, petals: 24, swell: 12, lines: 8, speed: 0.2, color: 'rgba(130, 202, 255, 0.95)' }
        ];
        const pointer = { x: 0, y: 0, pull: 0, target: 0 };
        let w = 0;
        let h = 0;
        let visible = true;
        let raf = null;
        let t0 = null;

        const draw = (time, grown) => {
            ctx.clearRect(0, 0, w, h);
            const cx = w / 2;
            const cy = h / 2;
            const R = w * 0.5;
            ctx.lineWidth = 0.8;

            // Wavy security lines behind the rosette
            ctx.strokeStyle = 'rgba(30, 144, 255, 0.22)';
            ctx.beginPath();
            for (let y = 6; y < h * grown; y += 6) {
                for (let x = 0; x <= w; x += 8) {
                    const yy = y + Math.sin(x * 0.045 + y * 0.03 + time * 0.4) * 5;
                    if (x === 0) ctx.moveTo(x, yy);
                    else ctx.lineTo(x, yy);
                }
            }
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, R * 0.97 * grown, 0, TAU);
            ctx.fill();

            pointer.pull += (pointer.target - pointer.pull) * 0.06;
            for (const band of bands) {
                ctx.strokeStyle = band.color;
                ctx.beginPath();
                for (let j = 0; j < band.lines; j++) {
                    const phase = (j / band.lines) * TAU;
                    for (let i = 0; i <= 240; i++) {
                        const a = (i / 240) * TAU * grown;
                        const swell = 0.62 + 0.38 * Math.cos(band.swell * a);
                        let r = R * (band.r + band.amp * swell * Math.sin(band.petals * a + phase + time * band.speed * 4));
                        const x0 = Math.cos(a + time * band.speed * 0.25) * r;
                        const y0 = Math.sin(a + time * band.speed * 0.25) * r;
                        const near = Math.exp(-((x0 - pointer.x) ** 2 + (y0 - pointer.y) ** 2) / (R * R * 0.09));
                        r = 1 + near * 0.13 * pointer.pull;
                        if (i === 0) ctx.moveTo(cx + x0 * r, cy + y0 * r);
                        else ctx.lineTo(cx + x0 * r, cy + y0 * r);
                    }
                }
                ctx.stroke();
            }
        };

        const loop = (ms) => {
            t0 ??= ms;
            const time = (ms - t0) / 1000;
            draw(time, 1 - Math.pow(1 - Math.min(1, time / 2.4), 3));
            raf = visible && !document.hidden ? requestAnimationFrame(loop) : null;
        };
        const start = () => { if (!raf && visible && !document.hidden && !reduceMotion) raf = requestAnimationFrame(loop); };

        new ResizeObserver(() => {
            w = art.clientWidth;
            h = art.clientHeight;
            art.width = Math.round(w * dpr);
            art.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            if (reduceMotion) draw(0, 1);
        }).observe(art);
        new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); }).observe(art);
        document.addEventListener('visibilitychange', start);

        const hero = $('.hero');
        const stampBox = $('.revenue');
        if (finePointer && !reduceMotion) {
            hero.addEventListener('pointermove', (e) => {
                const r = art.getBoundingClientRect();
                pointer.x = e.clientX - r.left - r.width / 2;
                pointer.y = e.clientY - r.top - r.height / 2;
                pointer.target = 1;
                stampBox.style.setProperty('--px', ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
                stampBox.style.setProperty('--py', ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
            });
            hero.addEventListener('pointerleave', () => {
                pointer.target = 0;
                stampBox.style.setProperty('--px', 0);
                stampBox.style.setProperty('--py', 0);
            });
        }
    }

    /* ------------------------------------------------------------------
       Services: the open ledger turns to the service being pointed at
       ------------------------------------------------------------------ */

    const serviceLinks = $$('.service');
    const leaves = $$('.leaf');
    const showLeaf = (index) => {
        serviceLinks.forEach((link, i) => link.classList.toggle('is-on', i === index));
        leaves.forEach((leaf, i) => {
            leaf.classList.toggle('is-on', i === index);
            // The arriving page lies on top while it swings in
            leaf.style.zIndex = i === index ? 1 : 0;
        });
    };
    if (serviceLinks.length && window.matchMedia('(min-width: 961px)').matches) showLeaf(0);
    serviceLinks.forEach((link, i) => {
        link.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showLeaf(i); });
        link.addEventListener('focus', () => showLeaf(i));
    });

    /* ------------------------------------------------------------------
       Tax calculator, tax year 2026-27, resident individuals.
       Rates, rebate, surcharge and cess as published by the Income Tax
       Department. Update REGIMES when the Finance Act changes them.
       ------------------------------------------------------------------ */

    const LAKH = 100000;
    const CESS = 0.04;
    const LIMITS = { c80: 1.5 * LAKH, home: 2 * LAKH };
    const REGIMES = {
        new: {
            standard: 75000,
            slabs: () => [[4, 0], [8, 0.05], [12, 0.1], [16, 0.15], [20, 0.2], [24, 0.25], [Infinity, 0.3]],
            rebate: { upTo: 12 * LAKH, max: 60000, marginal: true },
            surcharge: [[50, 0.1], [100, 0.15], [200, 0.25]]
        },
        old: {
            standard: 50000,
            slabs: (age) => [[age >= 80 ? 5 : age >= 60 ? 3 : 2.5, 0], [5, 0.05], [10, 0.2], [Infinity, 0.3]],
            rebate: { upTo: 5 * LAKH, max: 12500, marginal: false },
            surcharge: [[50, 0.1], [100, 0.15], [200, 0.25], [500, 0.37]]
        }
    };

    function slabTax(income, slabs) {
        let tax = 0;
        let from = 0;
        for (const [upTo, rate] of slabs) {
            const to = upTo * LAKH;
            if (income > from) tax += (Math.min(income, to) - from) * rate;
            from = Math.max(from, to);
        }
        return tax;
    }

    function taxFor(name, { salary, age, income, c80, home, rest }) {
        const regime = REGIMES[name];
        const slabs = regime.slabs(age);
        const claims = name === 'old' ? Math.min(c80, LIMITS.c80) + Math.min(home, LIMITS.home) + rest : 0;
        const deductions = Math.min(income, (salary ? regime.standard : 0) + claims);
        const taxable = income - deductions;
        const slab = slabTax(taxable, slabs);

        let relief = 0;
        if (taxable <= regime.rebate.upTo) relief = Math.min(slab, regime.rebate.max);
        // Just above the limit, tax can't exceed the income above the limit
        else if (regime.rebate.marginal) relief = Math.max(0, slab - (taxable - regime.rebate.upTo));
        const tax = slab - relief;

        let surcharge = 0;
        const step = regime.surcharge.findLastIndex(([over]) => taxable > over * LAKH);
        if (step >= 0) {
            const [over, rate] = regime.surcharge[step];
            const floor = over * LAKH;
            const floorTax = slabTax(floor, slabs) * (1 + (step ? regime.surcharge[step - 1][1] : 0));
            // Marginal relief: crossing a threshold can't cost more than the income above it
            surcharge = Math.max(0, Math.min(tax * rate, floorTax + (taxable - floor) - tax));
        }

        const cess = (tax + surcharge) * CESS;
        return { deductions, taxable, slab, relief, surcharge, cess, total: Math.round((tax + surcharge + cess) / 10) * 10 };
    }

    const calc = $('.calc__grid');
    if (calc) {
        const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
        const amount = (input) => Math.min(Number(input.value.replace(/\D/g, '')) || 0, 1e11);
        const verdict = $('.verdict__text', calc);
        let winner = null;

        const sync = (range) => range.style.setProperty('--fill', `${(range.value / range.max) * 100}%`);

        function update() {
            const f = calc.elements;
            const input = {
                salary: f.kind.value === 'salary', age: Number(f.age.value),
                income: amount(f.income), c80: amount(f.c80), home: amount(f.home), rest: amount(f.rest)
            };
            const result = { new: taxFor('new', input), old: taxFor('old', input) };
            $$('[data-out]', calc).forEach((cell) => {
                const [regime, key] = cell.dataset.out.split('.');
                const value = result[regime][key];
                cell.textContent = (key === 'relief' && value > 0 ? '− ' : '') + rupees(value);
            });
            const gap = result.old.total - result.new.total;
            const better = gap > 0 ? 'new' : gap < 0 ? 'old' : 'same';
            verdict.textContent = better === 'same'
                ? (result.new.total ? 'Both cost the same' : 'No tax in either regime')
                : `${better === 'new' ? 'New' : 'Old'} regime saves ${rupees(Math.abs(gap))}`;
            $$('[data-out$=".total"], [data-col]', calc).forEach((cell) => {
                cell.classList.toggle('is-better', (cell.dataset.col || cell.dataset.out.split('.')[0]) === better);
            });
            if (winner !== better) {
                if (winner) {
                    verdict.classList.remove('is-stamped');
                    void verdict.offsetWidth;
                    verdict.classList.add('is-stamped');
                }
                winner = better;
            }
        }

        $$('input[type="range"]', calc).forEach((range) => {
            const box = calc.elements[range.dataset.for];
            sync(range);
            range.addEventListener('input', () => {
                box.value = Number(range.value).toLocaleString('en-IN');
                sync(range);
            });
            box.addEventListener('input', () => {
                range.value = amount(box);
                sync(range);
            });
            box.addEventListener('blur', () => {
                box.value = amount(box).toLocaleString('en-IN');
            });
        });
        calc.addEventListener('input', update);
        calc.addEventListener('submit', (e) => e.preventDefault());
        update();
    }

    /* ------------------------------------------------------------------
       Document checklist and contact form
       ------------------------------------------------------------------ */

    $('.ready__copy')?.addEventListener('click', () => {
        const lines = $$('.ready li').map((li) => `${$('input', li).checked ? '[x]' : '[ ]'} ${li.textContent.trim()}`);
        copy(`${$('h1').textContent}: papers to keep ready\n${lines.join('\n')}`, 'List copied');
    });

    const slip = $('.slip');
    slip?.addEventListener('submit', (e) => {
        e.preventDefault();
        const error = $('.slip__error', slip);
        const empty = $$('[required]', slip).filter((field) => {
            const missing = !field.value.trim();
            field.setAttribute('aria-invalid', String(missing));
            return missing;
        });
        if (empty.length) {
            error.textContent = `Please fill in: ${empty.map((field) => field.labels[0].textContent.toLowerCase()).join(', ')}.`;
            empty[0].focus();
            return;
        }
        error.textContent = '';

        const f = slip.elements;
        const subject = `Enquiry: ${f.service.value}`;
        const body = `${subject}\n\n${f.message.value.trim()}\n\n${f.name.value.trim()}\n${f.reach.value.trim()}`;
        const { via, to } = (e.submitter || $('[data-via]', slip)).dataset;
        if (via === 'whatsapp') window.open(`https://wa.me/${to}?text=${encodeURIComponent(body)}`, '_blank', 'noopener');
        else if (via === 'email') location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        else copy(body, 'Message copied');
    });
})();
