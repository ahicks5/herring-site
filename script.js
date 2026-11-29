/* =========================================================
   Chrislyn R. Herring — Author Site (multi-page)
   Shared vanilla JS. Each handler is guarded so the file is
   safe to include on every page.
   ========================================================= */
(function () {
    'use strict';

    document.documentElement.classList.add('js');

    /* ---------- Nav: scroll shadow + mobile menu ---------- */
    var nav = document.getElementById('nav');
    if (nav) {
        var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 20); };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    var toggle = document.getElementById('navToggle');
    var menu = document.getElementById('navMenu');
    if (toggle && menu) {
        var setMenu = function (open) {
            menu.classList.toggle('open', open);
            toggle.classList.toggle('open', open);
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
            document.body.classList.toggle('menu-open', open);
        };
        toggle.addEventListener('click', function () {
            setMenu(!menu.classList.contains('open'));
        });
        menu.querySelectorAll('a').forEach(function (a) {
            a.addEventListener('click', function () { setMenu(false); });
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && menu.classList.contains('open')) {
                setMenu(false);
                toggle.focus();
            }
        });
    }

    /* ---------- Countdown (only where present) ---------- */
    var countdown = document.querySelector('.countdown[data-launch]');
    if (countdown) {
        var launch = new Date(countdown.getAttribute('data-launch')).getTime();
        var elDays = document.getElementById('cdDays');
        var elHours = document.getElementById('cdHours');
        var elMins = document.getElementById('cdMins');
        var elSecs = document.getElementById('cdSecs');
        var pad = function (n) { return String(n).padStart(2, '0'); };
        var timer;
        var finish = function () {
            clearInterval(timer);
            countdown.innerHTML = '<p class="countdown__done">Out now</p>';
            var date = document.querySelector('.highlight__date, .release__date');
            if (date) date.textContent = 'Available now';
        };
        var tick = function () {
            var diff = launch - Date.now();
            if (diff <= 0) { finish(); return; }
            elDays.textContent = pad(Math.floor(diff / 86400000));
            elHours.textContent = pad(Math.floor((diff % 86400000) / 3600000));
            elMins.textContent = pad(Math.floor((diff % 3600000) / 60000));
            elSecs.textContent = pad(Math.floor((diff % 60000) / 1000));
        };
        tick();
        if (launch - Date.now() > 0) timer = setInterval(tick, 1000);
    }

    /* ---------- Reveal on scroll ---------- */
    var reveals = document.querySelectorAll('.reveal');
    if (reveals.length && 'IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
            entries.forEach(function (e) {
                if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
        reveals.forEach(function (el) { io.observe(el); });
    } else {
        reveals.forEach(function (el) { el.classList.add('in'); });
    }

    /* ---------- Newsletter / signup forms (placeholder submit) ---------- */
    document.querySelectorAll('form.signup').forEach(function (form) {
        form.addEventListener('submit', function (e) {
            e.preventDefault();
            var btn = form.querySelector('button[type="submit"]');
            if (!btn) return;
            var label = btn.textContent;
            btn.textContent = 'Subscribed ✓';
            btn.disabled = true;
            setTimeout(function () {
                btn.textContent = label;
                btn.disabled = false;
                form.reset();
            }, 2400);
        });
    });

    /* ---------- Editable content (data/site.json, managed via admin.html) ----------
       The HTML ships with sensible defaults, so the site still works if this
       file is missing or JS is off; the JSON just overrides them. */
    var getJSON = function (url) {
        return fetch(url, { cache: 'no-cache' }).then(function (r) {
            if (!r.ok) throw new Error(url + ' ' + r.status);
            return r.json();
        });
    };
    var esc = function (s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    var safeUrl = function (u) { return /^https?:\/\//i.test(u || '') ? u : ''; };

    var applyContent = function (site) {
        // Announcement bar
        var a = site.announcement || {};
        var main = document.getElementById('main');
        if (a.enabled && a.text && main) {
            var bar = document.createElement('div');
            bar.className = 'announce';
            var link = safeUrl(a.link);
            bar.innerHTML = '<div class="wrap announce__inner"><span>' + esc(a.text) + '</span>' +
                (link ? ' <a href="' + esc(link) + '" class="announce__link">' + esc(a.linkText || 'Learn more') + ' &rarr;</a>' : '') +
                '</div>';
            main.insertBefore(bar, main.firstChild);
        }

        // Buy links
        var links = (site.buyLinks || []).filter(function (l) { return l && l.label && safeUrl(l.url); });
        if (links.length) {
            document.querySelectorAll('[data-buylinks]').forEach(function (box) {
                var cls = box.getAttribute('data-buylinks');
                box.querySelectorAll('a').forEach(function (el) { el.remove(); });
                links.forEach(function (l) {
                    var el = document.createElement('a');
                    el.className = cls;
                    el.href = l.url;
                    el.target = '_blank';
                    el.rel = 'noopener';
                    el.textContent = l.label;
                    box.appendChild(el);
                });
            });
        }

        // Social links
        var social = site.social || {};
        document.querySelectorAll('[data-social]').forEach(function (el) {
            var u = safeUrl(social[el.getAttribute('data-social')]);
            if (u) el.href = u;
        });

        // Reader reviews (Books page list + featured quote on Home = first review)
        var reviews = (site.reviews || []).filter(function (r) { return r && r.quote; });
        var stars = function (n) {
            n = Math.max(0, Math.min(5, parseInt(n, 10) || 0));
            return n ? '<p class="review__stars" aria-label="' + n + ' out of 5 stars">' + new Array(n + 1).join('\u2605') + '</p>' : '';
        };
        var cite = function (r, linkSource) {
            var src = esc(r.source || '');
            var amazon = (site.buyLinks || []).filter(function (l) { return /amazon/i.test(l.label || '') && safeUrl(l.url); })[0];
            var url = safeUrl(r.url) ||
                (/goodreads/i.test(r.source || '') ? safeUrl(social.goodreadsBook) : '') ||
                (/amazon/i.test(r.source || '') && amazon ? amazon.url.split('#')[0] + '#customerReviews' : '');
            if (src && url && linkSource) src = '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + src + '</a>';
            return '<figcaption>&mdash; ' + esc(r.name || 'A reader') + (src ? ' &middot; ' + src : '') + '</figcaption>';
        };
        var quote = function (r) { return '<blockquote>\u201c' + esc(r.quote) + '\u201d</blockquote>'; };
        var list = document.querySelector('[data-reviews]');
        var featured = document.querySelector('[data-review-featured]');
        if (Array.isArray(site.reviews)) {
            if (list) {
                list.innerHTML = reviews.map(function (r) {
                    return '<figure class="review">' + stars(r.rating) + quote(r) + cite(r, false) + '</figure>';
                }).join('');
                var wrap = list.closest('.reviews');
                if (wrap) wrap.hidden = !reviews.length;
            }
            if (featured) {
                if (reviews.length) featured.innerHTML = stars(reviews[0].rating) + quote(reviews[0]) + cite(reviews[0], true);
                featured.hidden = !reviews.length;
            }
        }

        return site;
    };

    /* ---------- Recent Substack posts (data/posts.json, refreshed by GitHub Action) ---------- */
    var renderPosts = function (site) {
        var section = document.querySelector('[data-substack-posts]');
        var list = section && section.querySelector('[data-substack-list]');
        var opts = (site && site.substackPosts) || {};
        if (!list || opts.show === false) return;
        getJSON('data/posts.json').then(function (data) {
            var posts = (data.posts || []).slice(0, opts.count || 3);
            if (!posts.length) return;
            list.innerHTML = posts.map(function (p) {
                var url = safeUrl(p.url);
                if (!url) return '';
                var img = safeUrl(p.image);
                var date = p.date ? new Date(p.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '';
                return '<a class="post" href="' + esc(url) + '" target="_blank" rel="noopener">' +
                    (img ? '<div class="post__img"><img src="' + esc(img) + '" alt="" loading="lazy"></div>' : '<div class="post__img post__img--blank" aria-hidden="true"><svg viewBox="0 0 120 120"><use href="#sprig"></use></svg></div>') +
                    '<div class="post__body">' +
                        (date ? '<p class="post__date">' + esc(date) + '</p>' : '') +
                        '<h3 class="post__title">' + esc(p.title) + '</h3>' +
                        (p.excerpt ? '<p class="post__excerpt">' + esc(p.excerpt) + '</p>' : '') +
                        '<span class="post__more">Read on Substack &rarr;</span>' +
                    '</div></a>';
            }).join('');
            list.querySelectorAll('.post__img img').forEach(function (im) {
                im.addEventListener('error', function () {
                    var box = im.parentNode;
                    box.classList.add('post__img--blank');
                    box.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><use href="#sprig"></use></svg>';
                });
            });
            section.hidden = false;
            section.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
        }).catch(function () { /* no posts: section stays hidden */ });
    };

    getJSON('data/site.json')
        .then(applyContent)
        .catch(function () { return {}; })
        .then(renderPosts);

})();
