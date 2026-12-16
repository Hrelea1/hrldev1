/* ==========================================================================
   HrlDEV — Shared Vanilla JS (Navigation, Reveals, Modals, Supabase Client)
   Zero dependencies; classic script compatible with both HTTP and file://.
   ========================================================================== */

(function () {
  'use strict';

  const ALLOWED_PLANS = new Set([
    'general',
    'consultatie',
    'pagina-prezentare',
    'site-corporate',
    'aplicatie-web',
    'suport',
  ]);

  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  const COOLDOWN_MS = 15000;
  const WIZARD_COOLDOWN_MS = 30000;
  const WIZARD_SESSION_LIMIT = 5;
  const COOLDOWN_KEY = 'hrldev_last_lead_at';
  const SESSION_COUNT_KEY = 'hrldev_session_lead_count';
  const SESSION_KEY = 'hrldev_session_attr';
  const CONSULT_FALLBACK_SERVICE = 'Consultanță pentru alegerea serviciului';
  const DEFAULT_BOOKING_URL = 'https://koalendar.com/e/hrelea';

  const ALLOWED_CATEGORIES = new Set(['design', 'dezvoltare', 'mentenanta', 'pachete']);

  const ALLOWED_PACKS = new Set([
    'Pachet Start Digital',
    'Pachet Business Complet',
    'Pachet E-Commerce Launch',
    'Pachet Scale & Automatizare',
  ]);

  const ALLOWED_CALL_DAYS = new Set([
    'Luni',
    'Marți',
    'Miercuri',
    'Joi',
    'Vineri',
    'Sâmbătă',
  ]);

  const ALLOWED_CALL_INTERVALS = new Set([
    '09:00 – 12:00',
    '12:00 – 15:00',
    '15:00 – 18:00',
    '18:00 – 20:00',
  ]);

  /* ---------- Pure Helpers (also unit-tested in verify.mjs) ---------- */

  function sanitizePlan(value) {
    const slug = String(value || '').trim().toLowerCase();
    return ALLOWED_PLANS.has(slug) ? slug : 'general';
  }

  function sanitizeText(value, maxLen) {
    const limit = typeof maxLen === 'number' && maxLen > 0 ? maxLen : 500;
    return String(value == null ? '' : value)
      .normalize('NFC')
      .replace(/[\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g, ' ')
      .replace(/<[^>]*>/g, '')
      .replace(/[<>]/g, '')
      .replace(/\b(?:javascript|vbscript|data):/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, limit);
  }

  function sanitizeEmail(value) {
    const clean = sanitizeText(value, 200).toLowerCase();
    if (!clean || clean.length > 200 || clean.includes('..') || !EMAIL_RE.test(clean)) {
      return '';
    }
    return clean;
  }

  function sanitizePhone(value) {
    const raw = sanitizeText(value, 40);
    if (!raw || /[^\d+\s().-]/.test(raw)) return '';
    const hasPlus = raw.startsWith('+');
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 15) return '';
    const normalized = (hasPlus ? '+' : '') + digits;
    return normalized.length <= 30 ? normalized : '';
  }

  function deriveLeadNameFromEmail(email) {
    const localRaw = String(email || '').split('@')[0].replace(/[._+-]+/g, ' ');
    const cleanLocal = sanitizeText(localRaw, 80) || 'Client';
    return `Lead ${cleanLocal}`.slice(0, 120);
  }

  function inferPlanFromSelection(items) {
    if (!Array.isArray(items) || !items.length) return 'consultatie';
    const explicit = items.map((it) => it && it.plan).filter(Boolean);
    if (explicit.includes('aplicatie-web')) return 'aplicatie-web';
    if (explicit.includes('site-corporate')) return 'site-corporate';
    if (explicit.includes('pagina-prezentare')) return 'pagina-prezentare';
    if (explicit.length && explicit.every((p) => p === 'suport')) return 'suport';

    const categories = new Set(items.map((it) => it && it.category).filter(Boolean));
    if (categories.has('software') || categories.has('automation')) return 'aplicatie-web';
    const hasAdvanced = items.some((it) =>
      /(magazin online|e-commerce|shopify|woocommerce|scale|automatiz|custom|api|chatbot)/i.test(
        (it && it.label) || ''
      )
    );
    if (hasAdvanced) return 'site-corporate';
    if (categories.has('dezvoltare') || categories.has('web')) return 'site-corporate';
    if (categories.size === 1 && (categories.has('mentenanta') || categories.has('infra'))) return 'suport';
    return 'consultatie';
  }

  function validateLeadWizard(data, options) {
    const d = data || {};
    const opts = options || {};
    const errors = {};
    const honeypot = String(d.company_url || '').trim();
    if (honeypot.length > 0) {
      return { valid: false, spam: true, reason: 'honeypot', errors: {}, cleaned: null };
    }

    const minFillMs = typeof opts.minFillMs === 'number' ? opts.minFillMs : 2500;
    if (typeof d.elapsedMs === 'number' && d.elapsedMs < minFillMs) {
      return { valid: false, spam: true, reason: 'too_fast', errors: {}, cleaned: null };
    }

    const cleanCat = sanitizeText(d.category || '', 40).toLowerCase();
    const category = ALLOWED_CATEGORIES.has(cleanCat) ? cleanCat : '';
    if (!category) {
      errors.category = 'Alege o categorie.';
    }

    let pack = null;
    if (category === 'pachete') {
      const cleanPack = sanitizeText(d.pack || '', 80);
      if (ALLOWED_PACKS.has(cleanPack)) {
        pack = cleanPack;
      } else {
        errors.pack = 'Alege unul dintre pachetele promoționale.';
      }
    }

    const rawDays = Array.isArray(d.callDays || d.call_days) ? d.callDays || d.call_days : [];
    const seenDays = new Set();
    const callDays = [];
    for (let i = 0; i < rawDays.length; i++) {
      const day = sanitizeText(rawDays[i], 30);
      if (!ALLOWED_CALL_DAYS.has(day) || seenDays.has(day)) continue;
      seenDays.add(day);
      callDays.push(day);
    }
    if (!callDays.length) {
      errors.days = 'Selectează cel puțin o zi disponibilă.';
    }

    const rawIntervals = Array.isArray(d.callIntervals || d.call_intervals)
      ? d.callIntervals || d.call_intervals
      : [];
    const seenIntervals = new Set();
    const callIntervals = [];
    for (let i = 0; i < rawIntervals.length; i++) {
      const iv = sanitizeText(rawIntervals[i], 40);
      if (!ALLOWED_CALL_INTERVALS.has(iv) || seenIntervals.has(iv)) continue;
      seenIntervals.add(iv);
      callIntervals.push(iv);
    }
    if (!callIntervals.length) {
      errors.intervals = 'Selectează cel puțin un interval orar.';
    }

    const email = sanitizeEmail(d.email);
    if (!email) {
      errors.email = 'Introdu o adresă de email validă.';
    }

    const phone = sanitizePhone(d.phone);
    if (!phone) {
      errors.phone = 'Introdu un număr de telefon valid (minim 9 cifre).';
    }

    const service = sanitizeText(d.service || '', 120);
    const turnstileToken = String(d.turnstileToken || '').trim();
    if (opts.requireTurnstile) {
      if (turnstileToken.length < 10 || turnstileToken.length > 2048) {
        errors.turnstile = 'Confirmă verificarea Cloudflare Turnstile.';
      }
    }

    const valid = Object.keys(errors).length === 0;
    return {
      valid,
      spam: false,
      errors,
      cleaned: valid
        ? {
            category,
            pack,
            service: service || null,
            callDays,
            callIntervals,
            email,
            phone,
            plan: sanitizePlan(d.plan),
            turnstileToken: turnstileToken || null,
          }
        : null,
    };
  }

  function formatWizardLeadMessage(cleaned) {
    const c = cleaned || {};
    const catLabels = {
      design: 'Design',
      dezvoltare: 'Dezvoltare',
      mentenanta: 'Mentenanță',
      pachete: 'Pachete Ofertă',
    };
    const parts = [`Categorie: ${catLabels[c.category] || c.category || 'General'}`];
    if (c.service && c.category !== 'pachete') parts.push(`Serviciu: ${c.service}`);
    if (c.pack) {
      parts.push(`Pachet: ${c.pack}`);
    }
    parts.push(`Zile apel: ${Array.isArray(c.callDays) && c.callDays.length ? c.callDays.join(', ') : '-'}`);
    parts.push(
      `Interval orar: ${Array.isArray(c.callIntervals) && c.callIntervals.length ? c.callIntervals.join(', ') : '-'}`
    );
    return parts.join('\n').slice(0, 2000);
  }

  function getCallAvailability(date, schedule) {
    const s = schedule || {};
    const startHour = typeof s.startHour === 'number' ? s.startHour : 9;
    const endHour = typeof s.endHour === 'number' ? s.endHour : 19;
    const days = Array.isArray(s.days) ? s.days : [1, 2, 3, 4, 5];
    const tz = s.timezone || 'Europe/Bucharest';
    const now = date instanceof Date ? date : new Date();

    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(now);

    const weekdayStr = (parts.find((p) => p.type === 'weekday') || {}).value || '';
    const hourPart = Number((parts.find((p) => p.type === 'hour') || {}).value);
    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dayNum = dayMap[weekdayStr] ?? 0;
    const hour = Number.isFinite(hourPart) ? hourPart % 24 : 12;

    const isOpen = days.includes(dayNum) && hour >= startHour && hour < endHour;
    const pad = (n) => String(n).padStart(2, '0');
    return {
      isOpen,
      label: isOpen
        ? `Disponibil acum · L–V, ${pad(startHour)}:00 – ${pad(endHour)}:00`
        : `În afara programului · Răspundem L–V, ${pad(startHour)}:00 – ${pad(endHour)}:00`,
    };
  }

  function isHeaderPastHero(heroBottom, headerHeight, scrollY) {
    if (typeof heroBottom === 'number' && Number.isFinite(heroBottom)) {
      const h = typeof headerHeight === 'number' && headerHeight > 0 ? headerHeight : 88;
      return heroBottom <= h;
    }
    return (Number(scrollY) || 0) > 12;
  }

  /* Sticky top offset for curtain sheets: 0 for <= 100vh sheets, or (viewportHeight - sectionHeight)
     so tall sheets scroll naturally down to their footer edge before pinning. */
  function computeStickyTop(sectionHeight, viewportHeight) {
    if (
      typeof sectionHeight !== 'number' ||
      typeof viewportHeight !== 'number' ||
      !Number.isFinite(sectionHeight) ||
      !Number.isFinite(viewportHeight) ||
      viewportHeight <= 0 ||
      sectionHeight <= 0
    ) {
      return 0;
    }
    return Math.min(0, Math.round(viewportHeight - sectionHeight));
  }

  /* Normalized 0..1 progress as the next curtain sheet glides upward over the current sheet. */
  function computeCurtainCover(nextTop, viewportHeight) {
    if (
      typeof nextTop !== 'number' ||
      typeof viewportHeight !== 'number' ||
      !Number.isFinite(nextTop) ||
      !Number.isFinite(viewportHeight) ||
      viewportHeight <= 0
    ) {
      return 0;
    }
    const clamped = Math.max(0, Math.min(1, 1 - nextTop / viewportHeight));
    return Math.round(clamped * 10000) / 10000;
  }

  function matchesPortfolioFilter(categoriesStr, activeFilter) {
    const filter = String(activeFilter || 'all').trim().toLowerCase();
    if (!filter || filter === 'all') return true;
    const tokens = String(categoriesStr || '')
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    return tokens.includes(filter);
  }

  function computeShowcaseCursorPos(clientX, clientY, rect) {
    if (
      !rect ||
      typeof clientX !== 'number' ||
      typeof clientY !== 'number' ||
      typeof rect.left !== 'number' ||
      typeof rect.top !== 'number' ||
      typeof rect.width !== 'number' ||
      typeof rect.height !== 'number' ||
      !Number.isFinite(clientX) ||
      !Number.isFinite(clientY) ||
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      return { x: 0, y: 0 };
    }
    const x = Math.round(Math.max(0, Math.min(rect.width, clientX - rect.left)));
    const y = Math.round(Math.max(0, Math.min(rect.height, clientY - rect.top)));
    return { x, y };
  }

  function resolveNavSurface(surfaces, probeY) {
    if (!Array.isArray(surfaces) || !surfaces.length) {
      return { bg: '', theme: '' };
    }
    const y = typeof probeY === 'number' && Number.isFinite(probeY) ? probeY : 44;
    for (let i = surfaces.length - 1; i >= 0; i--) {
      const s = surfaces[i];
      if (!s || typeof s.top !== 'number' || typeof s.bottom !== 'number') continue;
      if (s.top <= y && s.bottom > y) {
        return {
          bg: String(s.bg || '').trim(),
          theme: String(s.theme || '').trim(),
        };
      }
    }
    return { bg: '', theme: '' };
  }

  function resolveServicesTab(validTabs, requestedTab) {
    if (!Array.isArray(validTabs) || !validTabs.length) return '';
    const candidate = String(requestedTab || '').trim().toLowerCase();
    return validTabs.includes(candidate) ? candidate : validTabs[0];
  }

  function formatLeadMessageWithServices(message, serviceLabels) {
    const body = String(message || '').trim();
    if (!Array.isArray(serviceLabels) || !serviceLabels.length) {
      return body.slice(0, 2000);
    }
    const prefix = `Servicii selectate: ${serviceLabels.join(', ')}\n\n`;
    const available = Math.max(0, 2000 - prefix.length);
    return (prefix + body.slice(0, available)).slice(0, 2000);
  }

  function extractAttribution(search, referrer, landingPath) {
    const params = new URLSearchParams(search || '');
    const pick = (key) => {
      const val = params.get(key);
      return val ? val.trim().slice(0, 120) : null;
    };
    return {
      utm_source: pick('utm_source'),
      utm_medium: pick('utm_medium'),
      utm_campaign: pick('utm_campaign'),
      referrer: referrer ? String(referrer).slice(0, 300) : null,
      landing_page: landingPath ? String(landingPath).slice(0, 200) : '/',
    };
  }

  function validateLeadForm(data) {
    const errors = {};
    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim();
    const phone = String(data.phone || '').trim();
    const message = String(data.message || '').trim();
    const honeypot = String(data.company_url || '').trim();
    const plan = sanitizePlan(data.plan);

    if (honeypot.length > 0) {
      return { valid: false, spam: true, errors: {}, cleaned: null };
    }

    if (name.length < 2 || name.length > 120) {
      errors.name = 'Introdu un nume valid (2–120 caractere).';
    }
    if (!EMAIL_RE.test(email) || email.length > 200) {
      errors.email = 'Introdu o adresă de email validă.';
    }
    if (phone.length > 30) {
      errors.phone = 'Numărul de telefon este prea lung.';
    }
    if (message.length < 5 || message.length > 2000) {
      errors.message = 'Descrie pe scurt proiectul (minim 5 caractere).';
    }

    return {
      valid: Object.keys(errors).length === 0,
      spam: false,
      errors,
      cleaned: {
        name,
        email,
        phone: phone || null,
        plan,
        message,
      },
    };
  }

  /* ponytail: Direct Supabase PostgREST fetch covers anonymous INSERT-only leads &
     analytics without pulling a ~45KB CDN SDK. Upgrade to @supabase/supabase-js only
     if authenticated dashboards, Realtime, or Storage are added later. */
  function buildSupabaseRequest(config, table, payload) {
    const baseUrl = String(config && config.supabaseUrl ? config.supabaseUrl : '').replace(/\/+$/, '');
    const anonKey = String(config && config.supabaseAnonKey ? config.supabaseAnonKey : '').trim();
    if (!baseUrl || !anonKey) return null;

    const headers = {
      'Content-Type': 'application/json',
      apikey: anonKey,
      // Required because anon role has INSERT-only RLS (no SELECT policy).
      Prefer: 'return=minimal',
    };

    // New Supabase sb_publishable_* keys are not JWTs; sending them as Bearer triggers PostgREST 401.
    if (!anonKey.startsWith('sb_publishable_')) {
      headers.Authorization = `Bearer ${anonKey}`;
    }

    return {
      url: `${baseUrl}/rest/v1/${table}`,
      options: {
        method: 'POST',
        keepalive: table === 'analytics_events',
        headers,
        body: JSON.stringify(payload),
      },
    };
  }

  function resolveNextPreviewSlot(lastSlot, leftId, rightId, nextId) {
    const cleanNext = String(nextId || '').trim();
    if (!cleanNext) return 'left';
    if (String(leftId || '').trim() === cleanNext) return 'left';
    if (String(rightId || '').trim() === cleanNext) return 'right';
    return lastSlot === 'left' ? 'right' : 'left';
  }

  function resolveHeaderLogo(bg) {
    const norm = String(bg || '').trim().toLowerCase().replace(/\s+/g, '');
    const isBlack = norm === '#000' || norm === '#000000' || norm === 'black' || norm === 'rgb(0,0,0)';
    return isBlack ? 'assets/invertlogo.svg' : 'assets/clear%20glasses.svg';
  }

  function buildTurnstileVerifyRequest(config, token, action) {
    const baseUrl = String(config && config.supabaseUrl ? config.supabaseUrl : '').replace(/\/+$/, '');
    const anonKey = String(config && config.supabaseAnonKey ? config.supabaseAnonKey : '').trim();
    const cleanToken = String(token || '').trim();
    if (!baseUrl || !cleanToken) return null;

    const fnName = String((config && config.turnstileVerifyFunction) || 'verify-turnstile')
      .trim()
      .replace(/^\/+|\/+$/g, '');
    const headers = { 'Content-Type': 'application/json' };
    if (anonKey) {
      headers.apikey = anonKey;
      if (!anonKey.startsWith('sb_publishable_')) {
        headers.Authorization = `Bearer ${anonKey}`;
      }
    }

    return {
      url: `${baseUrl}/functions/v1/${fnName}`,
      options: {
        method: 'POST',
        headers,
        body: JSON.stringify({
          token: cleanToken,
          action: sanitizeText(action || 'booking', 60),
        }),
      },
    };
  }

  function isLocalPreviewOrigin(protocol, hostname) {
    const proto = String(protocol || '').trim().toLowerCase();
    if (proto === 'file:') return true;
    const host = String(hostname || '').trim().toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]' || host === '0.0.0.0';
  }

  function formatTurnstileError(errorCode) {
    const code = String(errorCode || '').trim();
    if (code === '110200') {
      return 'Domeniul curent nu este autorizat în Cloudflare Turnstile (cod 110200). Adaugă domeniul în panoul Cloudflare.';
    }
    if (code === '110100' || code === '110110') {
      return `Cheia Cloudflare Turnstile configurată este invalidă (cod ${code}).`;
    }
    if (code === '200100') {
      return 'Ceasul dispozitivului pare desincronizat (cod 200100). Verifică ora sistemului și reîncearcă.';
    }
    if (code === '200500') {
      return 'Browserul sau o extensie (ex. AdBlock, Brave Shields) blochează Cloudflare Turnstile (cod 200500). Dezactivează blocarea pentru acest site și reîncearcă.';
    }
    if (/^(300|600)/.test(code)) {
      return `Verificarea Turnstile a eșuat (cod ${code}). Reîncearcă sau dezactivează temporar extensiile de blocare.`;
    }
    if (code) {
      return `Verificarea Turnstile a eșuat (cod ${code}). Reîncearcă.`;
    }
    return 'Verificarea Turnstile a eșuat. Reîncearcă.';
  }

  function resolveBookingGateState(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const rawUrl = String(o.bookingUrl || '').trim();
    const url = /^https:\/\/[^\s]+$/i.test(rawUrl) ? rawUrl : DEFAULT_BOOKING_URL;
    const hasSiteKey = Boolean(String(o.turnstileSiteKey || '').trim());
    const isLocalPreview = Boolean(
      o.isFileProtocol ||
      (o.isLocalPreview && !o.enableTurnstileOnLocalhost) ||
      (o.hostname && isLocalPreviewOrigin('http:', o.hostname) && !o.enableTurnstileOnLocalhost)
    );
    const requireTurnstile = Boolean(!isLocalPreview && hasSiteKey);
    const requireServerVerify = Boolean(requireTurnstile && String(o.supabaseUrl || '').trim());
    const hasToken = String(o.turnstileToken || '').trim().length > 0;
    const canProceed = !requireTurnstile
      ? true
      : requireServerVerify
      ? Boolean(hasToken && o.serverVerified)
      : hasToken;
    return {
      url,
      requireTurnstile,
      requireServerVerify,
      canProceed,
    };
  }

  function shouldShowServiceHoverMedia(category, isPanelHidden) {
    if (isPanelHidden) return false;
    const cat = sanitizeText(category, 40).toLowerCase();
    return cat !== 'dezvoltare' && cat !== 'mentenanta';
  }

  function buildServiceDetail(attrs) {
    const raw = attrs && typeof attrs === 'object' ? attrs : {};
    const catKey = sanitizeText(raw.category, 40).toLowerCase();
    const categoryLabels = {
      design: 'Design',
      dezvoltare: 'Dezvoltare',
      mentenanta: 'Suport și mentenanță',
    };
    const deliverables = String(raw.deliverables || '')
      .split('|')
      .map((item) => sanitizeText(item, 140))
      .filter(Boolean);

    return {
      id: sanitizeText(raw.id, 60),
      title: sanitizeText(raw.title, 120) || 'Serviciu HrlDEV',
      category: catKey || 'design',
      categoryLabel: categoryLabels[catKey] || 'Serviciu',
      plan: sanitizePlan(raw.plan || 'consultatie'),
      price: sanitizeText(raw.price, 60),
      desc:
        sanitizeText(raw.desc, 400) ||
        'Soluție digitală construită 100% custom, adaptată obiectivelor și ritmului afacerii tale.',
      deliverables: deliverables.length
        ? deliverables
        : ['Direcție personalizată și plan clar', 'Implementare rapidă fără template-uri'],
      media: sanitizeText(raw.media || raw.mediaLeft, 200),
    };
  }

  /* Export pure helpers for Node verification without breaking browser globals */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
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
    };
    return;
  }

  /* ---------- Browser Runtime ---------- */

  const config = window.HRLDEV_CONFIG || {};

  function createUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function getSessionContext() {
    try {
      const cached = sessionStorage.getItem(SESSION_KEY);
      if (cached) return JSON.parse(cached);
    } catch {
      /* sessionStorage unavailable */
    }
    const ctx = {
      session_id: createUuid(),
      ...extractAttribution(window.location.search, document.referrer, window.location.pathname),
    };
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(ctx));
    } catch {
      /* ignore storage quota/privacy mode */
    }
    return ctx;
  }

  const sessionCtx = getSessionContext();

  async function supabaseInsert(table, payload) {
    const req = buildSupabaseRequest(config, table, payload);
    if (!req) {
      if (console && console.debug) {
        console.debug(`[HrlDEV][Supabase unconfigured] ${table}:`, payload);
      }
      return { ok: true, simulated: true };
    }

    const res = await fetch(req.url, req.options);
    if (!res.ok) {
      throw new Error(`Supabase ${table} insert failed (${res.status})`);
    }
    return { ok: true, simulated: false };
  }

  async function verifyTurnstileServerSide(token, action) {
    const req = buildTurnstileVerifyRequest(config, token, action);
    if (!req) {
      return { ok: true, simulated: true, redirectUrl: config.bookingUrl || DEFAULT_BOOKING_URL };
    }
    try {
      const res = await fetch(req.url, req.options);
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.ok === true) {
        return {
          ok: true,
          simulated: false,
          redirectUrl: data.redirectUrl || config.bookingUrl || DEFAULT_BOOKING_URL,
        };
      }
      return {
        ok: false,
        error:
          (data && typeof data.error === 'string' && data.error) ||
          'Verificarea pe server a eșuat. Reîncearcă.',
      };
    } catch {
      return {
        ok: false,
        error: 'Nu am putut contacta serverul de verificare. Verifică conexiunea și reîncearcă.',
      };
    }
  }

  function trackEvent(eventName, label, metadata) {
    const payload = {
      session_id: sessionCtx.session_id,
      event_name: eventName,
      page_path: window.location.pathname || '/',
      label: label ? String(label).slice(0, 120) : null,
      metadata: metadata || {},
      utm_source: sessionCtx.utm_source,
      utm_medium: sessionCtx.utm_medium,
      utm_campaign: sessionCtx.utm_campaign,
      referrer: sessionCtx.referrer,
    };
    supabaseInsert('analytics_events', payload).catch(() => {
      /* Analytics must never interrupt UX */
    });
  }

  /* 1. Sticky/Fixed Header + Dynamic Section-Matched Background & Theme */
  function initStickyHeader() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const brandLogo = header.querySelector('.brand__mascot');
    const hero = document.querySelector(
      'main > .hero, main > .services-hero, main > .page-hero, main > section:first-of-type'
    );
    const surfaceEls = [...document.querySelectorAll('[data-nav-bg]')];
    let rafPending = false;
    let headerHeight = header.offsetHeight || 88;
    let lastScrolled = null;
    let lastBg = '';
    let lastTheme = '';

    const updateHeaderHeight = () => {
      headerHeight = header.offsetHeight || 88;
    };

    const sync = () => {
      rafPending = false;
      let heroBottom = null;
      if (hero) {
        if (hero.hasAttribute('data-curtain') && hero.nextElementSibling) {
          heroBottom = hero.nextElementSibling.getBoundingClientRect().top;
        } else {
          heroBottom = hero.getBoundingClientRect().bottom;
        }
      }
      const nextScrolled = isHeaderPastHero(heroBottom, headerHeight, window.scrollY);
      if (nextScrolled !== lastScrolled) {
        header.classList.toggle('is-scrolled', nextScrolled);
        lastScrolled = nextScrolled;
      }

      if (surfaceEls.length) {
        const probeY = Math.round(headerHeight);
        const surfaces = surfaceEls.map((el) => {
          const rect = el.getBoundingClientRect();
          return {
            top: rect.top,
            bottom: rect.bottom,
            bg: el.getAttribute('data-nav-bg') || '',
            theme: el.getAttribute('data-nav-theme') || '',
          };
        });
        const matched = resolveNavSurface(surfaces, probeY);
        if (matched.bg && matched.theme) {
          if (matched.bg !== lastBg || matched.theme !== lastTheme) {
            if (matched.bg !== lastBg) {
              header.style.setProperty('--nav-bg', matched.bg);
              lastBg = matched.bg;
              if (brandLogo) {
                const nextLogo = resolveHeaderLogo(matched.bg);
                if (brandLogo.getAttribute('src') !== nextLogo) {
                  brandLogo.setAttribute('src', nextLogo);
                }
              }
            }
            const drawerBg =
              matched.bg === 'transparent'
                ? matched.theme === 'dark'
                  ? '#0b152e'
                  : '#ffffff'
                : matched.bg;
            header.style.setProperty('--nav-drawer-bg', drawerBg);
            if (matched.theme !== lastTheme) {
              header.dataset.navTheme = matched.theme;
              lastTheme = matched.theme;
            }
          }
        }
      }
    };

    const scheduleSync = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(sync);
    };

    sync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', () => {
      updateHeaderHeight();
      scheduleSync();
    }, { passive: true });
  }

  /* 1c. Global Footer Scroll-to-Top Action */
  function initScrollTopButtons() {
    const buttons = [...document.querySelectorAll('[data-scroll-top]')];
    if (!buttons.length) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
        trackEvent('cta_click', 'Footer Scroll Top', {});
      });
    });
  }

  /* 1b. Whole-Site Sticky Curtain Stack */
  function initCurtainStack() {
    const curtains = [...document.querySelectorAll('[data-curtain]')];
    if (!curtains.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const lastTops = new Array(curtains.length).fill('');
    const lastCovers = new Array(Math.max(0, curtains.length - 1)).fill('');
    const lastCovered = new Array(Math.max(0, curtains.length - 1)).fill(false);

    const syncTops = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const heights = curtains.map((el) => el.offsetHeight);
      for (let i = 0; i < curtains.length; i++) {
        const nextTop = `${computeStickyTop(heights[i], vh)}px`;
        if (nextTop !== lastTops[i]) {
          curtains[i].style.top = nextTop;
          lastTops[i] = nextTop;
        }
      }
    };

    const syncCover = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const nextTops = new Array(Math.max(0, curtains.length - 1));
      for (let i = 0; i < curtains.length - 1; i++) {
        nextTops[i] = curtains[i + 1].getBoundingClientRect().top;
      }
      for (let i = 0; i < curtains.length - 1; i++) {
        const cover = computeCurtainCover(nextTops[i], vh);
        const coverStr = String(cover);
        if (coverStr !== lastCovers[i]) {
          curtains[i].style.setProperty('--curtain-cover', coverStr);
          lastCovers[i] = coverStr;
        }
        const covered = cover >= 0.99;
        if (covered !== lastCovered[i]) {
          lastCovered[i] = covered;
          curtains[i].dataset.curtainCovered = covered ? 'true' : 'false';
          curtains[i].dispatchEvent(new CustomEvent('curtain-visibility', { detail: { covered } }));
        }
      }
    };

    let coverRafPending = false;
    const scheduleCoverSync = () => {
      if (coverRafPending) return;
      coverRafPending = true;
      window.requestAnimationFrame(() => {
        coverRafPending = false;
        syncCover();
      });
    };

    syncTops();
    syncCover();
    window.addEventListener('scroll', scheduleCoverSync, { passive: true });
    window.addEventListener('resize', () => {
      syncTops();
      scheduleCoverSync();
    }, { passive: true });
    window.addEventListener('load', () => {
      syncTops();
      syncCover();
    }, { passive: true });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        syncTops();
        scheduleCoverSync();
      });
      curtains.forEach((el) => ro.observe(el));
    }
  }

  /* 2. Mobile Navigation Drawer */
  function initMobileNav() {
    const toggle = document.querySelector('[data-nav-toggle]');
    const nav = document.getElementById('site-nav');
    if (!toggle || !nav) return;

    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
    };

    toggle.addEventListener('click', () => {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    nav.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) setOpen(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 768 && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
      }
    });
  }

  /* 3. Scroll-Reveal & Clip-Reveal Animations */
  function initScrollReveals() {
    const els = document.querySelectorAll('[data-reveal], [data-clip-reveal]');
    if (!els.length) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.01, rootMargin: '0px 0px 80px 0px' }
    );

    els.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight + 80) {
        el.classList.add('is-visible');
      } else {
        observer.observe(el);
      }
    });
  }

  /* 4. Native <dialog> Portfolio Lightbox */
  function initLightbox() {
    const dialog = document.getElementById('lightbox-dialog');
    if (!dialog) return;

    const titleEl = dialog.querySelector('[data-lightbox-title]');
    const descEl = dialog.querySelector('[data-lightbox-desc]');
    const slotEl = dialog.querySelector('[data-lightbox-slot]');
    const closeBtn = dialog.querySelector('[data-modal-close]');

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-lightbox-open]');
      if (!trigger) return;

      const title = trigger.getAttribute('data-lightbox-title') || 'Proiect';
      const desc = trigger.getAttribute('data-lightbox-desc') || '';
      const asset = trigger.getAttribute('data-lightbox-asset') || '';

      if (titleEl) titleEl.textContent = title;
      if (descEl) descEl.textContent = desc;
      if (slotEl) {
        if (/\.mp4$/i.test(asset)) {
          slotEl.classList.add('has-image');
          slotEl.style.aspectRatio = 'auto';
          slotEl.textContent = '';
          const video = document.createElement('video');
          video.className = 'lightbox-video';
          video.src = asset;
          video.controls = true;
          video.autoplay = true;
          video.loop = true;
          video.playsInline = true;
          video.setAttribute('aria-label', title);
          slotEl.appendChild(video);
        } else if (/\.(png|jpe?g|webp)$/i.test(asset)) {
          slotEl.classList.add('has-image');
          slotEl.style.aspectRatio = 'auto';
          slotEl.textContent = '';
          const img = document.createElement('img');
          img.className = 'lightbox-img';
          img.src = asset;
          img.alt = title;
          slotEl.appendChild(img);
        } else {
          slotEl.classList.remove('has-image');
          const meta = slotEl.querySelector('.media-placeholder__meta');
          const heading = slotEl.querySelector('.media-placeholder__title');
          if (heading) heading.textContent = title;
          if (meta) meta.textContent = asset ? `1037 × 583 · ${asset}` : '1037 × 583';
        }
      }

      dialog.showModal();
      trackEvent('lightbox_open', title, { asset });
    });

    const stopSlotVideo = () => {
      if (!slotEl) return;
      const vid = slotEl.querySelector('video');
      if (vid) {
        vid.pause();
        vid.removeAttribute('src');
        vid.load();
      }
    };

    if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-contact]');
      if (!btn) return;
      e.preventDefault();
      openModal(btn.getAttribute('data-plan'), btn.getAttribute('data-cta-source'), []);
    });
    dialog.addEventListener('close', stopSlotVideo);
  }

  /* 4b. Portfolio Archive Filter Pills (portofoliu.html) */
  function initPortfolioFilters() {
    const bar = document.querySelector('[data-portfolio-filters]');
    const grid = document.querySelector('[data-portfolio-grid]');
    if (!bar || !grid) return;

    const buttons = [...bar.querySelectorAll('[data-portfolio-filter]')];
    const items = [...grid.querySelectorAll('[data-portfolio-item]')];
    const countEl = document.querySelector('[data-portfolio-count]');

    const applyFilter = (filterValue) => {
      let visibleCount = 0;
      items.forEach((item) => {
        const show = matchesPortfolioFilter(item.getAttribute('data-categories'), filterValue);
        item.hidden = !show;
        if (show) {
          item.classList.add('is-visible');
          visibleCount++;
        }
      });

      buttons.forEach((btn) => {
        const active = btn.getAttribute('data-portfolio-filter') === filterValue;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      if (countEl) {
        countEl.textContent = visibleCount === 1 ? '1 proiect' : `${visibleCount} proiecte`;
      }
    };

    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-portfolio-filter]');
      if (!btn) return;
      const filterValue = btn.getAttribute('data-portfolio-filter') || 'all';
      applyFilter(filterValue);
      trackEvent('cta_click', 'Portfolio Filter', { filter: filterValue });
    });
  }

  /* 5. Native <dialog> Lead Capture Modal + Shared Booking Fallback */
  let openLeadModal = null;
  let openFallbackLeadForm = null;
  let openBookingGate = null;
  let clearCatalogSelection = null;

  function mountTurnstileWidget(box, opts) {
    if (!box) return;
    const o = opts || {};
    const siteKey = String(o.siteKey || '').trim();
    const skipForLocal = Boolean(o.isFileProtocol || (o.isLocalPreview && !o.enableTurnstileOnLocalhost));
    if (skipForLocal || !siteKey) {
      box.textContent =
        o.localMessage ||
        'Verificarea Cloudflare Turnstile se activează automat pe domeniul public. (Previzualizare locală)';
      if (typeof o.onLocalReady === 'function') o.onLocalReady();
      return;
    }

    const tryRender = (attemptsLeft) => {
      if (window.turnstile && typeof window.turnstile.render === 'function') {
        box.textContent = '';
        const widgetId = window.turnstile.render(box, {
          sitekey: siteKey,
          theme: 'light',
          retry: 'auto',
          'refresh-expired': 'auto',
          callback: (tok) => {
            if (typeof o.onSuccess === 'function') o.onSuccess(String(tok || ''));
          },
          'expired-callback': () => {
            if (typeof o.onExpired === 'function') o.onExpired();
          },
          'timeout-callback': () => {
            if (typeof o.onExpired === 'function') o.onExpired();
          },
          'error-callback': (errorCode) => {
            if (typeof o.onError === 'function') o.onError(errorCode);
          },
        });
        if (typeof o.setWidgetId === 'function') o.setWidgetId(widgetId);
        return;
      }
      if (attemptsLeft > 0) {
        window.setTimeout(() => tryRender(attemptsLeft - 1), 250);
      } else if (typeof o.onUnavailable === 'function') {
        o.onUnavailable();
      } else {
        box.textContent = 'Nu am putut încărca Cloudflare Turnstile. Verifică conexiunea.';
      }
    };

    const existingId = o.getWidgetId ? o.getWidgetId() : null;
    if (existingId !== null && existingId !== undefined) {
      if (window.turnstile && typeof window.turnstile.reset === 'function') {
        try {
          if (typeof o.onReset === 'function') o.onReset();
          window.turnstile.reset(existingId);
          return;
        } catch {
          try {
            if (typeof window.turnstile.remove === 'function') window.turnstile.remove(existingId);
          } catch {
            /* ignore stale widget removal errors */
          }
          if (typeof o.setWidgetId === 'function') o.setWidgetId(null);
        }
      }
    }

    tryRender(16);
  }

  function initLeadModal() {
    const dialog = document.getElementById('contact-dialog');
    if (!dialog) return;

    const form = dialog.querySelector('#lead-form');
    if (!form) return;
    const planSelect = dialog.querySelector('#lead-plan');
    const ctaSourceInput = dialog.querySelector('#lead-cta-source');
    const selectedBox = dialog.querySelector('#lead-selected-box');
    const selectedList = dialog.querySelector('#lead-selected-list');
    const statusBox = dialog.querySelector('#lead-status');
    const submitBtn = dialog.querySelector('#lead-submit');
    const closeBtn = dialog.querySelector('[data-modal-close]');

    let activeSelectedServices = [];

    const clearFieldErrors = () => {
      form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      form.querySelectorAll('.field-error').forEach((el) => {
        el.textContent = '';
      });
    };

    const showStatus = (type, html) => {
      statusBox.className = `form-status is-visible form-status--${type}`;
      statusBox.innerHTML = html;
    };

    const renderSelectedServices = (services) => {
      activeSelectedServices = Array.isArray(services) ? services.slice() : [];
      if (!selectedBox || !selectedList) return;
      selectedList.innerHTML = '';
      if (!activeSelectedServices.length) {
        selectedBox.hidden = true;
        return;
      }
      activeSelectedServices.forEach((label) => {
        const li = document.createElement('li');
        li.textContent = label;
        selectedList.appendChild(li);
      });
      selectedBox.hidden = false;
    };

    const openModal = (plan, sourceLabel, selectedServices) => {
      clearFieldErrors();
      statusBox.className = 'form-status';
      statusBox.textContent = '';
      if (planSelect) planSelect.value = sanitizePlan(plan);
      if (ctaSourceInput) ctaSourceInput.value = sourceLabel || 'header-contact';
      renderSelectedServices(selectedServices || []);
      dialog.showModal();
      trackEvent('lead_modal_open', sourceLabel || 'contact', {
        plan: sanitizePlan(plan),
        selected_count: activeSelectedServices.length,
      });
    };

    openLeadModal = openModal;
    openFallbackLeadForm = (ctx) => {
      const c = ctx || {};
      openModal(c.plan, c.ctaSource, c.title ? [c.title] : []);
    };

    if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-contact]');
      if (!btn) return;
      e.preventDefault();
      openModal(btn.getAttribute('data-plan'), btn.getAttribute('data-cta-source'), []);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFieldErrors();

      const raw = Object.fromEntries(new FormData(form).entries());
      const result = validateLeadForm(raw);

      if (result.spam) {
        form.reset();
        renderSelectedServices([]);
        showStatus('success', 'Mulțumim! Solicitarea a fost înregistrată.');
        return;
      }

      if (!result.valid) {
        Object.entries(result.errors).forEach(([field, msg]) => {
          const input = form.querySelector(`[name="${field}"]`);
          const err = form.querySelector(`[data-error-for="${field}"]`);
          if (input) input.setAttribute('aria-invalid', 'true');
          if (err) err.textContent = msg;
        });
        const firstInvalid = form.querySelector('[aria-invalid="true"]');
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      try {
        const last = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
        if (Date.now() - last < COOLDOWN_MS) {
          showStatus('error', 'Ai trimis deja o solicitare acum câteva secunde. Încearcă din nou imediat.');
          return;
        }
      } catch {
        /* localStorage unavailable */
      }

      const finalMessage = formatLeadMessageWithServices(result.cleaned.message, activeSelectedServices);
      const payload = {
        ...result.cleaned,
        message: finalMessage,
        source_page: window.location.pathname || '/',
        cta_source: String(raw.cta_source || 'contact').slice(0, 80),
        utm_source: sessionCtx.utm_source,
        utm_medium: sessionCtx.utm_medium,
        utm_campaign: sessionCtx.utm_campaign,
        referrer: sessionCtx.referrer,
        session_id: sessionCtx.session_id,
      };

      submitBtn.disabled = true;
      const originalLabel = submitBtn.textContent;
      submitBtn.textContent = requireTurnstile && config.supabaseUrl ? 'Se verifică...' : 'Se trimite...';

      try {
        if (requireTurnstile && config.supabaseUrl) {
          const verifyResult = await verifyTurnstileServerSide(draft.turnstileToken, 'lead_wizard');
          if (!verifyResult.ok) {
            if (window.turnstile && turnstileWidgetId !== null) {
              turnstileToken = '';
              window.turnstile.reset(turnstileWidgetId);
            }
            setError('turnstile', verifyResult.error || 'Verificarea Turnstile a eșuat. Reîncearcă.');
            shakeActivePanel();
            return;
          }
          submitBtn.textContent = 'Se trimite...';
        }

        const res = await supabaseInsert('leads', payload);
        try {
          localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        trackEvent('lead_submit_success', payload.plan, {
          cta_source: payload.cta_source,
          simulated: res.simulated,
          selected_services: activeSelectedServices,
        });
        form.reset();
        renderSelectedServices([]);
        if (typeof clearCatalogSelection === 'function') clearCatalogSelection();
        showStatus(
          'success',
          'Mulțumim! Am primit mesajul tău și revenim în cel mai scurt timp.'
        );
      } catch {
        trackEvent('lead_submit_error', payload.plan, { cta_source: payload.cta_source });
        // Preserve user inputs on error & offer mailto fallback so a lead is never lost.
        const mailto = `mailto:${encodeURIComponent(config.fallbackEmail || 'contact@hrldev.ro')}?subject=${encodeURIComponent(
          `Solicitare HrlDEV (${payload.plan})`
        )}&body=${encodeURIComponent(
          `Nume: ${payload.name}\nEmail: ${payload.email}\nTelefon: ${payload.phone || '-'}\n\n${payload.message}`
        )}`;
        showStatus(
          'error',
          `Nu am putut trimite formularul acum. Datele tale au rămas completate, poți încerca din nou sau <a href="${mailto}">trimite direct prin email</a>.`
        );
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });
  }

  /* 6. Declarative CTA & Pricing Click Telemetry */
  function initTelemetry() {
    trackEvent('page_view', document.title);

    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-track]');
      if (!target) return;
      const eventName = target.getAttribute('data-track');
      const label = target.getAttribute('data-track-label') || target.textContent.trim();
      const plan = target.getAttribute('data-plan');
      trackEvent(eventName, label, plan ? { plan } : {});
    });
  }

  /* 7. Ambient Hero Video Reduced-Motion & Visibility Control */
  function initAmbientVideos() {
    const videos = document.querySelectorAll('[data-ambient-video]');
    if (!videos.length) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      videos.forEach((v) => {
        v.removeAttribute('autoplay');
        v.pause();
      });
      return;
    }
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const v = entry.target;
          if (entry.isIntersecting) v.play().catch(() => {});
          else v.pause();
        });
      },
      { threshold: 0.01, rootMargin: '350px 0px' }
    );
    videos.forEach((v) => observer.observe(v));
  }

  /* 8. Direct Call Now Helper (all pages with [data-call-now]) */
  function initCallNow() {
    const bars = document.querySelectorAll('[data-call-now]');
    if (!bars.length) return;

    const rawPhone = sanitizePhone(config.phoneNumber) || '+40700000000';
    const displayPhone = sanitizeText(config.phoneDisplay, 40) || '+40 700 000 000';
    const availability = getCallAvailability(new Date(), config.callSchedule);

    bars.forEach((bar) => {
      const link = bar.querySelector('[data-call-link]');
      const disp = bar.querySelector('[data-call-display]');
      const statusWrap = bar.querySelector('[data-call-status]');
      const statusText = bar.querySelector('[data-call-status-text]');
      const copyBtn = bar.querySelector('[data-call-copy]');

      if (link) link.setAttribute('href', `tel:${rawPhone}`);
      if (disp) disp.textContent = displayPhone;
      if (statusWrap) statusWrap.classList.toggle('is-open', availability.isOpen);
      if (statusText) statusText.textContent = availability.label;

      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          const original = copyBtn.textContent;
          const finish = () => {
            copyBtn.textContent = 'Copiat!';
            trackEvent('cta_click', 'Call Number Copied');
            window.setTimeout(() => {
              copyBtn.textContent = original;
            }, 1800);
          };
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            navigator.clipboard.writeText(displayPhone).then(finish).catch(finish);
          } else {
            finish();
          }
        });
      }
    });
  }

  /* 9. Interactive 4-Category Cards & Conditional Lead Getter Form (servicii.html) */
  function initServicesCardsAndWizard() {
    const catalog = document.querySelector('[data-service-catalog]');
    const dialog = document.getElementById('contact-dialog');
    const wizardForm = dialog ? dialog.querySelector('[data-lead-wizard]') : null;
    if (!catalog || !dialog || !wizardForm) return;

    const stepPanels = [...wizardForm.querySelectorAll('[data-wizard-step]')];
    const progressEl = dialog.querySelector('[data-wizard-progress]');
    const progressFill = dialog.querySelector('[data-wizard-progress-fill]');
    const bubbleEl = wizardForm.querySelector('[data-wizard-bubble]');
    const mascotEl = wizardForm.querySelector('[data-wizard-mascot]');
    const completeEl = dialog.querySelector('[data-wizard-complete]');
    const completeBadge = dialog.querySelector('[data-wizard-complete-badge]');
    const doneBtn = dialog.querySelector('[data-wizard-done]');
    const prevBtn = wizardForm.querySelector('[data-wizard-prev]');
    const nextBtn = wizardForm.querySelector('[data-wizard-next]');
    const submitBtn = wizardForm.querySelector('#wizard-submit');
    const turnstileBox = wizardForm.querySelector('[data-turnstile-widget]');
    const statusBox = wizardForm.querySelector('#wizard-status');
    const ctaSourceInput = wizardForm.querySelector('#wizard-cta-source');
    const planInput = wizardForm.querySelector('#wizard-plan');
    const serviceInput = wizardForm.querySelector('#wizard-service');
    const closeBtn = dialog.querySelector('[data-modal-close]');

    const packPlans = {
      'Pachet Start Digital': 'pagina-prezentare',
      'Pachet Business Complet': 'site-corporate',
      'Pachet E-Commerce Launch': 'site-corporate',
      'Pachet Scale & Automatizare': 'aplicatie-web',
    };

    let currentStep = 1;
    let wizardOpenedAt = Date.now();
    let turnstileToken = '';
    let turnstileWidgetId = null;
    let preferredPlan = 'consultatie';

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFileProtocol = window.location.protocol === 'file:';
    const isLocalPreview = isLocalPreviewOrigin(window.location.protocol, window.location.hostname);
    const enableTurnstileOnLocalhost = Boolean(config.enableTurnstileOnLocalhost);
    const bypassLocalTurnstile = isFileProtocol || (isLocalPreview && !enableTurnstileOnLocalhost);
    const hasTurnstileSiteKey = Boolean(String(config.turnstileSiteKey || '').trim());

    const clearErrors = () => {
      wizardForm.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      wizardForm.querySelectorAll('[data-wizard-error]').forEach((el) => {
        el.textContent = '';
      });
    };

    const setError = (key, msg, focusSelector) => {
      const err = wizardForm.querySelector(`[data-wizard-error="${key}"]`);
      if (err) err.textContent = msg;
      if (focusSelector) {
        const target = wizardForm.querySelector(focusSelector);
        if (target) target.setAttribute('aria-invalid', 'true');
      }
    };

    const clearStatus = () => {
      if (!statusBox) return;
      statusBox.className = 'form-status';
      statusBox.textContent = '';
    };

    const showStatusText = (type, text) => {
      if (!statusBox) return;
      statusBox.className = `form-status is-visible form-status--${type}`;
      statusBox.textContent = text;
    };

    const showErrorWithMailto = (leadData, planSlug, messageText) => {
      if (!statusBox) return;
      statusBox.className = 'form-status is-visible form-status--error';
      statusBox.textContent = '';
      const prefix = document.createTextNode(
        'Nu am putut trimite solicitarea acum. Datele tale au rămas completate, poți încerca din nou sau '
      );
      const mailto = `mailto:${encodeURIComponent(config.fallbackEmail || 'contact@hrldev.ro')}?subject=${encodeURIComponent(
        `Solicitare HrlDEV (${planSlug})`
      )}&body=${encodeURIComponent(
        `Email: ${leadData.email}\nTelefon: ${leadData.phone}\n\n${messageText}`
      )}`;
      const a = document.createElement('a');
      a.href = mailto;
      a.textContent = 'trimite direct prin email';
      const suffix = document.createTextNode('.');
      statusBox.appendChild(prefix);
      statusBox.appendChild(a);
      statusBox.appendChild(suffix);
    };

    const mountTurnstile = () => {
      mountTurnstileWidget(turnstileBox, {
        siteKey: config.turnstileSiteKey,
        isFileProtocol,
        isLocalPreview,
        enableTurnstileOnLocalhost,
        localMessage:
          'Verificarea Cloudflare Turnstile se activează automat pe domeniul public. În previzualizarea locală poți trimite formularul de test direct.',
        getWidgetId: () => turnstileWidgetId,
        setWidgetId: (id) => {
          turnstileWidgetId = id;
        },
        onReset: () => {
          turnstileToken = '';
        },
        onSuccess: (tok) => {
          turnstileToken = tok;
          setError('turnstile', '');
        },
        onExpired: () => {
          turnstileToken = '';
        },
        onError: (errorCode) => {
          turnstileToken = '';
          if (errorCode) console.warn('Cloudflare Turnstile error:', errorCode);
          setError('turnstile', formatTurnstileError(errorCode));
        },
      });
    };

    const gatherDraft = () => {
      const catEl = wizardForm.querySelector('input[name="category"]:checked');
      const category = catEl ? catEl.value : '';
      const packEl = wizardForm.querySelector('input[name="pack"]:checked');
      const pack = packEl ? packEl.value : '';
      const callDays = [...wizardForm.querySelectorAll('input[name="call_days"]:checked')].map((cb) => cb.value);
      const callIntervals = [...wizardForm.querySelectorAll('input[name="call_intervals"]:checked')].map(
        (cb) => cb.value
      );
      const email = (wizardForm.querySelector('#wizard-email') || {}).value || '';
      const phone = (wizardForm.querySelector('#wizard-phone') || {}).value || '';
      const companyUrl = (wizardForm.querySelector('#wizard-company-url') || {}).value || '';
      const ctaSource = ctaSourceInput ? ctaSourceInput.value : 'services-wizard';
      const service = serviceInput ? serviceInput.value : '';

      let plan = preferredPlan || 'consultatie';
      if (category === 'pachete' && pack && packPlans[pack]) {
        plan = packPlans[pack];
      } else if (category) {
        plan = inferPlanFromSelection([{ label: service || category, category }]);
      }
      if (planInput) planInput.value = plan;

      return {
        category,
        pack,
        service,
        callDays,
        callIntervals,
        email,
        phone,
        company_url: companyUrl,
        cta_source: ctaSource,
        plan,
        turnstileToken,
        elapsedMs: Date.now() - wizardOpenedAt,
      };
    };

    const getActiveSteps = () => {
      const catEl = wizardForm.querySelector('input[name="category"]:checked');
      return catEl && catEl.value === 'pachete' ? [1, 2, 3, 4, 5] : [1, 3, 4, 5];
    };

    const syncCheckedClasses = () => {
      wizardForm.querySelectorAll('.wizard-choice').forEach((choice) => {
        const input = choice.querySelector('input');
        choice.classList.toggle('is-checked', Boolean(input && input.checked));
      });
    };

    const updateProgress = (completed) => {
      let ratio = 1;
      if (!completed) {
        const catEl = wizardForm.querySelector('input[name="category"]:checked');
        const hasCat = Boolean(catEl);
        const isPack = Boolean(catEl && catEl.value === 'pachete');
        const packProgress = { 1: hasCat ? 0.25 : 0.16, 2: 0.42, 3: 0.6, 4: 0.76, 5: 0.9 };
        const stdProgress = { 1: hasCat ? 0.25 : 0.16, 3: 0.48, 4: 0.7, 5: 0.9 };
        const map = isPack ? packProgress : stdProgress;
        ratio = map[currentStep] || 0.25;
      }
      if (progressFill) {
        progressFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
      }
      if (progressEl) {
        progressEl.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
      }
    };

    const updateBubble = (customText) => {
      if (!bubbleEl) return;
      if (customText) {
        bubbleEl.textContent = customText;
        return;
      }
      const activePanel = wizardForm.querySelector(`[data-wizard-step="${currentStep}"]`);
      const titleEl = activePanel ? activePanel.querySelector('[data-step-prompt]') : null;
      if (titleEl) {
        bubbleEl.textContent = titleEl.getAttribute('data-step-prompt') || titleEl.textContent;
      }
    };

    const animateMascot = (kind) => {
      if (reducedMotion || !mascotEl || typeof mascotEl.animate !== 'function') return;
      if (kind === 'nod') {
        mascotEl.animate(
          [
            { transform: 'translateY(0) rotate(0deg)' },
            { transform: 'translateY(-4px) rotate(-3deg)', offset: 0.45 },
            { transform: 'none' },
          ],
          { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
        );
        return;
      }
      if (kind === 'celebrate') {
        mascotEl.animate(
          [
            { transform: 'translateY(0) scale(1)' },
            { transform: 'translateY(-10px) scale(1.06)', offset: 0.4 },
            { transform: 'translateY(0) scale(1)' },
          ],
          { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
        );
        const palette = ['#58CC02', '#1CB0F6', '#FFBB73', '#FF4B4B', '#CE82FF'];
        for (let i = 0; i < 12; i++) {
          const dot = document.createElement('span');
          dot.className = 'wizard-confetti-dot';
          dot.style.background = palette[i % palette.length];
          mascotEl.appendChild(dot);
          const angle = (Math.PI * 2 * i) / 12 + (i % 2 ? 0.15 : -0.15);
          const dist = 28 + (i % 3) * 12;
          const dx = Math.round(Math.cos(angle) * dist);
          const dy = Math.round(Math.sin(angle) * dist - 8);
          const anim = dot.animate(
            [
              { transform: 'translate(-50%, -50%) scale(0.9)', opacity: 1 },
              { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.5)`, opacity: 0 },
            ],
            { duration: 680 + (i % 3) * 80, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }
          );
          anim.onfinish = () => dot.remove();
        }
      }
    };

    const shakeActivePanel = () => {
      if (reducedMotion) return;
      const activePanel = wizardForm.querySelector(`[data-wizard-step="${currentStep}"]`);
      if (!activePanel || typeof activePanel.animate !== 'function') return;
      activePanel.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-6px)' },
          { transform: 'translateX(6px)' },
          { transform: 'translateX(-4px)' },
          { transform: 'translateX(4px)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
    };

    const goToStep = (step, instant) => {
      const prevStep = currentStep;
      currentStep = Math.max(1, Math.min(5, step));
      const dir = currentStep >= prevStep ? 1 : -1;
      clearErrors();
      clearStatus();

      stepPanels.forEach((panel) => {
        const s = Number(panel.getAttribute('data-wizard-step'));
        panel.hidden = s !== currentStep;
        if (s === currentStep && !instant && typeof panel.animate === 'function') {
          panel.animate(
            reducedMotion
              ? [{ opacity: 0 }, { opacity: 1 }]
              : [
                  { opacity: 0, transform: `translateX(${dir * 16}px)` },
                  { opacity: 1, transform: 'none' },
                ],
            { duration: reducedMotion ? 140 : 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
          );
        }
      });
      if (prevBtn) prevBtn.hidden = currentStep === 1;
      if (nextBtn) nextBtn.hidden = currentStep === 5;
      if (submitBtn) submitBtn.hidden = currentStep !== 5;

      updateBubble();
      updateProgress(false);
      if (!instant) animateMascot('nod');

      if (currentStep === 5) mountTurnstile();
    };

    const showCompleteScreen = () => {
      dialog.classList.add('is-complete');
      wizardForm.hidden = true;
      if (completeEl) completeEl.hidden = false;
      updateProgress(true);
      if (reducedMotion || !completeBadge || typeof completeBadge.animate !== 'function') return;
      completeBadge.animate(
        [
          { transform: 'scale(0.85)' },
          { transform: 'scale(1.06)', offset: 0.55 },
          { transform: 'scale(1)' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
      );
      const palette = ['#FFFFFF', '#FFF176', '#DDF4FF', '#FFBB73', '#B9F6CA'];
      for (let i = 0; i < 12; i++) {
        const dot = document.createElement('span');
        dot.className = 'wizard-confetti-dot';
        dot.style.background = palette[i % palette.length];
        completeBadge.appendChild(dot);
        const angle = (Math.PI * 2 * i) / 12 + (i % 2 ? 0.14 : -0.14);
        const dist = 48 + (i % 3) * 14;
        const dx = Math.round(Math.cos(angle) * dist);
        const dy = Math.round(Math.sin(angle) * dist - 6);
        const anim = dot.animate(
          [
            { transform: 'translate(-50%, -50%) scale(0.95)', opacity: 1 },
            { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.55)`, opacity: 0 },
          ],
          { duration: 720 + (i % 3) * 80, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }
        );
        anim.onfinish = () => dot.remove();
      }
    };

    const validateStep = (step) => {
      clearErrors();
      const draft = gatherDraft();
      const res = validateLeadWizard(draft, {
        minFillMs: 0,
        requireTurnstile: step === 5 && !bypassLocalTurnstile && hasTurnstileSiteKey,
      });

      if (step === 1 && res.errors.category) {
        setError('category', res.errors.category);
        return false;
      }
      if (step === 2 && draft.category === 'pachete' && res.errors.pack) {
        setError('pack', res.errors.pack);
        return false;
      }
      if (step === 3 && (res.errors.phone || res.errors.email)) {
        if (res.errors.phone) setError('phone', res.errors.phone, '#wizard-phone');
        if (res.errors.email) setError('email', res.errors.email, '#wizard-email');
        return false;
      }
      if (step === 4 && res.errors.days) {
        setError('days', res.errors.days);
        return false;
      }
      if (step === 5 && (res.errors.intervals || res.errors.turnstile)) {
        if (res.errors.intervals) setError('intervals', res.errors.intervals);
        if (res.errors.turnstile) setError('turnstile', res.errors.turnstile);
        return false;
      }
      return true;
    };

    const openWizard = (opts) => {
      const o = opts || {};
      dialog.classList.remove('is-complete');
      wizardForm.hidden = false;
      if (completeEl) completeEl.hidden = true;
      wizardForm.reset();
      if (o.category) {
        const catRadio = wizardForm.querySelector(`input[name="category"][value="${o.category}"]`);
        if (catRadio) catRadio.checked = true;
      }
      if (o.category === 'pachete' && o.title) {
        const packRadio = [...wizardForm.querySelectorAll('input[name="pack"]')].find(
          (r) => r.value === o.title
        );
        if (packRadio) packRadio.checked = true;
      }
      if (serviceInput) serviceInput.value = sanitizeText(o.title || '', 120);
      if (ctaSourceInput) ctaSourceInput.value = sanitizeText(o.ctaSource || 'services-wizard', 80);
      preferredPlan = sanitizePlan(o.plan || 'consultatie');
      wizardOpenedAt = Date.now();
      turnstileToken = '';
      syncCheckedClasses();
      goToStep(1, true);
      dialog.showModal();
      trackEvent('lead_modal_open', o.ctaSource || 'services-wizard', {
        category: o.category || null,
        service: o.title || null,
      });
    };

    openFallbackLeadForm = (ctx) => openWizard(ctx);

    const stage = document.querySelector('[data-services-stage]');
    const leftPreview = stage ? stage.querySelector('[data-services-preview="left"]') : null;
    const rightPreview = stage ? stage.querySelector('[data-services-preview="right"]') : null;
    const detailDialog = document.getElementById('service-detail-dialog');
    const detailCatEl = detailDialog ? detailDialog.querySelector('[data-service-detail-cat]') : null;
    const detailTitleEl = detailDialog ? detailDialog.querySelector('[data-service-detail-title]') : null;
    const detailPriceRow = detailDialog ? detailDialog.querySelector('[data-service-detail-price-row]') : null;
    const detailPriceEl = detailDialog ? detailDialog.querySelector('[data-service-detail-price]') : null;
    const detailDescEl = detailDialog ? detailDialog.querySelector('[data-service-detail-desc]') : null;
    const detailListEl = detailDialog ? detailDialog.querySelector('[data-service-detail-list]') : null;
    const detailImgEl = detailDialog ? detailDialog.querySelector('[data-service-detail-img]') : null;
    const detailConsultBtn = detailDialog ? detailDialog.querySelector('[data-service-detail-consult]') : null;
    const detailBookBtn = detailDialog ? detailDialog.querySelector('[data-service-detail-book]') : null;
    const detailCloseBtn = detailDialog ? detailDialog.querySelector('[data-service-detail-close]') : null;

    let activeDetailService = null;
    let lastPreviewSlot = null;

    const createSlotState = (slotEl) => ({
      slotEl,
      layerA: slotEl ? slotEl.querySelector('[data-preview-layer="a"]') : null,
      layerB: slotEl ? slotEl.querySelector('[data-preview-layer="b"]') : null,
      activeLayer: 'a',
      serviceId: '',
      timer: null,
    });

    const previewSlots = {
      left: createSlotState(leftPreview),
      right: createSlotState(rightPreview),
    };

    const UNHOVER_LINGER_MS = 1000;

    const cancelSlotTimer = (side) => {
      const s = previewSlots[side];
      if (s && s.timer) {
        window.clearTimeout(s.timer);
        s.timer = null;
      }
    };

    const hideSlotNow = (side) => {
      const s = previewSlots[side];
      if (!s || !s.slotEl) return;
      cancelSlotTimer(side);
      s.slotEl.classList.remove('is-visible', 'is-active-slot');
      s.serviceId = '';
      if (!previewSlots.left.serviceId && !previewSlots.right.serviceId) {
        lastPreviewSlot = null;
      }
    };

    const scheduleSlotFadeOut = (side, delayMs) => {
      const s = previewSlots[side];
      if (!s || !s.slotEl) return;
      cancelSlotTimer(side);
      s.timer = window.setTimeout(() => {
        s.timer = null;
        hideSlotNow(side);
      }, delayMs);
    };

    const renderSlotMedia = (side, src, altText) => {
      const s = previewSlots[side];
      if (!s || !s.slotEl || !src) return;
      const currentEl = s.activeLayer === 'a' ? s.layerA : s.layerB;
      const nextEl = s.activeLayer === 'a' ? s.layerB : s.layerA;
      if (!currentEl) return;

      const wasVisible = s.slotEl.classList.contains('is-visible');
      const currentSrc = currentEl.getAttribute('src');

      if (!wasVisible || !nextEl) {
        currentEl.setAttribute('src', src);
        currentEl.setAttribute('alt', altText);
        currentEl.classList.add('is-current');
        if (nextEl) nextEl.classList.remove('is-current');
        window.requestAnimationFrame(() => {
          s.slotEl.classList.add('is-visible');
        });
        return;
      }

      if (currentSrc === src) {
        s.slotEl.classList.add('is-visible');
        return;
      }

      const flipLayers = () => {
        nextEl.classList.add('is-current');
        currentEl.classList.remove('is-current');
        s.activeLayer = s.activeLayer === 'a' ? 'b' : 'a';
        s.slotEl.classList.add('is-visible');
      };

      nextEl.setAttribute('alt', altText);
      nextEl.onload = () => {
        nextEl.onload = null;
        flipLayers();
      };
      nextEl.setAttribute('src', src);
      if (nextEl.complete) {
        nextEl.onload = null;
        window.requestAnimationFrame(flipLayers);
      }
    };

    const resetAllPreviewsImmediate = () => {
      catalog.querySelectorAll('.rfth-service-item.is-previewing').forEach((item) => {
        item.classList.remove('is-previewing');
      });
      hideSlotNow('left');
      hideSlotNow('right');
    };

    const showHoverPreviews = (card) => {
      if (!card) return;
      catalog.querySelectorAll('.rfth-service-item.is-previewing').forEach((item) => {
        if (item !== card) item.classList.remove('is-previewing');
      });
      card.classList.add('is-previewing');

      const panel = card.closest('[data-services-panel]');
      const allowMedia = shouldShowServiceHoverMedia(
        card.getAttribute('data-category'),
        Boolean(panel && panel.hasAttribute('data-hide-hover-media'))
      );
      if (!allowMedia) {
        hideSlotNow('left');
        hideSlotNow('right');
        return;
      }

      const id = sanitizeText(card.getAttribute('data-service-id'), 60);
      const title = sanitizeText(card.getAttribute('data-service-title'), 120) || 'Serviciu HrlDEV';
      const media = sanitizeText(card.getAttribute('data-media'), 200);
      if (!media) return;

      const targetSide = resolveNextPreviewSlot(
        lastPreviewSlot,
        previewSlots.left.serviceId,
        previewSlots.right.serviceId,
        id
      );
      const otherSide = targetSide === 'left' ? 'right' : 'left';

      cancelSlotTimer(targetSide);
      previewSlots[targetSide].serviceId = id;
      lastPreviewSlot = targetSide;

      if (previewSlots[targetSide].slotEl) {
        previewSlots[targetSide].slotEl.classList.add('is-active-slot');
      }
      if (previewSlots[otherSide].slotEl) {
        previewSlots[otherSide].slotEl.classList.remove('is-active-slot');
      }

      renderSlotMedia(targetSide, media, `${title} — previzualizare`);

      if (previewSlots[otherSide].slotEl && previewSlots[otherSide].slotEl.classList.contains('is-visible')) {
        scheduleSlotFadeOut(otherSide, UNHOVER_LINGER_MS);
      }
    };

    const scheduleAllFadeOut = () => {
      catalog.querySelectorAll('.rfth-service-item.is-previewing').forEach((item) => {
        item.classList.remove('is-previewing');
      });
      if (previewSlots.left.slotEl && previewSlots.left.slotEl.classList.contains('is-visible')) {
        previewSlots.left.slotEl.classList.remove('is-active-slot');
        scheduleSlotFadeOut('left', UNHOVER_LINGER_MS);
      }
      if (previewSlots.right.slotEl && previewSlots.right.slotEl.classList.contains('is-visible')) {
        previewSlots.right.slotEl.classList.remove('is-active-slot');
        scheduleSlotFadeOut('right', UNHOVER_LINGER_MS);
      }
    };

    const readServiceAttrs = (card) =>
      buildServiceDetail({
        id: card.getAttribute('data-service-id'),
        title: card.getAttribute('data-service-title'),
        category: card.getAttribute('data-category'),
        plan: card.getAttribute('data-plan'),
        price: card.getAttribute('data-price'),
        desc: card.getAttribute('data-desc'),
        deliverables: card.getAttribute('data-deliverables'),
        media: card.getAttribute('data-media'),
      });

    const openServiceDetail = (detail) => {
      if (!detailDialog) {
        openWizard({
          category: detail.category,
          title: detail.title,
          plan: detail.plan,
          ctaSource: `service-card:${detail.id || 'card'}`,
        });
        return;
      }

      activeDetailService = detail;
      if (detailCatEl) detailCatEl.textContent = detail.categoryLabel;
      if (detailTitleEl) detailTitleEl.textContent = detail.title;
      if (detailPriceRow) detailPriceRow.hidden = !detail.price;
      if (detailPriceEl) detailPriceEl.textContent = detail.price || '';
      if (detailDescEl) detailDescEl.textContent = detail.desc;

      if (detailListEl) {
        detailListEl.innerHTML = '';
        detail.deliverables.forEach((item) => {
          const li = document.createElement('li');
          li.textContent = item;
          detailListEl.appendChild(li);
        });
      }

      if (detailImgEl && detail.media) {
        detailImgEl.setAttribute('src', detail.media);
        detailImgEl.setAttribute('alt', `${detail.title} — exemplu HrlDEV`);
      }

      detailDialog.showModal();
      trackEvent('service_detail_open', detail.title, {
        category: detail.category,
        service_id: detail.id,
      });
    };

    catalog.addEventListener('mouseover', (e) => {
      const card = e.target.closest('[data-service-card]');
      if (card) showHoverPreviews(card);
    });

    catalog.addEventListener('mouseout', (e) => {
      const leftCard = e.target.closest('[data-service-card]');
      if (!leftCard) return;
      const enteredCard = e.relatedTarget && typeof e.relatedTarget.closest === 'function'
        ? e.relatedTarget.closest('[data-service-card]')
        : null;
      if (!enteredCard) {
        scheduleAllFadeOut();
      }
    });

    catalog.addEventListener('focusin', (e) => {
      const card = e.target.closest('[data-service-card]');
      if (card) showHoverPreviews(card);
    });

    catalog.addEventListener('mouseleave', scheduleAllFadeOut);
    catalog.addEventListener('focusout', (e) => {
      if (!e.relatedTarget || !catalog.contains(e.relatedTarget)) {
        scheduleAllFadeOut();
      }
    });

    const tabBar = document.querySelector('[data-services-tabs]');
    if (tabBar) {
      tabBar.addEventListener('click', resetAllPreviewsImmediate);
    }

    if (detailConsultBtn) {
      detailConsultBtn.addEventListener('click', () => {
        const svc = activeDetailService;
        if (detailDialog && detailDialog.open) detailDialog.close();
        openWizard({
          category: svc ? svc.category : 'consultatie',
          title: svc ? svc.title : '',
          plan: svc ? svc.plan : 'consultatie',
          ctaSource: `service-detail:${svc && svc.id ? svc.id : 'card'}`,
        });
      });
    }

    if (detailBookBtn) {
      detailBookBtn.addEventListener('click', () => {
        const svc = activeDetailService;
        if (detailDialog && detailDialog.open) detailDialog.close();
        const ctx = {
          category: svc ? svc.category : 'consultatie',
          title: svc ? svc.title : '',
          plan: svc ? svc.plan : 'consultatie',
          ctaSource: `service-detail-book:${svc && svc.id ? svc.id : 'card'}`,
        };
        trackEvent('cta_click', 'Service Detail Book', {
          service: svc ? svc.title : null,
        });
        if (typeof openBookingGate === 'function') openBookingGate(ctx);
        else openWizard(ctx);
      });
    }

    if (detailCloseBtn && detailDialog) {
      detailCloseBtn.addEventListener('click', () => detailDialog.close());
    }
    if (detailDialog) {
      detailDialog.addEventListener('click', (e) => {
        if (e.target === detailDialog) detailDialog.close();
      });
    }

    // Clicking any service item opens its detail popup (with consultation/booking CTAs)
    catalog.addEventListener('click', (e) => {
      const card = e.target.closest('[data-service-card]');
      if (!card) return;
      openServiceDetail(readServiceAttrs(card));
    });

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-contact]');
      if (!btn) return;
      e.preventDefault();
      openWizard({
        plan: btn.getAttribute('data-plan'),
        ctaSource: btn.getAttribute('data-cta-source') || 'contact',
        category: btn.getAttribute('data-category') || 'consultatie',
        title: btn.getAttribute('data-service-title') || '',
      });
    });

    wizardForm.addEventListener('change', (e) => {
      syncCheckedClasses();
      const input = e.target;
      if (!reducedMotion && input && input.matches('.wizard-choice input') && input.checked) {
        const tile = input.closest('.wizard-choice');
        if (tile && typeof tile.animate === 'function') {
          tile.animate(
            [
              { transform: 'scale(0.97)' },
              { transform: 'scale(1.015)', offset: 0.55 },
              { transform: 'scale(1)' },
            ],
            { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
          );
        }
      }
      if (input && input.name === 'category') {
        updateProgress(false);
      }
    });

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        const steps = getActiveSteps();
        const idx = steps.indexOf(currentStep);
        if (idx > 0) goToStep(steps[idx - 1]);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (!validateStep(currentStep)) {
          shakeActivePanel();
          return;
        }
        const steps = getActiveSteps();
        const idx = steps.indexOf(currentStep);
        if (idx >= 0 && idx < steps.length - 1) goToStep(steps[idx + 1]);
      });
    }

    if (closeBtn) closeBtn.addEventListener('click', () => dialog.close());
    if (doneBtn) doneBtn.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });

    wizardForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors();
      clearStatus();

      const requireTurnstile = !bypassLocalTurnstile && hasTurnstileSiteKey;
      const draft = gatherDraft();
      const result = validateLeadWizard(draft, {
        minFillMs: 2500,
        requireTurnstile,
      });

      if (result.spam) {
        wizardForm.reset();
        showCompleteScreen();
        return;
      }

      if (!result.valid) {
        if (result.errors.category) return goToStep(1), setError('category', result.errors.category);
        if (result.errors.pack) return goToStep(2), setError('pack', result.errors.pack);
        if (result.errors.phone || result.errors.email) {
          goToStep(3);
          if (result.errors.phone) setError('phone', result.errors.phone, '#wizard-phone');
          if (result.errors.email) setError('email', result.errors.email, '#wizard-email');
          return;
        }
        if (result.errors.days) return goToStep(4), setError('days', result.errors.days);
        if (result.errors.intervals || result.errors.turnstile) {
          if (result.errors.intervals) setError('intervals', result.errors.intervals);
          if (result.errors.turnstile) setError('turnstile', result.errors.turnstile);
          shakeActivePanel();
        }
        return;
      }

      try {
        const last = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
        if (Date.now() - last < WIZARD_COOLDOWN_MS) {
          showStatusText('error', 'Ai trimis deja o solicitare acum câteva secunde. Încearcă din nou imediat.');
          return;
        }
        const sessionCount = Number(sessionStorage.getItem(SESSION_COUNT_KEY) || 0);
        if (sessionCount >= WIZARD_SESSION_LIMIT) {
          showStatusText(
            'error',
            'Ai atins limita de solicitări pentru această sesiune. Te rugăm să încerci din nou mai târziu.'
          );
          return;
        }
      } catch {
        /* storage unavailable */
      }

      const message = formatWizardLeadMessage(result.cleaned);
      // ponytail: Direct Supabase PostgREST insert validates client-side with Turnstile widget & sanitization;
      // upgrade path: proxy submission through supabase/functions/submit-lead for server-side Turnstile siteverify.
      const payload = {
        name: deriveLeadNameFromEmail(result.cleaned.email),
        email: result.cleaned.email,
        phone: result.cleaned.phone,
        plan: result.cleaned.plan,
        message,
        source_page: window.location.pathname || '/servicii.html',
        cta_source: sanitizeText(draft.cta_source || 'services-wizard', 80),
        utm_source: sessionCtx.utm_source,
        utm_medium: sessionCtx.utm_medium,
        utm_campaign: sessionCtx.utm_campaign,
        referrer: sessionCtx.referrer,
        session_id: sessionCtx.session_id,
      };

      submitBtn.disabled = true;
      const originalLabel = submitBtn.textContent;
      submitBtn.textContent = requireTurnstile && config.supabaseUrl ? 'Se verifică...' : 'Se trimite...';

      try {
        if (requireTurnstile && config.supabaseUrl) {
          const verifyResult = await verifyTurnstileServerSide(draft.turnstileToken, 'lead_wizard');
          if (!verifyResult.ok) {
            if (window.turnstile && turnstileWidgetId !== null) {
              turnstileToken = '';
              window.turnstile.reset(turnstileWidgetId);
            }
            setError('turnstile', verifyResult.error || 'Verificarea Turnstile a eșuat. Reîncearcă.');
            shakeActivePanel();
            return;
          }
          submitBtn.textContent = 'Se trimite...';
        }

        const res = await supabaseInsert('leads', payload);
        try {
          localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
          const prevCount = Number(sessionStorage.getItem(SESSION_COUNT_KEY) || 0);
          sessionStorage.setItem(SESSION_COUNT_KEY, String(prevCount + 1));
        } catch {
          /* ignore storage errors */
        }
        trackEvent('lead_submit_success', payload.plan, {
          cta_source: payload.cta_source,
          simulated: res.simulated,
          category: result.cleaned.category,
          pack: result.cleaned.pack,
          call_days: result.cleaned.callDays,
          call_intervals: result.cleaned.callIntervals,
        });
        if (window.turnstile && turnstileWidgetId !== null) {
          turnstileToken = '';
          window.turnstile.reset(turnstileWidgetId);
        }
        showCompleteScreen();
      } catch {
        trackEvent('lead_submit_error', payload.plan, { cta_source: payload.cta_source });
        if (window.turnstile && turnstileWidgetId !== null) {
          turnstileToken = '';
          window.turnstile.reset(turnstileWidgetId);
        }
        showErrorWithMailto(result.cleaned, payload.plan, message);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalLabel;
      }
    });
  }

  /* 10. Full-Screen Showcase Sheet Tracking & Snippet Reload (index.html #portofoliu) */
  function initInteractiveShowcases() {
    const items = [...document.querySelectorAll('[data-showcase-project]')];
    if (!items.length) return;

    const header = document.querySelector('.site-header');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const controllers = [];
    let rafPending = false;
    let headerHeight = header ? header.offsetHeight : 88;
    let lastActiveId = '';

    const updateHeaderHeight = () => {
      headerHeight = header ? header.offsetHeight : 88;
    };

    const syncShowcase = () => {
      rafPending = false;
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;
      const topBand = headerHeight + 24;
      let activeId = null;

      for (let i = 0; i < items.length; i++) {
        const rect = items[i].getBoundingClientRect();
        if (rect.top <= topBand && rect.bottom > topBand) {
          activeId = items[i].getAttribute('data-showcase-project');
        }
        if ((rect.bottom < 0 || rect.top > vh) && controllers[i]) {
          controllers[i].setInteractive(false);
        }
        if (controllers[i]) controllers[i].invalidateRect();
      }

      const nextActive = activeId || '';
      if (nextActive !== lastActiveId) {
        lastActiveId = nextActive;
        if (activeId) {
          document.body.dataset.activeShowcase = activeId;
          document.body.dataset.showcaseFull = 'true';
        } else {
          delete document.body.dataset.activeShowcase;
          delete document.body.dataset.showcaseFull;
        }
        items.forEach((el) => {
          el.classList.toggle('is-active', el.getAttribute('data-showcase-project') === activeId);
        });
      }
    };

    const scheduleSync = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(syncShowcase);
    };

    items.forEach((el) => {
      const id = el.getAttribute('data-showcase-project');
      const stage = el.querySelector('.showcase-stage');
      const shell = el.querySelector('[data-showcase-shell]');
      const unlockBtn = el.querySelector('[data-showcase-unlock]');
      const cursor = el.querySelector('[data-showcase-cursor]');
      const focusBtn = el.querySelector('[data-showcase-focus]');
      let interactive = false;
      let shellRect = null;

      if (focusBtn && stage) {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        focusBtn.addEventListener('click', () => {
          stage.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        });
      }

      const setInteractive = (enabled) => {
        if (interactive === enabled) return;
        interactive = enabled;
        if (shell) shell.classList.toggle('is-interactive', enabled);
        if (stage) stage.classList.toggle('is-interactive', enabled);
        if (enabled && cursor) cursor.classList.remove('is-visible');
      };

      const invalidateRect = () => {
        shellRect = null;
      };

      controllers.push({ shell, isInteractive: () => interactive, setInteractive, invalidateRect });

      if (unlockBtn) {
        unlockBtn.addEventListener('click', () => {
          controllers.forEach((ctrl) => {
            if (ctrl.setInteractive !== setInteractive) ctrl.setInteractive(false);
          });
          setInteractive(true);
          trackEvent('cta_click', 'Showcase Snippet Interact', { project: id });
        });

        const moveCursor = (e) => {
          if (interactive || !finePointer.matches || !shell || !cursor) return;
          if (!shellRect) shellRect = shell.getBoundingClientRect();
          const pos = computeShowcaseCursorPos(e.clientX, e.clientY, shellRect);
          cursor.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) translate(-50%, -115%)`;
          cursor.classList.add('is-visible');
        };

        unlockBtn.addEventListener('pointerenter', (e) => {
          shellRect = shell ? shell.getBoundingClientRect() : null;
          moveCursor(e);
        });
        unlockBtn.addEventListener('pointermove', moveCursor);
        unlockBtn.addEventListener('pointerleave', () => {
          shellRect = null;
          if (cursor) cursor.classList.remove('is-visible');
        });
      }
    });

    const lockAll = () => {
      controllers.forEach((ctrl) => ctrl.setInteractive(false));
    };

    document.addEventListener('pointerdown', (e) => {
      controllers.forEach((ctrl) => {
        if (ctrl.isInteractive() && (!ctrl.shell || !ctrl.shell.contains(e.target))) {
          ctrl.setInteractive(false);
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') lockAll();
    });

    window.addEventListener('message', (e) => {
      if (e.data === 'hrldev-showcase-exit') lockAll();
    });

    syncShowcase();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', () => {
      updateHeaderHeight();
      scheduleSync();
    }, { passive: true });
  }

  /* 11. Inline Expandable Editorial Copy (index.html #despre-noi) */
  function initExpandableCopy() {
    const blocks = [...document.querySelectorAll('[data-expandable-copy]')];
    if (!blocks.length) return;

    blocks.forEach((block) => {
      const shortEl = block.querySelector('[data-expand-short]');
      const fullEl = block.querySelector('[data-expand-full]');
      const toggle = block.querySelector('[data-expand-toggle]');
      if (!shortEl || !fullEl || !toggle) return;

      const labelMore = toggle.getAttribute('data-label-more') || 'Citește mai mult';
      const labelLess = toggle.getAttribute('data-label-less') || 'Arată mai puțin';
      let expanded = false;

      toggle.addEventListener('click', () => {
        expanded = !expanded;
        shortEl.hidden = expanded;
        fullEl.hidden = !expanded;
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.textContent = expanded ? labelLess : labelMore;
      });
    });
  }

  /* 12. Editorial Services 3-Category Tab Switcher (servicii.html) */
  function initServicesTabs() {
    const tabList = document.querySelector('[data-services-tabs]');
    if (!tabList) return;

    const tabs = [...tabList.querySelectorAll('[data-services-tab]')];
    const panels = [...document.querySelectorAll('[data-services-panel]')];
    if (!tabs.length || !panels.length) return;

    const validTabs = tabs.map((t) => String(t.getAttribute('data-services-tab') || '').trim().toLowerCase()).filter(Boolean);

    const activateTab = (tabId, moveFocus) => {
      const target = resolveServicesTab(validTabs, tabId);
      tabs.forEach((tab) => {
        const isActive = tab.getAttribute('data-services-tab') === target;
        tab.classList.toggle('is-active', isActive);
        tab.setAttribute('aria-selected', String(isActive));
        tab.setAttribute('tabindex', isActive ? '0' : '-1');
        if (isActive && moveFocus) tab.focus();
      });
      panels.forEach((panel) => {
        const isMatch = panel.getAttribute('data-services-panel') === target;
        panel.hidden = !isMatch;
      });
    };

    const params = new URLSearchParams(window.location.search || '');
    const initialRequested = params.get('tab') || window.location.hash.replace(/^#/, '');
    if (initialRequested) {
      activateTab(initialRequested, false);
    }

    tabList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-services-tab]');
      if (!btn) return;
      const tabId = btn.getAttribute('data-services-tab');
      activateTab(tabId, false);
      trackEvent('cta_click', 'Services Category Tab', { tab: tabId });
    });

    tabList.addEventListener('keydown', (e) => {
      const activeIdx = tabs.findIndex((t) => t.classList.contains('is-active'));
      if (activeIdx === -1) return;
      let nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (activeIdx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (activeIdx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      activateTab(tabs[nextIdx].getAttribute('data-services-tab'), true);
    });
  }

  /* 13. General Book-a-Meeting Turnstile Gate -> Koalendar Redirect */
  function initBookingGate() {
    let dialog = document.getElementById('booking-dialog');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'booking-dialog';
      dialog.className = 'modal modal--rfth-booking';
      dialog.setAttribute('aria-labelledby', 'booking-dialog-title');

      const bar = document.createElement('div');
      bar.className = 'rfth-booking-modal__bar';
      const kicker = document.createElement('span');
      kicker.className = 'rfth-service-modal__cat';
      kicker.textContent = 'Programează o întâlnire';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'rfth-service-modal__close';
      closeBtn.setAttribute('data-booking-close', '');
      closeBtn.setAttribute('aria-label', 'Închide fereastra');
      closeBtn.innerHTML = '&times;';
      bar.appendChild(kicker);
      bar.appendChild(closeBtn);

      const titleEl = document.createElement('h2');
      titleEl.id = 'booking-dialog-title';
      titleEl.className = 'rfth-booking-modal__title';
      titleEl.textContent = 'Rezervă o discuție în calendar';

      const ctxEl = document.createElement('p');
      ctxEl.className = 'rfth-booking-modal__context';
      ctxEl.setAttribute('data-booking-context', '');
      ctxEl.hidden = true;

      const descEl = document.createElement('p');
      descEl.className = 'rfth-booking-modal__desc';
      descEl.textContent =
        'Confirmă mai jos că ești om prin Cloudflare Turnstile și te redirecționăm direct către calendarul nostru pentru a alege ziua și ora potrivită.';

      const turnstileEl = document.createElement('div');
      turnstileEl.className = 'turnstile-box rfth-booking-modal__turnstile';
      turnstileEl.setAttribute('data-booking-turnstile', '');

      const statusEl = document.createElement('p');
      statusEl.className = 'rfth-booking-modal__status';
      statusEl.setAttribute('data-booking-status', '');
      statusEl.setAttribute('role', 'status');
      statusEl.setAttribute('aria-live', 'polite');

      const proceedBtn = document.createElement('button');
      proceedBtn.type = 'button';
      proceedBtn.className = 'rfth-service-modal__cta rfth-service-modal__cta--primary rfth-booking-modal__cta';
      proceedBtn.setAttribute('data-booking-proceed', '');
      proceedBtn.disabled = true;
      proceedBtn.textContent = 'Continuă spre calendar';

      const fallbackWrap = document.createElement('p');
      fallbackWrap.className = 'rfth-booking-modal__fallback';
      fallbackWrap.appendChild(document.createTextNode('Preferi să ne scrii un mesaj? '));
      const fallbackBtn = document.createElement('button');
      fallbackBtn.type = 'button';
      fallbackBtn.className = 'rfth-inline-link';
      fallbackBtn.setAttribute('data-booking-fallback', '');
      fallbackBtn.textContent = 'Completează formularul aici.';
      fallbackWrap.appendChild(fallbackBtn);

      dialog.appendChild(bar);
      dialog.appendChild(titleEl);
      dialog.appendChild(ctxEl);
      dialog.appendChild(descEl);
      dialog.appendChild(turnstileEl);
      dialog.appendChild(statusEl);
      dialog.appendChild(proceedBtn);
      dialog.appendChild(fallbackWrap);
      document.body.appendChild(dialog);
    }

    const closeBtn = dialog.querySelector('[data-booking-close]');
    const ctxEl = dialog.querySelector('[data-booking-context]');
    const turnstileBox = dialog.querySelector('[data-booking-turnstile]');
    const statusEl = dialog.querySelector('[data-booking-status]');
    const proceedBtn = dialog.querySelector('[data-booking-proceed]');
    const fallbackBtn = dialog.querySelector('[data-booking-fallback]');

    let turnstileToken = '';
    let turnstileWidgetId = null;
    let serverVerified = false;
    let verifiedRedirectUrl = '';
    let verifyAttemptId = 0;
    let redirectTimer = null;
    let activeCtx = {};

    const isFileProtocol = window.location.protocol === 'file:';
    const isLocalPreview = isLocalPreviewOrigin(window.location.protocol, window.location.hostname);
    const enableTurnstileOnLocalhost = Boolean(config.enableTurnstileOnLocalhost);

    const cancelRedirect = () => {
      if (redirectTimer) {
        window.clearTimeout(redirectTimer);
        redirectTimer = null;
      }
    };

    const currentGateState = () =>
      resolveBookingGateState({
        bookingUrl: verifiedRedirectUrl || config.bookingUrl || DEFAULT_BOOKING_URL,
        supabaseUrl: config.supabaseUrl,
        turnstileSiteKey: config.turnstileSiteKey,
        turnstileToken,
        serverVerified,
        isFileProtocol,
        isLocalPreview,
        enableTurnstileOnLocalhost,
      });

    const navigateToCalendar = () => {
      cancelRedirect();
      const state = currentGateState();
      if (!state.canProceed) return;
      trackEvent('booking_redirect', activeCtx.ctaSource || 'booking-gate', {
        url: state.url,
        plan: activeCtx.plan || null,
      });
      window.location.assign(state.url);
    };

    const setStatus = (mode, text) => {
      if (!statusEl) return;
      statusEl.className = 'rfth-booking-modal__status';
      if (mode) statusEl.classList.add(`rfth-booking-modal__status--${mode}`);
      statusEl.textContent = text || '';
    };

    const syncProceedButton = () => {
      const state = currentGateState();
      if (proceedBtn) proceedBtn.disabled = !state.canProceed;
    };

    const openGate = (ctx) => {
      cancelRedirect();
      verifyAttemptId++;
      activeCtx = ctx || {};
      turnstileToken = '';
      serverVerified = false;
      verifiedRedirectUrl = '';
      setStatus('', '');

      const contextLabel = sanitizeText(activeCtx.title || '', 120);
      if (ctxEl) {
        if (contextLabel) {
          ctxEl.textContent = `Subiect selectat: ${contextLabel}`;
          ctxEl.hidden = false;
        } else {
          ctxEl.textContent = '';
          ctxEl.hidden = true;
        }
      }

      if (fallbackBtn) {
        fallbackBtn.closest('.rfth-booking-modal__fallback').hidden = typeof openFallbackLeadForm !== 'function';
      }

      syncProceedButton();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      trackEvent('booking_gate_open', activeCtx.ctaSource || 'contact', {
        plan: sanitizePlan(activeCtx.plan),
        service: contextLabel || null,
      });

      mountTurnstileWidget(turnstileBox, {
        siteKey: config.turnstileSiteKey,
        isFileProtocol,
        isLocalPreview,
        enableTurnstileOnLocalhost,
        localMessage:
          'Verificarea Cloudflare Turnstile se activează automat pe domeniul public (hrldev.ro). În previzualizarea locală poți deschide calendarul direct mai jos.',
        getWidgetId: () => turnstileWidgetId,
        setWidgetId: (id) => {
          turnstileWidgetId = id;
        },
        onReset: () => {
          verifyAttemptId++;
          turnstileToken = '';
          serverVerified = false;
          verifiedRedirectUrl = '';
          setStatus('', '');
          syncProceedButton();
        },
        onLocalReady: () => {
          syncProceedButton();
        },
        onSuccess: async (tok) => {
          const attempt = ++verifyAttemptId;
          turnstileToken = tok;
          serverVerified = false;
          verifiedRedirectUrl = '';

          const preCheck = currentGateState();
          if (preCheck.requireServerVerify) {
            syncProceedButton();
            setStatus('', 'Verificăm pe server...');
            const verifyResult = await verifyTurnstileServerSide(tok, 'booking');
            if (attempt !== verifyAttemptId || !dialog.open) return;

            if (!verifyResult.ok) {
              cancelRedirect();
              turnstileToken = '';
              serverVerified = false;
              verifiedRedirectUrl = '';
              syncProceedButton();
              setStatus('error', verifyResult.error || 'Verificarea pe server a eșuat. Reîncearcă.');
              if (window.turnstile && turnstileWidgetId !== null) {
                window.turnstile.reset(turnstileWidgetId);
              }
              return;
            }
            if (verifyResult.redirectUrl) verifiedRedirectUrl = verifyResult.redirectUrl;
          }

          serverVerified = true;
          syncProceedButton();
          setStatus('verified', 'Verificare reușită, te redirecționăm către calendar...');
          trackEvent('booking_turnstile_verified', activeCtx.ctaSource || 'booking-gate', {
            server_verified: preCheck.requireServerVerify,
          });
          cancelRedirect();
          redirectTimer = window.setTimeout(navigateToCalendar, 650);
        },
        onExpired: () => {
          cancelRedirect();
          verifyAttemptId++;
          turnstileToken = '';
          serverVerified = false;
          verifiedRedirectUrl = '';
          syncProceedButton();
          setStatus('error', 'Verificarea a expirat. Te rugăm să bifezi din nou.');
        },
        onError: (errorCode) => {
          cancelRedirect();
          verifyAttemptId++;
          turnstileToken = '';
          serverVerified = false;
          verifiedRedirectUrl = '';
          syncProceedButton();
          if (errorCode) console.warn('Cloudflare Turnstile error:', errorCode);
          setStatus('error', formatTurnstileError(errorCode));
        },
        onUnavailable: () => {
          setStatus('error', 'Nu am putut încărca Cloudflare Turnstile. Verifică conexiunea sau folosește formularul.');
        },
      });
    };

    openBookingGate = openGate;

    if (proceedBtn) {
      proceedBtn.addEventListener('click', navigateToCalendar);
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        cancelRedirect();
        dialog.close();
      });
    }

    dialog.addEventListener('close', cancelRedirect);
    dialog.addEventListener('cancel', cancelRedirect);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        cancelRedirect();
        dialog.close();
      }
    });

    if (fallbackBtn) {
      fallbackBtn.addEventListener('click', () => {
        cancelRedirect();
        const ctx = { ...activeCtx };
        dialog.close();
        if (typeof openFallbackLeadForm === 'function') openFallbackLeadForm(ctx);
      });
    }

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-book-meeting]');
      if (!btn) return;
      e.preventDefault();
      openGate({
        plan: btn.getAttribute('data-plan') || 'general',
        ctaSource: btn.getAttribute('data-cta-source') || 'book-meeting',
        title: btn.getAttribute('data-service-title') || '',
        category: btn.getAttribute('data-category') || '',
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initCurtainStack();
    initStickyHeader();
    initScrollTopButtons();
    initMobileNav();
    initScrollReveals();
    initLightbox();
    initPortfolioFilters();
    initExpandableCopy();
    initLeadModal();
    initCallNow();
    initServicesTabs();
    initServicesCardsAndWizard();
    initBookingGate();
    initInteractiveShowcases();
    initTelemetry();
    initAmbientVideos();
  });
})();
