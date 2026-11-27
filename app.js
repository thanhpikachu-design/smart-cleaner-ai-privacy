/**
 * AI Cleaner: Smart Storage — 21-Locale Auto-Detecting Landing Page Controller
 * - Automatically detects visitor language via URL (?lang= / ?hl=), saved preference,
 *   navigator.languages[], navigator.language, and Intl locale (including zh-CN vs zh-TW,
 *   pt-BR vs pt, id/in, fil/tl, and Arabic RTL layout).
 * - Listens to live browser `languagechange` events when in Auto mode.
 * - Preserves UTM / Click-ID attribution straight into Google Play Install Referrer.
 */

const TRACKING_CONFIG = {
  packageId: "com.smartcleaner.storage.ai",
  googleAdsConversionLabel: "AW-XXXXXXXXXX/YYYYYYYYYYYY", // Điền mã chuyển đổi Google Ads khi chạy chiến dịch
};

const STORAGE_KEY_LANG = "sc_lp_lang_pref"; // "auto" or explicit locale code

function normalizeTagToSupported(rawTag) {
  if (!rawTag || typeof rawTag !== "string") return null;
  const tag = rawTag.trim().replace("_", "-").toLowerCase();
  const supported = window.LP_SUPPORTED_LOCALES || [];
  const codes = new Set(supported.map((x) => x.code));

  // 1. Exact case-insensitive match
  for (const item of supported) {
    if (item.code.toLowerCase() === tag) return item.code;
  }

  // 2. Regional Chinese & Portuguese disambiguation
  if (tag.startsWith("zh")) {
    if (tag.includes("tw") || tag.includes("hk") || tag.includes("mo") || tag.includes("hant")) {
      return "zh-TW";
    }
    return "zh-CN";
  }
  if (tag.startsWith("pt")) {
    if (tag.includes("pt") && !tag.includes("br")) return "pt";
    return "pt-BR";
  }

  // 3. Legacy ISO aliases (Android/Browser quirks)
  const base = tag.split("-")[0];
  const aliasMap = { in: "id", tl: "fil", fil: "fil", iw: "en", jv: "id" };
  if (aliasMap[base] && codes.has(aliasMap[base])) return aliasMap[base];

  // 4. Base language prefix match (e.g., es-MX -> es, fr-CA -> fr, ar-SA -> ar, vi-VN -> vi)
  if (codes.has(base)) return base;

  return null;
}

function detectBrowserLanguage() {
  const candidates = [];
  if (Array.isArray(navigator.languages)) {
    candidates.push(...navigator.languages);
  }
  if (navigator.language) candidates.push(navigator.language);
  try {
    const intlLoc = Intl.DateTimeFormat().resolvedOptions().locale;
    if (intlLoc) candidates.push(intlLoc);
  } catch (_) {}

  for (const cand of candidates) {
    const matched = normalizeTagToSupported(cand);
    if (matched) return matched;
  }
  return "en";
}

function resolveInitialModeAndLang() {
  const params = new URLSearchParams(window.location.search);
  const urlLang = normalizeTagToSupported(params.get("lang") || params.get("hl"));
  if (urlLang) {
    return { mode: urlLang, lang: urlLang };
  }
  let saved = "auto";
  try {
    saved = localStorage.getItem(STORAGE_KEY_LANG) || "auto";
  } catch (_) {}

  if (saved !== "auto") {
    const validSaved = normalizeTagToSupported(saved);
    if (validSaved) return { mode: validSaved, lang: validSaved };
  }
  return { mode: "auto", lang: detectBrowserLanguage() };
}

let state = resolveInitialModeAndLang();

function getLocaleMeta(code) {
  return (window.LP_SUPPORTED_LOCALES || []).find((x) => x.code === code) || {
    code: "en",
    flag: "🇺🇸",
    nativeName: "English",
    rtl: false,
  };
}

function applyLang(langCode, modeOverride) {
  if (modeOverride) state.mode = modeOverride;
  state.lang = langCode;

  const dict = (window.LP_I18N && window.LP_I18N[langCode]) || window.LP_I18N.en;
  const fallback = window.LP_I18N.en;
  const meta = getLocaleMeta(langCode);

  document.documentElement.lang = langCode;
  document.documentElement.dir = meta.rtl ? "rtl" : "ltr";

  // Update <title> & <meta name="description"> for localized SEO & social preview
  if (dict.meta_title || fallback.meta_title) {
    document.title = dict.meta_title || fallback.meta_title;
  }
  const metaDesc = document.getElementById("metaDesc");
  if (metaDesc && (dict.meta_desc || fallback.meta_desc)) {
    metaDesc.setAttribute("content", dict.meta_desc || fallback.meta_desc);
  }

  // Update all [data-i18n] DOM nodes
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const val = dict[key] || fallback[key];
    if (val) el.textContent = val;
  });

  // Update top language button label
  const lbl = document.getElementById("langCurrentLabel");
  if (lbl) {
    lbl.textContent =
      state.mode === "auto"
        ? `${meta.flag} ${meta.nativeName} • Auto`
        : `${meta.flag} ${meta.nativeName}`;
  }

  // Swap localized screenshot assets (VI uses Vietnamese UI screenshots, others use International EN UI)
  const assetLang = langCode === "vi" ? "vi" : "en";
  for (let i = 1; i <= 4; i++) {
    const img = document.getElementById(`gal${i}`);
    if (img) img.src = `assets/${assetLang}_slide_0${i}.png`;
  }
  const heroVid = document.getElementById("heroPhoneVideo");
  if (heroVid) {
    const targetVert = `assets/promo_vertical_${assetLang}.mp4`;
    heroVid.poster = `assets/${assetLang}_slide_01.png`;
    if (!heroVid.getAttribute("src") || !heroVid.getAttribute("src").endsWith(targetVert)) {
      heroVid.src = targetVert;
      heroVid.play().catch(() => {});
    }
  }
  const wideVid = document.getElementById("widePromoVideo");
  if (wideVid) {
    const targetWide = `assets/promo_landscape_${assetLang}.mp4`;
    if (!wideVid.getAttribute("src") || !wideVid.getAttribute("src").endsWith(targetWide)) {
      wideVid.src = targetWide;
    }
  }

  renderLanguageMenu();
  decorateStoreLinks();
}

function selectLanguageMode(mode) {
  try {
    localStorage.setItem(STORAGE_KEY_LANG, mode);
  } catch (_) {}
  const targetLang = mode === "auto" ? detectBrowserLanguage() : mode;
  applyLang(targetLang, mode);
  closeLangMenu();
}

function renderLanguageMenu() {
  const menu = document.getElementById("langMenu");
  if (!menu) return;
  const dict = (window.LP_I18N && window.LP_I18N[state.lang]) || window.LP_I18N.en;
  const detectedCode = detectBrowserLanguage();
  const detectedMeta = getLocaleMeta(detectedCode);

  menu.innerHTML = "";

  const hint = document.createElement("div");
  hint.className = "lang-auto-hint";
  hint.textContent = `${dict.lang_detected_prefix || "Detected"}: ${detectedMeta.flag} ${detectedMeta.nativeName}`;
  menu.appendChild(hint);

  // Auto option first
  const autoBtn = document.createElement("button");
  autoBtn.type = "button";
  autoBtn.className = `lang-option${state.mode === "auto" ? " active" : ""}`;
  autoBtn.innerHTML = `<span>🌐 ${dict.lang_auto_option || "Auto (Match Browser)"}</span><span>${state.mode === "auto" ? "✓" : ""}</span>`;
  autoBtn.addEventListener("click", () => selectLanguageMode("auto"));
  menu.appendChild(autoBtn);

  // All 21 locales
  (window.LP_SUPPORTED_LOCALES || []).forEach((loc) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const isAct = state.mode === loc.code;
    btn.className = `lang-option${isAct ? " active" : ""}`;
    btn.innerHTML = `<span>${loc.flag} ${loc.nativeName}</span><span>${isAct ? "✓" : ""}</span>`;
    btn.addEventListener("click", () => selectLanguageMode(loc.code));
    menu.appendChild(btn);
  });
}

function closeLangMenu() {
  const menu = document.getElementById("langMenu");
  const toggle = document.getElementById("langToggle");
  if (menu) menu.classList.remove("open");
  if (toggle) toggle.setAttribute("aria-expanded", "false");
}

function initLanguageDropdown() {
  const toggle = document.getElementById("langToggle");
  const menu = document.getElementById("langMenu");
  const wrap = document.getElementById("langDropdown");
  if (!toggle || !menu) return;

  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    const isOpen = menu.classList.toggle("open");
    toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
  });

  document.addEventListener("click", (e) => {
    if (wrap && !wrap.contains(e.target)) closeLangMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLangMenu();
  });

  // React instantaneously if user changes system/browser language while in Auto mode
  window.addEventListener("languagechange", () => {
    if (state.mode === "auto") {
      applyLang(detectBrowserLanguage(), "auto");
    }
  });
}

function decorateStoreLinks() {
  const params = new URLSearchParams(window.location.search);
  const utmParts = [];
  ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "ttclid"].forEach((k) => {
    if (params.get(k)) utmParts.push(`${k}=${encodeURIComponent(params.get(k))}`);
  });
  const baseUrl = `https://play.google.com/store/apps/details?id=${TRACKING_CONFIG.packageId}&hl=${encodeURIComponent(state.lang)}`;
  const finalUrl = utmParts.length > 0 ? `${baseUrl}&referrer=${encodeURIComponent(utmParts.join("&"))}` : baseUrl;

  document.querySelectorAll(".js-store-link").forEach((a) => {
    a.href = finalUrl;
    if (!a.dataset.boundTrack) {
      a.dataset.boundTrack = "1";
      a.addEventListener("click", () => {
        if (typeof window.gtag === "function") {
          window.gtag("event", "conversion", { send_to: TRACKING_CONFIG.googleAdsConversionLabel });
        }
        if (typeof window.fbq === "function") window.fbq("track", "Lead");
        if (typeof window.ttq === "object" && window.ttq.track) window.ttq.track("ClickButton");
      });
    }
  });
}

function initCalculator() {
  const slider = document.getElementById("storageRange");
  const curEl = document.getElementById("currentGbVal");
  const dupEl = document.getElementById("dupSavedVal");
  const compEl = document.getElementById("compSavedVal");
  const totEl = document.getElementById("totalSavedVal");
  if (!slider) return;
  const update = () => {
    const gb = parseFloat(slider.value);
    const dup = gb * 0.15;
    const comp = gb * 0.40;
    curEl.textContent = `${gb} GB`;
    dupEl.textContent = `${dup.toFixed(1)} GB`;
    compEl.textContent = `${comp.toFixed(1)} GB`;
    totEl.textContent = `${(dup + comp).toFixed(1)} GB`;
  };
  slider.addEventListener("input", update);
  update();
}

initLanguageDropdown();
initCalculator();
applyLang(state.lang, state.mode);
