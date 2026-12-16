// One zero-dependency runnable check per Ponytail.md.
// Run with: node verify.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const {
  sanitizePlan,
  sanitizeText,
  sanitizeEmail,
  sanitizePhone,
  deriveLeadNameFromEmail,
  inferPlanFromSelection,
  validateLeadWizard,
  formatWizardLeadMessage,
  getCallAvailability,
  isHeaderPastHero,
  computeStickyTop,
  computeCurtainCover,
  matchesPortfolioFilter,
  computeShowcaseCursorPos,
  resolveNavSurface,
  resolveServicesTab,
  resolveNextPreviewSlot,
  shouldShowServiceHoverMedia,
  resolveHeaderLogo,
  isLocalPreviewOrigin,
  formatTurnstileError,
  resolveBookingGateState,
  DEFAULT_BOOKING_URL,
  buildServiceDetail,
  formatLeadMessageWithServices,
  extractAttribution,
  validateLeadForm,
  buildSupabaseRequest,
  buildTurnstileVerifyRequest,
} = require('./script.js');
const {
  sampleHandsMask,
  sampleWaveDensity,
  sampleStarryNightDot,
  STARRY_BUCKETS,
  STARRY_STARS,
  sampleStarrySparkle,
  sampleWalnutFrameDot,
  WALNUT_BUCKETS,
} = require('./hero-wave.js');

const PAGES = ['index.html', 'despre-noi.html', 'servicii.html', 'portofoliu.html', 'blog.html', 'blog-articol.html', 'blog-cum-stie-google.html', 'faq.html'];

assert.ok(!fs.existsSync(path.join(root, 'ghid-client.html')), 'ghid-client.html must be deleted');

// 1. Validate all 3 HTML pages, links, anchors, single <h1>, and shared assets
const pageContents = new Map();
for (const page of PAGES) {
  const fullPath = path.join(root, page);
  assert.ok(fs.existsSync(fullPath), `Missing page: ${page}`);
  const html = fs.readFileSync(fullPath, 'utf8');
  pageContents.set(page, html);
  assert.ok(!html.includes('ghid-client.html'), `${page} must not link to deleted ghid-client.html`);

  const h1Count = (html.match(/<h1\b/gi) || []).length;
  assert.equal(h1Count, 1, `${page} must have exactly one <h1> (found ${h1Count})`);

  assert.ok(html.includes('href="styles.css"'), `${page} must link styles.css`);
  assert.ok(
    html.includes('rel="icon"') && html.includes('href="assets/clear%20glasses.svg"'),
    `${page} must set assets/clear glasses.svg as favicon`
  );
  const EXPECTED_TITLES = {
    'index.html': 'HrlDEV',
    'portofoliu.html': 'Portofoliu',
    'servicii.html': 'Servicii',
    'despre-noi.html': 'Despre noi',
    'blog.html': 'Blog',
    'blog-articol.html': 'Articol',
    'blog-cum-stie-google.html': 'Cum știe Google ce site-uri să apară primele?',
    'faq.html': 'FAQs',
  };
  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  assert.ok(titleMatch, `${page} must include <title>`);
  assert.equal(titleMatch[1], EXPECTED_TITLES[page], `${page} title must match concise single-name format`);
  assert.ok(!titleMatch[1].includes('—'), `${page} title must not include long description/suffix dash`);
  assert.ok(html.includes('Inter:wght@400;500;600;700;800'), `${page} must load Inter font weight 800`);
  assert.ok(html.includes('src="config.js"'), `${page} must load config.js`);
  assert.ok(
    html.includes('challenges.cloudflare.com/turnstile/v0/api.js'),
    `${page} must load Cloudflare Turnstile API script for the global booking gate`
  );
  assert.ok(html.includes('src="script.js"'), `${page} must load script.js`);
  assert.ok(html.includes('id="contact-dialog"'), `${page} must include contact-dialog`);
  assert.ok(
    html.includes('curtain-section') && html.includes('data-curtain'),
    `${page} must organize top-level sections as .curtain-section[data-curtain] sheets`
  );

  // Global scenic rolling-hill footer across all 4 pages
  assert.ok(html.includes('footer-landscape'), `${page} must include global footer-landscape`);
  assert.ok(html.includes('footer-arch-nav'), `${page} must include footer-arch-nav`);
  assert.ok(html.includes('footer-landscape__wordmark'), `${page} must include footer-landscape__wordmark`);
  assert.ok(html.includes('footer-landscape__copyright'), `${page} must include footer-landscape__copyright`);
  assert.ok(html.includes('>hrlDEV<'), `${page} must include >hrlDEV< wordmark`);
  assert.ok(html.includes('assets/footer-clouds.png'), `${page} must include assets/footer-clouds.png`);
  assert.ok(html.includes('assets/serFooter.png'), `${page} must include assets/serFooter.png`);
  assert.ok(
    html.includes('footer-scroll-top') && html.includes('data-scroll-top'),
    `${page} must include global footer scroll-to-top button`
  );
  assert.ok(
    html.includes('data-nav-bg') && html.includes('data-nav-theme'),
    `${page} must declare data-nav-bg and data-nav-theme surfaces for navbar color matching`
  );
  assert.ok(!html.includes('site-footer__inner'), `${page} must not contain old generic site-footer__inner`);
  assert.ok(!html.includes('site-footer--fresco'), `${page} should use plain .site-footer without --fresco modifier`);
  assert.ok(html.includes('href="blog.html"'), `${page}: .site-nav must link to blog.html`);
  assert.ok(html.includes('href="faq.html"'), `${page}: .site-nav must link to faq.html`);
  const headerMatch = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/i);
  assert.ok(headerMatch, `${page}: must include <header>`);
  assert.ok(
    headerMatch[0].includes('site-nav__group--left') &&
    headerMatch[0].includes('site-nav__group--right') &&
    headerMatch[0].includes('nav-link--btn') &&
    !headerMatch[0].includes('<span>HrlDEV</span>'),
    `${page}: header must use centered logo without HrlDEV text and 3-left / 3-right uppercase nav groups`
  );
  const leftNavMatch = headerMatch[0].match(/site-nav__group--left">([\s\S]*?)<\/div>/);
  const rightNavMatch = headerMatch[0].match(/site-nav__group--right">([\s\S]*?)<\/div>/);
  assert.ok(leftNavMatch && rightNavMatch, `${page}: header nav groups must both be populated`);
  const leftText = leftNavMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const rightText = rightNavMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(leftText, 'Portofoliu Servicii Blog', `${page}: balanced left nav group mismatch`);
  assert.equal(rightText, 'FAQs Despre noi Contact', `${page}: balanced right nav group mismatch`);
  assert.ok(Math.abs(leftText.length - rightText.length) <= 2, `${page}: nav left/right character lengths must be balanced`);
  assert.doesNotMatch(headerMatch[0], /href="blog\.html"[^>]*\bhidden\b/, `${page}: header Blog link must be visible`);
  assert.doesNotMatch(headerMatch[0], /href="faq\.html"[^>]*\bhidden\b/, `${page}: header FAQs link must be visible`);
  assert.doesNotMatch(html, /class="footer-arch-link footer-arch-link--5"[^>]*\bhidden\b/, `${page}: footer Blog link must be visible`);
}

// Verify hero-wave.js is loaded on museum painting heroes (index.html Starry Night & servicii.html Creation of Adam)
assert.ok(pageContents.get('index.html').includes('src="hero-wave.js"'), 'index.html must load hero-wave.js');
assert.ok(
  pageContents.get('index.html').includes('data-hero-wave="starry-night"'),
  'index.html must include canvas[data-hero-wave="starry-night"]'
);
assert.ok(pageContents.get('index.html').includes('data-hero-reveal'), 'index.html must include [data-hero-reveal]');
assert.ok(
  pageContents.get('index.html').includes('hero-painting-reveal'),
  'index.html must include hero-painting-reveal layer'
);
assert.ok(
  pageContents.get('index.html').includes('assets/starry-night.jpg'),
  'index.html must include full-render assets/starry-night.jpg'
);
assert.ok(pageContents.get('index.html').includes('class="page-home"'), 'index.html must include class="page-home"');
assert.ok(!pageContents.get('index.html').includes('museum-plaque'), 'index.html must not render removed museum-plaque caption');
assert.ok(!pageContents.get('index.html').includes('walnut-frame'), 'index.html must not retain moved walnut-frame video');
assert.ok(!pageContents.get('index.html').includes('assets/david.mov'), 'index.html must not retain moved hero video');
assert.ok(!pageContents.get('index.html').includes('id="proces"'), 'index.html must not retain moved #proces section');
assert.ok(!pageContents.get('index.html').includes('device-frame__dot'), 'index.html must not contain old browser device-frame');
assert.ok(pageContents.get('index.html').includes('hero-scroll-cue'), 'index.html must include hero-scroll-cue');
assert.ok(fs.existsSync(path.join(root, 'assets/invertlogo.svg')), 'Missing dark-theme invertlogo.svg');
for (const blackTopPage of ['portofoliu.html', 'blog.html']) {
  const hdr = pageContents.get(blackTopPage).match(/<header\b[^>]*>[\s\S]*?<\/header>/i);
  assert.ok(hdr && hdr[0].includes('assets/invertlogo.svg'), `${blackTopPage}: header must start with assets/invertlogo.svg on black top surface`);
}
for (const nonBlackTopPage of ['index.html', 'servicii.html', 'despre-noi.html', 'blog-articol.html', 'faq.html']) {
  const hdr = pageContents.get(nonBlackTopPage).match(/<header\b[^>]*>[\s\S]*?<\/header>/i);
  assert.ok(hdr && hdr[0].includes('assets/clear%20glasses.svg'), `${nonBlackTopPage}: header must start with assets/clear%20glasses.svg on non-black top surface`);
}
const indexNormalized = pageContents.get('index.html').replace(/\s+/g, ' ');
assert.ok(
  indexNormalized.includes('procese din „spatele cortinei”') &&
  indexNormalized.includes('62% dintre afacerile din România au deja un site.') &&
  indexNormalized.includes('data-expand-toggle') &&
  indexNormalized.includes('Citește mai mult'),
  'index.html #despre-noi must provide faithful short summary and expandable full original paragraph'
);
assert.ok(
  !pageContents.get('index.html').includes('angajat digital activ 24/7'),
  'index.html must not contain replaced generic helper phrase in #despre-noi'
);
assert.ok(
  pageContents.get('index.html').includes('rfth-manifesto') &&
  pageContents.get('index.html').includes('rfth-video-curtain') &&
  pageContents.get('index.html').includes('assets/david.mp4'),
  'index.html must include Run For The Hills editorial manifestos and full-screen assets/david.mp4 curtain'
);
assert.ok(
  pageContents.get('index.html').includes('rfth-projects') &&
  pageContents.get('index.html').includes('rfth-featured-layout') &&
  pageContents.get('index.html').includes('href="portofoliu.html"') &&
  pageContents.get('index.html').includes('assets/portfolio/06-halftone-quote.jpg') &&
  pageContents.get('index.html').includes('assets/portfolio/24-retro-behind-the-scenes.mp4') &&
  pageContents.get('index.html').includes('rfth-tag') &&
  pageContents.get('index.html').includes('rfth-pricing'),
  'index.html must include asymmetric featured portfolio layout, links to portofoliu.html, outlined rfth-tag pills, and dark rfth-pricing section'
);
assert.ok(
  pageContents.get('index.html').includes('data-showcase-project="project-1"') &&
  pageContents.get('index.html').includes('data-showcase-project="project-2"'),
  'index.html must include project-1 and project-2 interactive scroll showcases'
);
assert.ok(
  pageContents.get('index.html').includes('snippets/Vero/index.html') &&
  pageContents.get('index.html').includes('snippets/Parrdone-main/index.html'),
  'index.html must reference standalone interactive snippets in snippets/Vero/ and snippets/Parrdone-main/'
);
assert.ok(
  pageContents.get('index.html').includes('Click să interacționezi') &&
  pageContents.get('index.html').includes('data-showcase-unlock') &&
  pageContents.get('index.html').includes('data-showcase-cursor') &&
  pageContents.get('index.html').includes('showcase-exit-hint') &&
  pageContents.get('index.html').includes('Atinge în afara chenarului sau apasă Esc pentru a ieși') &&
  pageContents.get('index.html').includes('showcase-stage') &&
  pageContents.get('index.html').includes('showcase-info'),
  'index.html showcase sections must use clean showcase-stage + click-to-interact shield + cursor + outer exit hint + showcase-info'
);
assert.ok(
  !pageContents.get('index.html').includes('showcase-pill-bar') &&
  !pageContents.get('index.html').includes('data-showcase-reload'),
  'index.html must not retain removed bottom showcase pill bar buttons'
);
assert.ok(
  pageContents.get('index.html').includes('Credits:') &&
  pageContents.get('index.html').includes('14 Februarie 2026') &&
  pageContents.get('index.html').includes('28 Martie 2026') &&
  pageContents.get('index.html').includes('showcase-info__circle-btn'),
  'index.html showcase descriptions must follow Mindsparkle date/credits/circle-action format'
);
assert.ok(
  !pageContents.get('index.html').includes('01 / 02') &&
  !pageContents.get('index.html').includes('02 / 02'),
  'index.html showcase descriptions must omit removed project numbers (01 / 02, 02 / 02)'
);
assert.ok(
  !pageContents.get('index.html').includes('showcase-live-dot') &&
  !pageContents.get('index.html').includes('showcase-bar'),
  'index.html must not retain cluttered top showcase-bar or showcase-live-dot badges'
);
assert.ok(
  pageContents.get('index.html').includes('sandbox="allow-scripts allow-forms"'),
  'index.html showcase iframes must isolate interactive snippets cleanly'
);

assert.ok(
  pageContents.get('servicii.html').includes('class="page-services"') &&
  pageContents.get('servicii.html').includes('Montserrat') &&
  pageContents.get('servicii.html').includes('PT+Serif'),
  'servicii.html must include class="page-services" and load Montserrat + PT Serif fonts'
);
assert.ok(!pageContents.get('servicii.html').includes('hero-wave.js'), 'servicii.html must not load hero-wave.js after pure-white editorial remodel');
assert.ok(
  pageContents.get('servicii.html').includes('rfth-services-page') &&
  pageContents.get('servicii.html').includes('rfth-services-tabs') &&
  pageContents.get('servicii.html').includes('data-services-tab="design"') &&
  pageContents.get('servicii.html').includes('data-services-tab="dezvoltare"') &&
  pageContents.get('servicii.html').includes('data-services-tab="mentenanta"') &&
  pageContents.get('servicii.html').includes('Suport și mentenanță'),
  'servicii.html must include the 3 interactive Run For The Hills category tabs (Design, Dezvoltare, Suport și mentenanță)'
);
assert.ok(
  pageContents.get('servicii.html').includes('id="panel-design"') &&
  pageContents.get('servicii.html').includes('id="panel-dezvoltare"') &&
  pageContents.get('servicii.html').includes('id="panel-mentenanta"'),
  'servicii.html must include tabpanels for Design, Dezvoltare, and Suport și mentenanță'
);
assert.ok(
  pageContents.get('servicii.html').includes('data-services-stage') &&
  pageContents.get('servicii.html').includes('data-services-preview="left"') &&
  pageContents.get('servicii.html').includes('data-services-preview="right"') &&
  pageContents.get('servicii.html').includes('Click pentru detalii') &&
  pageContents.get('servicii.html').includes('rfth-services-hint') &&
  pageContents.get('servicii.html').includes('id="service-detail-dialog"') &&
  pageContents.get('servicii.html').includes('data-service-detail-consult') &&
  pageContents.get('servicii.html').includes('data-service-detail-book'),
  'servicii.html must include flanking hover media previews, click cue, and Run For The Hills service detail popup'
);

assert.ok(
  pageContents.get('servicii.html').includes('href="blog-articol.html"'),
  'servicii.html process link must point to blog-articol.html'
);

const despreHtml = pageContents.get('despre-noi.html');
assert.ok(
  despreHtml.includes('class="page-about"') &&
  despreHtml.includes('Montserrat') &&
  despreHtml.includes('PT+Serif'),
  'despre-noi.html must include class="page-about" and load Montserrat + PT Serif fonts'
);
assert.ok(!despreHtml.includes('id="proces"'), 'despre-noi.html must not contain removed #proces section');
assert.ok(
  !despreHtml.includes('Descoperă procesul nostru'),
  'despre-noi.html must not contain removed "Descoperă procesul nostru" heading'
);
const reelCount = (despreHtml.match(/rfth-about-video-frame/g) || []).length;
assert.ok(
  despreHtml.includes('rfth-about-what') &&
  despreHtml.includes('rfth-about-clients') &&
  reelCount === 1 &&
  !despreHtml.includes('id="video-proces"') &&
  despreHtml.includes('4 proiecte finalizate') &&
  despreHtml.includes('4 clienți fericiți') &&
  despreHtml.includes('assets/david.mp4') &&
  despreHtml.includes('rfth-about-founder') &&
  despreHtml.includes('Despre fondator') &&
  despreHtml.includes('assets/about/about-portrait.png') &&
  despreHtml.includes('about-portrait'),
  `despre-noi.html must render Ce facem, Cu cine am lucrat (4 proiecte/clienti), 1 hero video frame (found ${reelCount}), and moved hero inside Despre fondator`
);

assert.ok(!despreHtml.includes('hero-wave.js'), 'despre-noi.html should not load hero-wave.js');

const portfolioHtml = pageContents.get('portofoliu.html');
assert.ok(portfolioHtml.includes('class="page-portfolio"'), 'portofoliu.html must include class="page-portfolio"');
assert.ok(portfolioHtml.includes('data-portfolio-filter'), 'portofoliu.html must include category filter pills');
assert.ok(!portfolioHtml.includes('hero-wave.js'), 'portofoliu.html should not load hero-wave.js');
for (let i = 1; i <= 24; i++) {
  const num = String(i).padStart(2, '0');
  assert.ok(portfolioHtml.includes(`assets/portfolio/${num}-`), `portofoliu.html must feature optimized design asset #${num}`);
}

const blogHtml = pageContents.get('blog.html');
assert.ok(
  blogHtml.includes('class="page-blog"') &&
  blogHtml.includes('Montserrat') &&
  blogHtml.includes('PT+Serif'),
  'blog.html must include class="page-blog" and load Montserrat + PT Serif fonts'
);
assert.ok(!blogHtml.includes('hero-wave.js'), 'blog.html should not load hero-wave.js');
const blogCardCount = (blogHtml.match(/class="rfth-blog-card"/g) || []).length;
assert.ok(
  blogHtml.includes('rfth-blog-grid') &&
  blogCardCount >= 2 &&
  blogHtml.includes('href="blog-articol.html"') &&
  blogHtml.includes('href="blog-cum-stie-google.html"') &&
  !blogHtml.includes('PLACEHOLDER') &&
  !blogHtml.includes('rfth-blog-card__placeholder'),
  `blog.html must include .rfth-blog-grid with at least 2 real .rfth-blog-card items linking to blog-articol.html and blog-cum-stie-google.html without placeholders (found ${blogCardCount})`
);

const blogGoogleHtml = pageContents.get('blog-cum-stie-google.html');
assert.ok(
  blogGoogleHtml.includes('class="page-blog-article"') &&
  blogGoogleHtml.includes('Montserrat') &&
  blogGoogleHtml.includes('PT+Serif') &&
  blogGoogleHtml.includes('rfth-article-cover') &&
  blogGoogleHtml.includes('<h3 class="rfth-article-author">David Hrelea</h3>') &&
  blogGoogleHtml.includes('rfth-article-columns') &&
  blogGoogleHtml.includes('assets/blog/cum-stie-google-cover.jpg') &&
  !blogGoogleHtml.includes('Plaintext') &&
  !blogGoogleHtml.includes('Brilliance Tech') &&
  !blogGoogleHtml.includes('SEO Optimizers') &&
  !blogGoogleHtml.includes('Google for Developers') &&
  !blogGoogleHtml.includes('hero-wave.js'),
  'blog-cum-stie-google.html must follow the clean editorial article layout without raw formatting or pasted source labels'
);

const blogArticleHtml = pageContents.get('blog-articol.html');
assert.ok(
  blogArticleHtml.includes('class="page-blog-article"') &&
  blogArticleHtml.includes('Montserrat') &&
  blogArticleHtml.includes('PT+Serif'),
  'blog-articol.html must include class="page-blog-article" and load Montserrat + PT Serif fonts'
);
assert.ok(!blogArticleHtml.includes('hero-wave.js'), 'blog-articol.html should not load hero-wave.js');
assert.ok(
  blogArticleHtml.includes('rfth-article-cover') &&
  blogArticleHtml.includes('rfth-article-header') &&
  blogArticleHtml.includes('<h3 class="rfth-article-author">David Hrelea</h3>') &&
  blogArticleHtml.includes('rfth-article-columns') &&
  blogArticleHtml.includes('rfth-article-subhead') &&
  !blogArticleHtml.includes('>01. ') &&
  !blogArticleHtml.includes('rfth-article-gallery') &&
  !blogArticleHtml.includes('rfth-article-gallery__row--2up') &&
  !blogArticleHtml.includes('rfth-article-footer-nav'),
  'blog-articol.html must follow standardized 40vh cover + 75vw header(h1/h3 David Hrelea) + unnumbered 2-column prose without stacked gallery images'
);

const faqHtml = pageContents.get('faq.html');
assert.ok(
  faqHtml.includes('class="page-faq"') &&
  faqHtml.includes('Montserrat') &&
  faqHtml.includes('PT+Serif'),
  'faq.html must include class="page-faq" and load Montserrat + PT Serif fonts'
);
assert.ok(!faqHtml.includes('hero-wave.js'), 'faq.html should not load hero-wave.js');
const faqItemCount = (faqHtml.match(/<details\b[^>]*class="rfth-faq-item"/g) || []).length;
assert.ok(
  faqHtml.includes('data-services-tabs') &&
  faqHtml.includes('data-services-tab="design"') &&
  faqHtml.includes('data-services-tab="dezvoltare"') &&
  faqHtml.includes('data-services-tab="mentenanta"') &&
  faqHtml.includes('id="faq-panel-design"') &&
  faqHtml.includes('id="faq-panel-dezvoltare"') &&
  faqHtml.includes('id="faq-panel-mentenanta"') &&
  faqItemCount >= 18 &&
  faqHtml.includes('rfth-faq-question') &&
  faqHtml.includes('rfth-faq-answer'),
  `faq.html must include 3 category tabs and at least 18 accordion items across the 3 panels (found ${faqItemCount})`
);

// Verify every internal href (file and #anchor) and local media src resolves
for (const [page, html] of pageContents) {
  const hrefs = [...html.matchAll(/\bhref="([^"]+)"/g)].map((m) => m[1]);
  for (const href of hrefs) {
    if (href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    const [targetFile, hash] = href.split('#');
    const resolvedFile = targetFile || page;
    assert.ok(fs.existsSync(path.join(root, decodeURIComponent(resolvedFile))), `${page}: broken href "${href}"`);
    if (hash) {
      const targetHtml = pageContents.get(resolvedFile) || fs.readFileSync(path.join(root, resolvedFile), 'utf8');
      assert.ok(
        new RegExp(`\\bid="${hash}"`).test(targetHtml),
        `${page}: broken anchor "#${hash}" in ${resolvedFile}`
      );
    }
  }

  const srcs = [...html.matchAll(/\bsrc="([^"]+)"/g)].map((m) => m[1]);
  for (const src of srcs) {
    if (src.startsWith('http') || src.startsWith('data:')) continue;
    const decoded = decodeURIComponent(src);
    const fullAsset = path.join(root, decoded);
    assert.ok(fs.existsSync(fullAsset), `${page}: missing local asset "${decoded}"`);
    assert.ok(fs.statSync(fullAsset).size > 0, `${page}: empty local asset "${decoded}"`);
  }

  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  for (const img of imgs) {
    assert.ok(/\balt="[^"]+"/i.test(img), `${page}: <img> missing non-empty alt attribute`);
  }

  const ALLOWED_PLANS = new Set([
    'general',
    'consultatie',
    'pagina-prezentare',
    'site-corporate',
    'aplicatie-web',
    'suport',
  ]);
  const plans = [...html.matchAll(/\bdata-plan="([^"]+)"/g)].map((m) => m[1]);
  for (const plan of plans) {
    assert.ok(ALLOWED_PLANS.has(plan), `${page}: disallowed data-plan "${plan}"`);
  }
}

// Verify servicii.html pure-white 3-category editorial service lists, 5-step wizard & Turnstile
const serviciiHtml = pageContents.get('servicii.html');
assert.ok(serviciiHtml.includes('class="page-services"'), 'servicii.html must include class="page-services"');
assert.ok(!serviciiHtml.includes('data-service-search'), 'servicii.html must not contain old search input');
assert.ok(!serviciiHtml.includes('type="search"'), 'servicii.html must not contain search bar');
assert.ok(serviciiHtml.includes('data-service-catalog'), 'servicii.html must include [data-service-catalog]');
assert.ok(!serviciiHtml.includes('data-service-filter'), 'servicii.html must not contain filter tabs bar');
assert.ok(!serviciiHtml.includes('wizard-stepper'), 'servicii.html must not show explicit step-count pills');
assert.ok(!serviciiHtml.includes('4 pași'), 'servicii.html must not mention step count in UI copy');
assert.ok(!serviciiHtml.includes('service-card__cat'), 'servicii.html must omit crowded category pills inside cards');
assert.ok(!serviciiHtml.includes('service-card__cta'), 'servicii.html must omit repetitive arrow footers');
assert.ok(!serviciiHtml.includes('service-category__index'), 'servicii.html must omit boxy dark category index tiles');
assert.ok(!serviciiHtml.includes('service-category__badge'), 'servicii.html must omit crowded category pill badges');
assert.ok(serviciiHtml.includes('data-lead-wizard'), 'servicii.html must include [data-lead-wizard]');
const dialogMatch = serviciiHtml.match(/<dialog id="contact-dialog"[\s\S]*?<\/dialog>/i);
assert.ok(dialogMatch, 'servicii.html must include #contact-dialog');
const wizardDialogHtml = dialogMatch[0];
assert.ok(
  !wizardDialogHtml.includes('data-call-now') && !wizardDialogHtml.includes('wizard-call-inline'),
  'servicii.html #contact-dialog must not include Call Now link/row'
);
assert.ok(
  !serviciiHtml.includes('budget_min') &&
  !serviciiHtml.includes('budget_max') &&
  !serviciiHtml.includes('data-branch="budget"') &&
  !serviciiHtml.includes('wizard-days-grid'),
  'servicii.html must omit budget question and old multi-column days grid'
);
assert.ok(serviciiHtml.includes('name="call_days"'), 'servicii.html must include call days checkboxes');
assert.ok(!serviciiHtml.includes('wizard-services-list') && !serviciiHtml.includes('wizard-recap'), 'servicii.html must omit crowded services wall and recap wall');
const intervalCheckboxCount = (serviciiHtml.match(/name="call_intervals"/g) || []).length;
assert.equal(intervalCheckboxCount, 4, `servicii.html must offer exactly 4 call interval options (found ${intervalCheckboxCount})`);
for (let s = 1; s <= 5; s++) {
  assert.ok(serviciiHtml.includes(`data-wizard-step="${s}"`), `servicii.html must include wizard step ${s}`);
}
const stepPos = [1, 2, 3, 4, 5].map((s) => wizardDialogHtml.indexOf(`data-wizard-step="${s}"`));
assert.ok(stepPos.every((p, i) => p !== -1 && (i === 0 || p > stepPos[i - 1])), 'wizard steps 1..5 must be in order');
const step1Slice = wizardDialogHtml.slice(stepPos[0], stepPos[1]);
assert.ok(step1Slice.includes('name="category"'), 'wizard step 1 must contain category choices first');
const step2Slice = wizardDialogHtml.slice(stepPos[1], stepPos[2]);
assert.ok(step2Slice.includes('name="pack"'), 'wizard step 2 must contain promotional pack choices');
const step3Slice = wizardDialogHtml.slice(stepPos[2], stepPos[3]);
assert.ok(
  step3Slice.includes('id="wizard-phone"') && step3Slice.includes('id="wizard-email"'),
  'wizard step 3 must contain phone and email inputs'
);
assert.ok(
  step3Slice.indexOf('id="wizard-phone"') < step3Slice.indexOf('id="wizard-email"'),
  'wizard step 3 must list phone before email'
);
const step4Slice = wizardDialogHtml.slice(stepPos[3], stepPos[4]);
assert.ok(step4Slice.includes('name="call_days"'), 'wizard step 4 must contain call_days checkboxes');
const step5Slice = wizardDialogHtml.slice(stepPos[4]);
assert.ok(
  step5Slice.includes('name="call_intervals"') && step5Slice.includes('data-turnstile-widget'),
  'wizard step 5 must contain call_intervals and Turnstile widget'
);
assert.ok(
  wizardDialogHtml.includes('data-wizard-progress') &&
  wizardDialogHtml.includes('data-wizard-bubble') &&
  wizardDialogHtml.includes('data-wizard-mascot') &&
  wizardDialogHtml.includes('assets/clear%20glasses.svg') &&
  wizardDialogHtml.includes('data-wizard-complete') &&
  wizardDialogHtml.includes('data-wizard-done'),
  'wizard dialog must include Duolingo progress bar, favicon mascot, speech bubble, and green verified completion view'
);
assert.ok(
  serviciiHtml.includes('challenges.cloudflare.com/turnstile/v0/api.js'),
  'servicii.html must load Cloudflare Turnstile API script'
);
assert.ok(serviciiHtml.includes('data-turnstile-widget'), 'servicii.html must include [data-turnstile-widget]');

const cardTags = [...serviciiHtml.matchAll(/<button[^>]*data-service-card[^>]*>/gi)].map((m) => m[0]);
assert.equal(cardTags.length, 22, `servicii.html must have exactly 22 interactive service items across the 3 categories (found ${cardTags.length})`);
const catCounts = { design: 0, dezvoltare: 0, mentenanta: 0 };
const priceExemptServices = new Set(['dev-landing', 'dev-integrari']);
for (const tag of cardTags) {
  const match = tag.match(/\bdata-category="([^"]+)"/);
  assert.ok(match && Object.hasOwn(catCounts, match[1]), `Unexpected card category in ${tag}`);
  catCounts[match[1]]++;
  const idMatch = tag.match(/\bdata-service-id="([^"]+)"/);
  const serviceId = idMatch ? idMatch[1] : '';
  if (priceExemptServices.has(serviceId)) {
    assert.ok(!/\bdata-price="/i.test(tag), `Service item ${serviceId} must omit data-price: ${tag}`);
  } else {
    assert.ok(/\bdata-price="[^"]+"/i.test(tag), `Service item missing data-price: ${tag}`);
  }
  assert.ok(/\bdata-desc="[^"]+"/i.test(tag), `Service item missing data-desc: ${tag}`);
  assert.ok(!/\bdata-timeline="/i.test(tag), `Service item must omit data-timeline: ${tag}`);
  assert.ok(
    !tag.includes('data-media-left') && !tag.includes('data-media-right'),
    `Service item must bind a single data-media file instead of data-media-left/right: ${tag}`
  );
  const mediaMatch = tag.match(/\bdata-media="([^"]+)"/);
  assert.ok(
    mediaMatch && fs.existsSync(path.join(root, decodeURIComponent(mediaMatch[1]))),
    `Missing preview media for data-media in ${tag}`
  );
}
assert.ok(
  !serviciiHtml.includes('data-service-detail-timeline') &&
  !serviciiHtml.includes('data-timeline=') &&
  !serviciiHtml.includes('Sună-mă') &&
  !serviciiHtml.includes('data-service-detail-call'),
  'servicii.html must remove timelines and Sună-mă tel button from service cards and detail dialog'
);
assert.ok(
  serviciiHtml.includes('data-service-detail-book') &&
  serviciiHtml.includes('Programează un apel') &&
  serviciiHtml.includes('data-service-detail-price-row'),
  'servicii.html detail dialog must include Programează un apel button and toggleable price row'
);
assert.ok(
  /<div[^>]*id="panel-dezvoltare"[^>]*data-hide-hover-media/i.test(serviciiHtml) &&
  /<div[^>]*id="panel-mentenanta"[^>]*data-hide-hover-media/i.test(serviciiHtml) &&
  !/<div[^>]*id="panel-design"[^>]*data-hide-hover-media/i.test(serviciiHtml),
  'servicii.html must hide hover media on panel-dezvoltare and panel-mentenanta while keeping hover media active on panel-design'
);
assert.equal(catCounts.design, 8, `Design category must have 8 items (found ${catCounts.design})`);
assert.equal(catCounts.dezvoltare, 8, `Dezvoltare category must have 8 items (found ${catCounts.dezvoltare})`);
assert.equal(catCounts.mentenanta, 6, `Suport și mentenanță category must have 6 items (found ${catCounts.mentenanta})`);

const stylesCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
assert.ok(stylesCss.includes('#faf8f3'), 'styles.css must include #faf8f3 warm white background');
assert.ok(
  stylesCss.includes('rgba(255, 187, 115, 0.48)'),
  'styles.css must use #FFBB73 at 48% opacity for Services hero background'
);
assert.doesNotMatch(stylesCss, /#c2856e|#9d9a67/i, 'styles.css must not use terracotta/olive page accent overrides');
assert.ok(!stylesCss.includes('.site-footer__inner'), 'styles.css must not retain obsolete .site-footer__inner');
assert.ok(!stylesCss.includes('.site-footer--fresco'), 'styles.css must not retain obsolete .site-footer--fresco');
assert.ok(!stylesCss.includes('.catalog-search__input'), 'styles.css must not retain deleted .catalog-search__input');
assert.ok(!stylesCss.includes('.selection-bar'), 'styles.css must not retain deleted .selection-bar');
assert.ok(stylesCss.includes('.service-cards-grid'), 'styles.css must style .service-cards-grid');
assert.ok(
  stylesCss.includes('.service-card') &&
  stylesCss.includes('.rfth-services-tabs') &&
  stylesCss.includes('.rfth-services-tab') &&
  stylesCss.includes('.rfth-service-item'),
  'styles.css must style service items and editorial tabs'
);
assert.ok(
  stylesCss.includes('.rfth-services-title') &&
  /\.rfth-services-title\s*\{[^}]*Montserrat/.test(stylesCss) &&
  /\.rfth-services-copy\s*\{[^}]*PT Serif/.test(stylesCss) &&
  /\.rfth-service-item\s*\{[^}]*PT Serif/.test(stylesCss) &&
  stylesCss.includes('.rfth-services-media-slot') &&
  /\.rfth-services-media-slot\s*\{[^}]*ease-in-out/.test(stylesCss) &&
  /\.rfth-services-media-img\s*\{[^}]*ease-in-out/.test(stylesCss) &&
  stylesCss.includes('dialog.modal--rfth-service') &&
  stylesCss.includes('.rfth-service-modal__cta--primary'),
  'styles.css must apply Montserrat/PT Serif, flanking hover media slots, and editorial service detail modal styles'
);
assert.ok(
  stylesCss.includes('.rfth-blog-grid') &&
  stylesCss.includes('.rfth-blog-card') &&
  stylesCss.includes('.rfth-article-cover') &&
  /\.rfth-article-cover\s*\{[^}]*height:\s*40vh;/.test(stylesCss) &&
  stylesCss.includes('.rfth-article-cover::after') &&
  /\.rfth-article-container\s*\{[^}]*width:\s*75vw;/.test(stylesCss) &&
  /\.rfth-article-header\s*\{[^}]*border-bottom:\s*1px solid #111111;/.test(stylesCss) &&
  stylesCss.includes('.rfth-article-columns') &&
  stylesCss.includes('.rfth-article-subhead') &&
  stylesCss.includes('.rfth-article-gallery') &&
  /\.rfth-article-media\s*\{[^}]*height:\s*125vh;[^}]*border-radius:\s*0;/.test(stylesCss) &&
  !stylesCss.includes('.rfth-article-gallery__row--2up'),
  'styles.css must standardize blog article 40vh tinted cover, centered 75vw 1px header line, tight 2-column prose, and 125vh raw 0-radius media'
);
assert.ok(
  stylesCss.includes('.rfth-faq-page') &&
  stylesCss.includes('.rfth-faq-tabs') &&
  stylesCss.includes('.rfth-faq-item') &&
  stylesCss.includes('.rfth-faq-question') &&
  stylesCss.includes('.rfth-faq-answer') &&
  stylesCss.includes('.rfth-faq-chevron'),
  'styles.css must include editorial FAQ page and accordion styles'
);
assert.ok(
  stylesCss.includes('grid-template-columns: 1fr auto 1fr;') &&
  stylesCss.includes('.site-nav__group--left') &&
  stylesCss.includes('.site-nav__group--right') &&
  stylesCss.includes('.nav-link--btn'),
  'styles.css must center header logo inside 1fr auto 1fr grid with left/right nav groups'
);
assert.ok(
  stylesCss.includes('.nav-link[hidden]') && stylesCss.includes('.footer-arch-link[hidden]'),
  'styles.css must ensure hidden header/footer nav links stay hidden cleanly'
);
assert.ok(
  stylesCss.includes('dialog.modal--rfth-booking') &&
  stylesCss.includes('.rfth-booking-modal__turnstile') &&
  stylesCss.includes('.rfth-booking-modal__cta'),
  'styles.css must style the global Turnstile booking dialog (#booking-dialog)'
);
const configExampleText = fs.readFileSync(path.join(root, 'config.example.js'), 'utf8');
assert.ok(
  configExampleText.includes('https://koalendar.com/e/hrelea'),
  'config.example.js must set default Koalendar bookingUrl'
);
assert.ok(
  stylesCss.includes('.rfth-about-section') &&
  stylesCss.includes('.rfth-about-reel') &&
  stylesCss.includes('.rfth-about-video-frame') &&
  stylesCss.includes('.rfth-about-clients-grid') &&
  stylesCss.includes('.rfth-about-founder'),
  'styles.css must include editorial About page sections, video reel placeholders, client wall, and founder block'
);
assert.ok(stylesCss.includes('--ease-out: cubic-bezier(0.23, 1, 0.32, 1);'), 'styles.css must use strong ease-out token');
assert.ok(stylesCss.includes('--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);'), 'styles.css must use strong ease-in-out token');
assert.ok(stylesCss.includes('@media (hover: hover) and (pointer: fine)'), 'styles.css must gate hover transforms to fine pointers');
assert.ok(stylesCss.includes('@starting-style'), 'styles.css must animate modal entry with @starting-style');
assert.ok(stylesCss.includes('clip-path'), 'styles.css must use clip-path transitions');
assert.ok(!stylesCss.includes('.wizard-stepper'), 'styles.css must not retain deleted .wizard-stepper');
assert.ok(!stylesCss.includes('.wizard-budget-row') && !stylesCss.includes('.wizard-call-inline'), 'styles.css must not retain deleted budget/call-inline wizard rules');
assert.match(stylesCss, /\.wizard-choice-grid\s*\{[^}]*flex-direction:\s*column;/, 'styles.css must stack .wizard-choice-grid vertically');
assert.ok(
  stylesCss.includes('.wizard-progress__fill') &&
  stylesCss.includes('.wizard-bubble') &&
  stylesCss.includes('dialog.modal--wizard.is-complete') &&
  stylesCss.includes('.wizard-complete__badge'),
  'styles.css must style Duolingo wizard progress bar, speech bubble, and green completion state'
);
assert.ok(!stylesCss.includes('transition: all'), 'styles.css must never use transition: all');
assert.ok(stylesCss.includes('.call-now-bar'), 'styles.css must style .call-now-bar');
assert.ok(!stylesCss.includes('.walnut-frame'), 'styles.css must not retain deleted .walnut-frame rules');
assert.ok(
  stylesCss.includes('.video-showcase__player') && stylesCss.includes('.video-showcase__video'),
  'styles.css must style frameless video player and video'
);
assert.ok(
  stylesCss.includes('.video-showcase__copy') && stylesCss.includes('.video-showcase__media'),
  'styles.css must style split video showcase columns'
);
assert.ok(
  stylesCss.includes('.about-intro') &&
  stylesCss.includes('.about-gallery') &&
  stylesCss.includes('.about-exp-row') &&
  stylesCss.includes('.about-portfolio-grid') &&
  stylesCss.includes('.about-closing'),
  'styles.css must include About Me Figma layout styles'
);
assert.ok(
  stylesCss.includes("data-active-showcase='project-1'") &&
  stylesCss.includes("data-active-showcase='project-2'") &&
  stylesCss.includes('.showcase-shell') &&
  stylesCss.includes('.curtain-section') &&
  stylesCss.includes('position: sticky;') &&
  stylesCss.includes('.curtain-sheet--black') &&
  stylesCss.includes('.rfth-manifesto') &&
  stylesCss.includes('.rfth-video-curtain') &&
  stylesCss.includes('.rfth-projects-grid') &&
  stylesCss.includes('.rfth-featured-layout') &&
  stylesCss.includes('.rfth-portfolio-grid') &&
  stylesCss.includes('.rfth-filter-pill') &&
  stylesCss.includes('.lightbox-video') &&
  stylesCss.includes('.rfth-tag') &&
  stylesCss.includes('#2940ff') &&
  stylesCss.includes('#e62b1e') &&
  stylesCss.includes('.showcase-shield') &&
  stylesCss.includes('.showcase-cursor') &&
  stylesCss.includes('.showcase-exit-hint') &&
  stylesCss.includes('.showcase-info') &&
  stylesCss.includes('.footer-scroll-top') &&
  stylesCss.includes("data-nav-theme='dark'") &&
  stylesCss.includes("data-nav-theme='light'") &&
  stylesCss.includes('site-header.is-scrolled[data-nav-theme]') &&
  stylesCss.includes('height: 70svh;') &&
  stylesCss.includes('object-fit: cover;') &&
  stylesCss.includes('--curtain-cover'),
  'styles.css must include whole-site sticky curtain stack, Run For The Hills editorial styles, and showcase stage rules'
);
assert.match(
  stylesCss,
  /\[data-nav-theme='dark'\]\s+\.brand__mascot\s*\{[^}]*background:\s*transparent;/,
  'styles.css dark-theme .brand__mascot must stay transparent for invertlogo.svg without a white circle halo'
);
const footerLandscapeMatch = stylesCss.match(/\.footer-landscape\s*\{([^}]*)\}/);
assert.ok(
  footerLandscapeMatch && /height:\s*100vh\s*;/.test(footerLandscapeMatch[1]),
  'styles.css .footer-landscape must cover full 100vh viewport height'
);
assert.ok(
  !stylesCss.includes('.showcase-live-dot') &&
  !stylesCss.includes('.showcase-bar') &&
  !stylesCss.includes('.showcase-pill-bar'),
  'styles.css must not retain removed .showcase-live-dot, .showcase-bar, or .showcase-pill-bar rules'
);
const pageHomeHeroMatch = stylesCss.match(/body\.page-home\s+\.hero\s*\{([^}]*)\}/);
assert.ok(pageHomeHeroMatch, 'styles.css must define body.page-home .hero');
assert.ok(
  !/position:\s*relative\s*;/.test(pageHomeHeroMatch[1]),
  'body.page-home .hero must not override .curtain-section position: sticky with position: relative'
);
assert.ok(!stylesCss.includes('.guide-gallery') && !stylesCss.includes('.guide-masonry'), 'styles.css must not retain deleted guide styles');
assert.ok(!stylesCss.includes('.device-frame__bar'), 'styles.css must not retain obsolete .device-frame__bar');
assert.ok(!stylesCss.includes('.museum-plaque'), 'styles.css must not retain obsolete .museum-plaque');
assert.ok(stylesCss.includes('.hero-painting-reveal'), 'styles.css must style .hero-painting-reveal');
assert.ok(stylesCss.includes('radial-gradient'), 'styles.css must use radial-gradient mask for hover reveal');
assert.ok(stylesCss.includes('position: fixed;'), 'styles.css .site-header must be fixed over hero');
assert.ok(stylesCss.includes('background: transparent;'), 'styles.css .site-header must be fully transparent over hero');
assert.ok(!stylesCss.includes('backdrop-filter: blur(12px)'), 'styles.css .site-header must not use a glass blur backdrop');
assert.ok(
  stylesCss.includes('.site-header.is-scrolled') && stylesCss.includes('background: #ffffff;') && stylesCss.includes('color: #000000;'),
  'styles.css must switch global .site-header.is-scrolled to solid white background and black text'
);

const heroWaveJs = fs.readFileSync(path.join(root, 'hero-wave.js'), 'utf8');
assert.ok(heroWaveJs.includes('#000000'), 'hero-wave.js must use black #000000 dot color');

// 2. Validate Supabase schema security invariants & gitignore
const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
assert.match(gitignore, /^config\.js$/m, '.gitignore must ignore config.js');
assert.match(gitignore, /^\.env$/m, '.gitignore must ignore .env');
assert.ok(fs.existsSync(path.join(root, 'config.example.js')), 'Missing config.example.js template');

const sql = fs.readFileSync(path.join(root, 'supabase', 'schema.sql'), 'utf8');
assert.match(sql, /alter table public\.leads enable row level security/i, 'leads must enable RLS');
assert.match(sql, /alter table public\.analytics_events enable row level security/i, 'analytics_events must enable RLS');
assert.match(sql, /grant insert on public\.leads to anon/i, 'anon must have INSERT on leads');
assert.doesNotMatch(sql, /grant select on public\.leads to anon/i, 'anon must NOT have SELECT on leads');
assert.match(sql, /security_invoker\s*=\s*true/i, 'funnel view must use security_invoker = true');

const verifyEdgeFnPath = path.join(root, 'supabase', 'functions', 'verify-turnstile', 'index.ts');
assert.ok(fs.existsSync(verifyEdgeFnPath), 'Missing supabase/functions/verify-turnstile/index.ts');
const verifyEdgeFn = fs.readFileSync(verifyEdgeFnPath, 'utf8');
assert.ok(
  verifyEdgeFn.includes('TURNSTILE_SECRET_KEY') &&
  verifyEdgeFn.includes('https://challenges.cloudflare.com/turnstile/v0/siteverify') &&
  verifyEdgeFn.includes('https://koalendar.com/e/hrelea'),
  'verify-turnstile Edge Function must validate tokens with TURNSTILE_SECRET_KEY against Cloudflare siteverify'
);
const supabaseConfigPath = path.join(root, 'supabase', 'config.toml');
assert.ok(fs.existsSync(supabaseConfigPath), 'Missing supabase/config.toml');
const supabaseConfig = fs.readFileSync(supabaseConfigPath, 'utf8');
assert.ok(
  supabaseConfig.includes('[functions.verify-turnstile]') && supabaseConfig.includes('verify_jwt = false'),
  'supabase/config.toml must configure anonymous verify-turnstile Edge Function access'
);

// 3. Unit-test pure JS helpers, sanitization, 4-step wizard & Call Now from script.js
assert.equal(sanitizePlan('site-corporate'), 'site-corporate');
assert.equal(sanitizePlan('unknown-tier'), 'general');

assert.equal(sanitizeText('  <script>alert(1)</script>Salut\u0007   lume  ', 100), 'alert(1)Salut lume');
assert.equal(sanitizeText('javascript:alert(1) test', 100), 'alert(1) test');
assert.equal(sanitizeEmail('  David.Popescu@EXAMPLE.COM  '), 'david.popescu@example.com');
assert.equal(sanitizeEmail('invalid..email@example.com'), '');
assert.equal(sanitizeEmail('not-an-email'), '');
assert.equal(sanitizePhone(' +40 (722) 123-456 '), '+40722123456');
assert.equal(sanitizePhone('0722 123 456'), '0722123456');
assert.equal(sanitizePhone('12345'), '');
assert.equal(sanitizePhone('+40abc123456'), '');
assert.equal(deriveLeadNameFromEmail('david.popescu@hrldev.ro'), 'Lead david popescu');

assert.equal(inferPlanFromSelection([{ label: 'Aplicație Web Custom', category: 'dezvoltare', plan: 'aplicatie-web' }]), 'aplicatie-web');
assert.equal(
  inferPlanFromSelection([{ label: 'Magazin Online (E-Commerce)', category: 'dezvoltare', plan: 'site-corporate' }]),
  'site-corporate'
);
assert.equal(
  inferPlanFromSelection([{ label: 'Site de Prezentare', category: 'dezvoltare', plan: 'pagina-prezentare' }]),
  'pagina-prezentare'
);
assert.equal(inferPlanFromSelection([{ label: 'Hosting Administrat & SSL', category: 'mentenanta', plan: 'suport' }]), 'suport');
assert.equal(inferPlanFromSelection([{ label: 'Design UI/UX Website', category: 'design', plan: 'consultatie' }]), 'consultatie');

const validServiceWizard = validateLeadWizard(
  {
    category: 'design',
    service: 'Design UI/UX Website',
    callDays: ['Luni', 'Miercuri', 'InvalidDay'],
    callIntervals: ['09:00 – 12:00', 'InvalidSlot'],
    email: '  CLIENT@Firma.RO ',
    phone: '+40 722 111 222',
    plan: 'consultatie',
    turnstileToken: 'turnstile-valid-token-12345',
    elapsedMs: 5200,
    company_url: '',
  },
  { requireTurnstile: true, minFillMs: 2500 }
);
assert.equal(validServiceWizard.valid, true);
assert.equal(validServiceWizard.spam, false);
assert.equal(validServiceWizard.cleaned.category, 'design');
assert.equal(validServiceWizard.cleaned.pack, null);
assert.deepEqual(validServiceWizard.cleaned.callDays, ['Luni', 'Miercuri']);
assert.deepEqual(validServiceWizard.cleaned.callIntervals, ['09:00 – 12:00']);
assert.equal(validServiceWizard.cleaned.email, 'client@firma.ro');
assert.equal(validServiceWizard.cleaned.phone, '+40722111222');

const serviceMsg = formatWizardLeadMessage(validServiceWizard.cleaned);
assert.ok(serviceMsg.includes('Categorie: Design'));
assert.ok(!serviceMsg.includes('Buget'));
assert.ok(serviceMsg.includes('Zile apel: Luni, Miercuri'));
assert.ok(serviceMsg.includes('Interval orar: 09:00 – 12:00'));
assert.ok(serviceMsg.length <= 2000);

const validPackWizard = validateLeadWizard(
  {
    category: 'pachete',
    pack: 'Pachet Business Complet',
    callDays: ['Joi'],
    callIntervals: ['15:00 – 18:00'],
    email: 'pack@firma.ro',
    phone: '0722111222',
    plan: 'site-corporate',
    turnstileToken: 'turnstile-valid-token-12345',
    elapsedMs: 4100,
  },
  { requireTurnstile: true }
);
assert.equal(validPackWizard.valid, true);
assert.equal(validPackWizard.cleaned.pack, 'Pachet Business Complet');
assert.ok(formatWizardLeadMessage(validPackWizard.cleaned).includes('Pachet: Pachet Business Complet'));

const badWizardMissing = validateLeadWizard(
  {
    category: 'dezvoltare',
    callDays: [],
    callIntervals: [],
    email: 'bad',
    phone: '123',
    turnstileToken: '',
    elapsedMs: 4000,
    company_url: '',
  },
  { requireTurnstile: true }
);
assert.equal(badWizardMissing.valid, false);
assert.ok(badWizardMissing.errors.days);
assert.ok(badWizardMissing.errors.intervals);
assert.ok(badWizardMissing.errors.email);
assert.ok(badWizardMissing.errors.phone);
assert.ok(badWizardMissing.errors.turnstile);

const badPackWizard = validateLeadWizard({
  category: 'pachete',
  pack: 'Unknown Pack',
  callDays: ['Luni'],
  callIntervals: ['09:00 – 12:00'],
  email: 'ok@firma.ro',
  phone: '+40722111222',
  elapsedMs: 3500,
});
assert.equal(badPackWizard.valid, false);
assert.ok(badPackWizard.errors.pack);

const fastBotWizard = validateLeadWizard(
  {
    category: 'design',
    callDays: ['Luni'],
    callIntervals: ['09:00 – 12:00'],
    email: 'bot@example.com',
    phone: '+40722111222',
    elapsedMs: 300,
  },
  { minFillMs: 2500 }
);
assert.equal(fastBotWizard.valid, false);
assert.equal(fastBotWizard.spam, true);
assert.equal(fastBotWizard.reason, 'too_fast');
assert.equal(resolveHeaderLogo('#000000'), 'assets/invertlogo.svg', 'Black #000000 background must use invertlogo.svg');
assert.equal(resolveHeaderLogo('#000'), 'assets/invertlogo.svg', 'Black #000 background must use invertlogo.svg');
assert.equal(resolveHeaderLogo('black'), 'assets/invertlogo.svg', 'Named black background must use invertlogo.svg');
assert.equal(resolveHeaderLogo('#ffffff'), 'assets/clear%20glasses.svg', 'White background must use clear glasses.svg');
assert.equal(resolveHeaderLogo('transparent'), 'assets/clear%20glasses.svg', 'Transparent background must use clear glasses.svg');
assert.equal(resolveHeaderLogo('#2940ff'), 'assets/clear%20glasses.svg', 'Blue showcase background must use clear glasses.svg');
assert.equal(resolveHeaderLogo('#e62b1e'), 'assets/clear%20glasses.svg', 'Red showcase background must use clear glasses.svg');
assert.equal(resolveHeaderLogo(''), 'assets/clear%20glasses.svg', 'Empty background safely defaults to clear glasses.svg');

assert.equal(DEFAULT_BOOKING_URL, 'https://koalendar.com/e/hrelea');
assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: '',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '1x00000000000000000000AA',
    turnstileToken: '',
    serverVerified: false,
    isFileProtocol: false,
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: true, requireServerVerify: true, canProceed: false },
  'Booking gate on HTTP/HTTPS must require Turnstile token and server validation before Koalendar redirect'
);
assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: 'https://koalendar.com/e/hrelea',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '1x00000000000000000000AA',
    turnstileToken: 'tok_verified_123',
    serverVerified: false,
    isFileProtocol: false,
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: true, requireServerVerify: true, canProceed: false },
  'Client token alone must NOT bypass server verification when Supabase is configured'
);
assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: 'https://koalendar.com/e/hrelea',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '1x00000000000000000000AA',
    turnstileToken: 'tok_verified_123',
    serverVerified: true,
    isFileProtocol: false,
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: true, requireServerVerify: true, canProceed: true },
  'Booking gate allows Koalendar redirect once server siteverify succeeds'
);
assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: 'javascript:alert(1)',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '1x00000000000000000000AA',
    turnstileToken: 'ok',
    serverVerified: false,
    isFileProtocol: true,
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: false, requireServerVerify: false, canProceed: true },
  'Unsafe URLs fall back to Koalendar https URL and local file:// preview unlocks manual click'
);

assert.equal(isLocalPreviewOrigin('file:', ''), true, 'file: protocol is local preview');
assert.equal(isLocalPreviewOrigin('http:', '127.0.0.1'), true, '127.0.0.1 is local preview');
assert.equal(isLocalPreviewOrigin('http:', 'localhost'), true, 'localhost is local preview');
assert.equal(isLocalPreviewOrigin('http:', '::1'), true, '::1 is local preview');
assert.equal(isLocalPreviewOrigin('https:', 'hrldev.ro'), false, 'Production hrldev.ro is NOT local preview');
assert.equal(isLocalPreviewOrigin('https:', 'www.hrldev.ro'), false, 'Production www.hrldev.ro is NOT local preview');

assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: 'https://koalendar.com/e/hrelea',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '0x4AAAAAAGzMPWazlul-uByR',
    turnstileToken: '',
    serverVerified: false,
    hostname: '127.0.0.1',
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: false, requireServerVerify: false, canProceed: true },
  '127.0.0.1 local dev preview bypasses production Turnstile hostname restriction cleanly'
);
assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: 'https://koalendar.com/e/hrelea',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '0x4AAAAAAGzMPWazlul-uByR',
    turnstileToken: '',
    serverVerified: false,
    hostname: '127.0.0.1',
    enableTurnstileOnLocalhost: true,
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: true, requireServerVerify: true, canProceed: false },
  'Explicit enableTurnstileOnLocalhost enforces Turnstile even on 127.0.0.1'
);
assert.deepEqual(
  resolveBookingGateState({
    bookingUrl: 'https://koalendar.com/e/hrelea',
    supabaseUrl: 'https://demo.supabase.co',
    turnstileSiteKey: '0x4AAAAAAGzMPWazlul-uByR',
    turnstileToken: '',
    serverVerified: false,
    hostname: 'hrldev.ro',
  }),
  { url: 'https://koalendar.com/e/hrelea', requireTurnstile: true, requireServerVerify: true, canProceed: false },
  'Production domain hrldev.ro always enforces Turnstile and server siteverify'
);

assert.ok(
  formatTurnstileError('110200').includes('110200') && formatTurnstileError('110200').includes('Cloudflare'),
  'formatTurnstileError(110200) must clearly identify unauthorized domain'
);
assert.ok(
  formatTurnstileError('200500').includes('200500'),
  'formatTurnstileError(200500) must surface error code for blocked widget iframe'
);
assert.equal(formatTurnstileError(''), 'Verificarea Turnstile a eșuat. Reîncearcă.');

assert.equal(buildTurnstileVerifyRequest({ supabaseUrl: '' }, 'tok', 'booking'), null, 'Missing supabaseUrl returns null');
assert.equal(buildTurnstileVerifyRequest({ supabaseUrl: 'https://demo.supabase.co' }, '', 'booking'), null, 'Missing token returns null');
const pubVerifyReq = buildTurnstileVerifyRequest(
  { supabaseUrl: 'https://demo.supabase.co/', supabaseAnonKey: 'sb_publishable_abc123' },
  'cf_tok_1',
  'booking'
);
assert.equal(pubVerifyReq.url, 'https://demo.supabase.co/functions/v1/verify-turnstile');
assert.equal(pubVerifyReq.options.headers.apikey, 'sb_publishable_abc123');
assert.equal(pubVerifyReq.options.headers.Authorization, undefined, 'sb_publishable_* keys must not be sent as Bearer JWT');
assert.equal(JSON.parse(pubVerifyReq.options.body).token, 'cf_tok_1');
const jwtVerifyReq = buildTurnstileVerifyRequest(
  { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'eyJhbGciOiJIUzI1NiJ9.payload.sig', turnstileVerifyFunction: 'custom-verify' },
  'cf_tok_2',
  'lead_wizard'
);
assert.equal(jwtVerifyReq.url, 'https://demo.supabase.co/functions/v1/custom-verify');
assert.equal(jwtVerifyReq.options.headers.Authorization, 'Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig');

assert.equal(
  resolveNextPreviewSlot(null, '', '', 'design-identitate'),
  'left',
  'First hovered service must appear on left'
);
assert.equal(
  resolveNextPreviewSlot('left', 'design-identitate', '', 'design-ui-ux'),
  'right',
  'Second hovered service must appear on right while first lingers'
);
assert.equal(
  resolveNextPreviewSlot('right', 'design-identitate', 'design-ui-ux', 'design-landing'),
  'left',
  'Third hovered service must replace left while second lingers on right'
);
assert.equal(
  resolveNextPreviewSlot('left', 'design-landing', 'design-ui-ux', 'design-redesign'),
  'right',
  'Fourth hovered service must replace right while third lingers on left'
);
assert.equal(
  resolveNextPreviewSlot('right', 'design-landing', 'design-ui-ux', 'design-landing'),
  'left',
  'Re-hovering a service already visible on left keeps it on left'
);

const svcDetail = buildServiceDetail({
  id: 'dev-prezentare',
  title: 'Site de Prezentare',
  category: 'dezvoltare',
  plan: 'pagina-prezentare',
  price: '890 RON',
  desc: 'Website rapid custom.',
  deliverables: 'Cod custom|Integrare SEO|Proprietate 100%',
  media: 'assets/portfolio/05-agency-intro.jpg',
});
assert.equal(svcDetail.categoryLabel, 'Dezvoltare');
assert.equal(svcDetail.price, '890 RON');
assert.equal(svcDetail.media, 'assets/portfolio/05-agency-intro.jpg');
assert.deepEqual(svcDetail.deliverables, ['Cod custom', 'Integrare SEO', 'Proprietate 100%']);
const svcFallback = buildServiceDetail({});
assert.equal(svcFallback.price, '');
assert.ok(svcFallback.deliverables.length >= 2);
assert.equal(shouldShowServiceHoverMedia('design', false), true);
assert.equal(shouldShowServiceHoverMedia('design', true), false);
assert.equal(shouldShowServiceHoverMedia('dezvoltare', false), false);
assert.equal(shouldShowServiceHoverMedia('dezvoltare', true), false);
assert.equal(shouldShowServiceHoverMedia('mentenanta', false), false);
assert.equal(shouldShowServiceHoverMedia('mentenanta', true), false);

// Timezone-accurate Bucharest Call Now availability tests
const sched = { startHour: 9, endHour: 19, days: [1, 2, 3, 4, 5], timezone: 'Europe/Bucharest' };
// 2026-11-24 is Tuesday: 12:00 UTC = 14:00 EET (open); 19:30 UTC = 21:30 EET (closed)
assert.equal(getCallAvailability(new Date('2026-11-24T12:00:00Z'), sched).isOpen, true);
assert.equal(getCallAvailability(new Date('2026-11-24T19:30:00Z'), sched).isOpen, false);
// 2026-11-22 is Sunday: 10:00 UTC = 12:00 EET (weekend closed)
assert.equal(getCallAvailability(new Date('2026-11-22T10:00:00Z'), sched).isOpen, false);

// Global fixed header glass-on-hero -> solid-white past-hero detection
assert.equal(isHeaderPastHero(420, 88, 100), false, 'Header on hero must remain transparent glass');
assert.equal(isHeaderPastHero(88, 88, 520), true, 'Header at hero bottom boundary must turn solid white');
assert.equal(isHeaderPastHero(-40, 88, 650), true, 'Header scrolled past hero must stay solid white');
assert.equal(isHeaderPastHero(null, 88, 0), false, 'Fallback without hero should not mark scrolled at top');
assert.equal(isHeaderPastHero(null, 88, 30), true, 'Fallback without hero should mark scrolled below 12px');

// Whole-site Run For The Hills sticky curtain top offset math
assert.equal(computeStickyTop(700, 900), 0, 'Short section pins cleanly at top: 0');
assert.equal(computeStickyTop(900, 900), 0, '100vh section pins cleanly at top: 0');
assert.equal(
  computeStickyTop(2200, 900),
  -1300,
  'Tall section scrolls smoothly down to its bottom edge before pinning over next sheet'
);
assert.equal(computeStickyTop(NaN, 900), 0, 'Invalid section height falls back to 0');
assert.equal(computeStickyTop(900, 0), 0, 'Invalid viewport height falls back to 0');

assert.equal(computeCurtainCover(900, 900), 0, 'Next sheet below viewport yields 0 cover');
assert.equal(computeCurtainCover(450, 900), 0.5, 'Next sheet halfway up viewport yields 0.5 cover');
assert.equal(computeCurtainCover(0, 900), 1, 'Next sheet at top of viewport yields 1 cover');
assert.equal(computeCurtainCover(-200, 900), 1, 'Cover clamps at 1 when scrolled past');
assert.equal(computeCurtainCover(1200, 900), 0, 'Cover clamps at 0 before sheet enters viewport');
assert.equal(computeCurtainCover(NaN, 900), 0, 'Invalid nextTop falls back to 0');
assert.equal(computeCurtainCover(400, 0), 0, 'Invalid viewport height falls back to 0');

assert.equal(matchesPortfolioFilter('arta branding', 'all'), true, 'Filter "all" matches any project');
assert.equal(matchesPortfolioFilter('arta branding', 'arta'), true, 'Exact token matches');
assert.equal(matchesPortfolioFilter('arta branding', 'BRANDING'), true, 'Filter matching is case-insensitive');
assert.equal(matchesPortfolioFilter('arta branding', 'fashion'), false, 'Unlisted category does not match');
assert.equal(matchesPortfolioFilter('', 'branding'), false, 'Empty category list does not match named filter');

assert.deepEqual(
  computeShowcaseCursorPos(250, 320, { left: 100, top: 200, width: 800, height: 600 }),
  { x: 150, y: 120 },
  'Cursor coordinates map relative to showcase shell'
);
assert.deepEqual(
  computeShowcaseCursorPos(1200, -20, { left: 100, top: 200, width: 800, height: 600 }),
  { x: 800, y: 0 },
  'Cursor coordinates clamp to shell boundaries'
);
assert.deepEqual(
  computeShowcaseCursorPos(NaN, 100, null),
  { x: 0, y: 0 },
  'Invalid cursor inputs safely fall back to origin'
);

assert.deepEqual(
  resolveNavSurface(
    [
      { top: 0, bottom: 900, bg: 'transparent', theme: 'dark' },
      { top: 20, bottom: 920, bg: '#ffffff', theme: 'light' },
    ],
    44
  ),
  { bg: '#ffffff', theme: 'light' },
  'Higher-z-index overlapping curtain wins over pinned background section'
);
assert.deepEqual(
  resolveNavSurface(
    [
      { top: -900, bottom: 0, bg: '#000000', theme: 'dark' },
      { top: 0, bottom: 800, bg: '#2940ff', theme: 'dark' },
    ],
    44
  ),
  { bg: '#2940ff', theme: 'dark' },
  'Active showcase stage sets matching hard background and theme'
);
assert.deepEqual(
  resolveNavSurface([], 44),
  { bg: '', theme: '' },
  'Empty surface list returns safe default'
);

assert.equal(
  resolveServicesTab(['design', 'dezvoltare', 'mentenanta'], 'dezvoltare'),
  'dezvoltare',
  'Valid services tab resolves cleanly'
);
assert.equal(
  resolveServicesTab(['design', 'dezvoltare', 'mentenanta'], 'MENTENANTA'),
  'mentenanta',
  'Services tab matching is case-insensitive'
);
assert.equal(
  resolveServicesTab(['design', 'dezvoltare', 'mentenanta'], 'unknown'),
  'design',
  'Unknown tab safely falls back to first category tab'
);

const formattedMsg = formatLeadMessageWithServices('Doresc o estimare.', ['UI/UX design', 'SEO']);
assert.ok(formattedMsg.startsWith('Servicii selectate: UI/UX design, SEO\n\nDoresc o estimare.'));
const cappedMsg = formatLeadMessageWithServices('x'.repeat(2500), ['Service A', 'Service B']);
assert.ok(cappedMsg.length <= 2000, `Formatted lead message exceeded 2000 chars (${cappedMsg.length})`);

const attr = extractAttribution('?utm_source=google&utm_medium=cpc&utm_campaign=launch', 'https://google.ro', '/servicii.html');
assert.equal(attr.utm_source, 'google');
assert.equal(attr.utm_medium, 'cpc');
assert.equal(attr.utm_campaign, 'launch');
assert.equal(attr.landing_page, '/servicii.html');

const validLead = validateLeadForm({
  name: '  David Popescu  ',
  email: 'david@example.com',
  phone: '+40700000000',
  plan: 'site-corporate',
  message: 'Avem nevoie de un site corporate custom.',
  company_url: '',
});
assert.equal(validLead.valid, true);
assert.equal(validLead.spam, false);
assert.equal(validLead.cleaned.name, 'David Popescu');
assert.equal(validLead.cleaned.plan, 'site-corporate');

const badLead = validateLeadForm({
  name: 'A',
  email: 'not-an-email',
  message: 'Hi',
  company_url: '',
});
assert.equal(badLead.valid, false);
assert.ok(badLead.errors.name && badLead.errors.email && badLead.errors.message);

const spamLead = validateLeadForm({
  name: 'Bot',
  email: 'bot@spam.test',
  message: 'Buy links now please',
  company_url: 'https://spam.example',
});
assert.equal(spamLead.valid, false);
assert.equal(spamLead.spam, true);

assert.equal(buildSupabaseRequest({ supabaseUrl: '', supabaseAnonKey: '' }, 'leads', {}), null);

const leadReq = buildSupabaseRequest(
  { supabaseUrl: 'https://demo.supabase.co/', supabaseAnonKey: 'eyJ-legacy-jwt' },
  'leads',
  { name: 'Test' }
);
assert.equal(leadReq.url, 'https://demo.supabase.co/rest/v1/leads');
assert.equal(leadReq.options.headers.Prefer, 'return=minimal');
assert.equal(leadReq.options.headers.apikey, 'eyJ-legacy-jwt');
assert.equal(leadReq.options.headers.Authorization, 'Bearer eyJ-legacy-jwt');
assert.equal(leadReq.options.keepalive, false);

const pubKeyReq = buildSupabaseRequest(
  { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'sb_publishable_test123' },
  'leads',
  { name: 'Test' }
);
assert.equal(pubKeyReq.options.headers.apikey, 'sb_publishable_test123');
assert.equal(pubKeyReq.options.headers.Authorization, undefined, 'sb_publishable_* must not be sent as Bearer JWT');

const eventReq = buildSupabaseRequest(
  { supabaseUrl: 'https://demo.supabase.co', supabaseAnonKey: 'sb_publishable_test123' },
  'analytics_events',
  { event_name: 'page_view' }
);
assert.equal(eventReq.options.keepalive, true);

// 4. Unit-test hero-wave.js Creation of Adam hands heightmap & morph math
const leftWristDensity = sampleHandsMask(0.08, 0.62);
const rightHandDensity = sampleHandsMask(0.82, 0.58);
const skyDensity = sampleHandsMask(0.5, 0.12);
assert.ok(leftWristDensity > 0.5, `Left wrist/hand should have strong density (got ${leftWristDensity})`);
assert.ok(rightHandDensity > 0.5, `Right hand should have strong density (got ${rightHandDensity})`);
assert.ok(skyDensity < 0.05, `Upper background sky must stay clear (got ${skyDensity})`);

let minD = Infinity;
let maxD = -Infinity;
for (let y = 0; y <= 10; y++) {
  for (let x = 0; x <= 20; x++) {
    const d = sampleWaveDensity(x / 20, y / 10, 0.5, null);
    assert.ok(Number.isFinite(d) && d >= 0 && d <= 1, `Wave density out of range: ${d}`);
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  }
}
assert.ok(maxD > 0.5, `Hands hero should produce clear dots at t=0.5 (max=${maxD})`);

// Headline text zone stays subtle/readable while hands dissolve and morph cleanly across cycle
const textZone = sampleWaveDensity(0.5, 0.19, 6.2, null);
assert.ok(textZone < 0.25, `Headline clear-zone should stay readable (got ${textZone})`);

const handsFrame = sampleWaveDensity(0.75, 0.62, 0.5, null);
const waveFrame = sampleWaveDensity(0.5, 0.56, 6.2, null);
assert.notEqual(handsFrame, waveFrame, 'Wave density must morph between hands and flowing wave states');
assert.ok(waveFrame > 0.15, `Flowing wave phase (t=6.2) should produce active halftone wave dots (got ${waveFrame})`);

const handsHoverPtr = { x: 0.75, y: 0.62, active: true, strength: 1, radiusX: 0.12, radiusY: 0.22 };
assert.equal(
  sampleWaveDensity(0.75, 0.62, 0.5, handsHoverPtr),
  0,
  'Creation of Adam halftone dots must clear inside hover reveal lens'
);
assert.ok(
  sampleWaveDensity(0.08, 0.62, 0.5, handsHoverPtr) > 0.4,
  'Creation of Adam dots outside cursor lens must stay visible'
);

// 5. Unit-test hero-wave.js Van Gogh Starry Night (1889) dots & authentic palette
assert.ok(Array.isArray(STARRY_BUCKETS) && STARRY_BUCKETS.length >= 13, 'STARRY_BUCKETS must define Van Gogh pigment tiers including peak sparkle glint');
const starryPalette = STARRY_BUCKETS.map((b) => b.fill.toUpperCase());
for (const hex of ['#0D1B3E', '#234B8E', '#5E9AD4', '#172C24', '#F4CE52', '#FFF5B8', '#FFFDF0']) {
  assert.ok(starryPalette.includes(hex), `STARRY_BUCKETS must include authentic Van Gogh color ${hex}`);
}
assert.ok(Array.isArray(STARRY_STARS) && STARRY_STARS.length >= 10, 'STARRY_STARS must define real star positions for sparkles');

let venusMinSpark = 1;
let venusMaxSpark = 0;
let venusPeakT = 0;
let venusLowT = 0;
for (let step = 0; step <= 48; step++) {
  const ts = (step / 48) * 12;
  const s = sampleStarrySparkle(0.356, 0.526, ts);
  if (s < venusMinSpark) {
    venusMinSpark = s;
    venusLowT = ts;
  }
  if (s > venusMaxSpark) {
    venusMaxSpark = s;
    venusPeakT = ts;
  }
}
assert.ok(venusMinSpark < 0.15, `Venus star sparkle trough should dim (<0.15, got ${venusMinSpark})`);
assert.ok(venusMaxSpark > 0.75, `Venus star sparkle peak should glint (>0.75, got ${venusMaxSpark})`);
const venusPeakDot = sampleStarryNightDot(0.356, 0.526, venusPeakT, null);
const venusLowDot = sampleStarryNightDot(0.356, 0.526, venusLowT, null);
assert.ok(
  venusPeakDot && ['#FFF5B8', '#FFFDF0'].includes(venusPeakDot.fill),
  `Venus peak dot must shine bright starlight (#FFF5B8/#FFFDF0, got ${venusPeakDot && venusPeakDot.fill})`
);
assert.notEqual(
  venusPeakDot.bucket,
  venusLowDot && venusLowDot.bucket,
  'Venus halftone dot must visibly transition between starlight sparkle peak and rest'
);

const moonDot = sampleStarryNightDot(0.87, 0.21, 0.5, null);
assert.ok(moonDot && ['#FFF5B8', '#F4CE52', '#E5A93B'].includes(moonDot.fill), `Moon core must be warm gold/cream (got ${moonDot && moonDot.fill})`);

const cypressDot = sampleStarryNightDot(0.2, 0.72, 0.5, null);
assert.ok(cypressDot && ['#0B1618', '#172C24', '#294435'].includes(cypressDot.fill), `Cypress tree must use dark pine tones (got ${cypressDot && cypressDot.fill})`);

const swirlA = sampleStarryNightDot(0.48, 0.37, 0.5, null);
const swirlB = sampleStarryNightDot(0.48, 0.37, 4.5, null);
assert.ok(swirlA && swirlB, 'Sky wind vortex zone must emit visible dots');
assert.ok(['#0D1B3E', '#172E5C', '#234B8E', '#3268B2', '#5E9AD4', '#93C4E8'].includes(swirlA.fill), `Sky swirl must use Starry Night blues (got ${swirlA.fill})`);
assert.notEqual(swirlA.bucket, swirlB.bucket, 'Starry Night sky swirls must animate over time');

let waveDiffCount = 0;
for (let x = 3; x <= 9; x++) {
  const restSample = sampleStarryNightDot(x / 10, 0.38, 0.5, null, 1440, 700);
  const waveSample = sampleStarryNightDot(x / 10, 0.38, 6.2, null, 1440, 700);
  if ((restSample && restSample.bucket) !== (waveSample && waveSample.bucket)) {
    waveDiffCount++;
  }
}
assert.ok(waveDiffCount >= 2, `Services-style wave surge (t=6.2) must shift sky ribbons compared to crisp rest (t=0.5), got ${waveDiffCount} shifts`);

const hoverPtr = { x: 0.48, y: 0.37, active: true, strength: 1, radiusX: 0.12, radiusY: 0.22 };
assert.equal(
  sampleStarryNightDot(0.48, 0.37, 0.5, hoverPtr),
  null,
  'Starry Night halftone dots must clear inside hover reveal lens'
);
const outerMoonDot = sampleStarryNightDot(0.87, 0.21, 0.5, hoverPtr);
assert.ok(
  outerMoonDot && ['#FFF5B8', '#F4CE52', '#E5A93B'].includes(outerMoonDot.fill),
  'Moon dots outside cursor lens must stay visible'
);

for (let y = 0; y <= 12; y++) {
  for (let x = 0; x <= 20; x++) {
    const dot = sampleStarryNightDot(x / 20, y / 12, 1.2, null);
    if (dot !== null) {
      assert.ok(Number.isInteger(dot.bucket) && dot.bucket >= 0 && dot.bucket < STARRY_BUCKETS.length);
    }
  }
}

// 6. Unit-test hero-wave.js antique carved old walnut frame dot animation
assert.ok(Array.isArray(WALNUT_BUCKETS) && WALNUT_BUCKETS.length >= 9, 'WALNUT_BUCKETS must define walnut & gilt tones');
const walnutPalette = WALNUT_BUCKETS.map((b) => b.fill.toUpperCase());
for (const hex of ['#1A0E08', '#3D2314', '#6B4126', '#DFB86B']) {
  assert.ok(walnutPalette.includes(hex), `WALNUT_BUCKETS must include antique walnut/gilt pigment ${hex}`);
}
assert.equal(sampleWalnutFrameDot(0.5, 0.5, 0.4, null, 0.06, 0.095), null, 'Walnut frame center aperture must stay clear for video');

const frameRailA = sampleWalnutFrameDot(0.5, 0.04, 0.4, null, 0.06, 0.095);
const frameRailB = sampleWalnutFrameDot(0.5, 0.04, 5.4, null, 0.06, 0.095);
const frameCorner = sampleWalnutFrameDot(0.03, 0.03, 0.4, null, 0.06, 0.095);
assert.ok(frameRailA && frameRailB && frameCorner, 'Walnut frame rails and miter corners must emit visible dots');
assert.notEqual(frameRailA.bucket, frameRailB.bucket, 'Walnut frame grain/spotlight sheen must animate over time');

console.log(`ALL CHECKS PASSED: ${PAGES.length} HTML pages, links/anchors, Supabase RLS SQL, script.js helpers, hero-wave.js math.`);
