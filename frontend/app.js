/* ============================================================================
 * B2B Extension Forge — Front-end logic (vanilla JavaScript)
 *
 * Talks to the Python FastAPI backend:
 *   GET  /api/extensions        → catalog JSON
 *   POST /api/build             → NDJSON streaming build simulator
 *
 * State is persisted in localStorage so installed extensions survive reloads.
 * ============================================================================ */

"use strict";

// ---------------------------------------------------------------------------
// Tiny DOM helpers
// ---------------------------------------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const h = (tag, props = {}, children = []) => {
  const el = document.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  });
  (Array.isArray(children) ? children : [children]).forEach((c) => {
    if (c == null) return;
    if (typeof c === "string" || typeof c === "number") el.appendChild(document.createTextNode(String(c)));
    else el.appendChild(c);
  });
  return el;
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const STATE = {
  extensions: [],
  categories: [],
  installed: [],
  filter: { query: "", type: "all", category: "all" },
  buildRequest: null,
  previewExt: null,
  buildState: {
    logs: [],
    activeStep: -1,
    stepStatuses: {},
    progress: 0,
    extMeta: null,
    files: [],
    fileContents: {},
    activeFile: "",
    done: false,
  },
};

const STORAGE_KEY = "b2b-forge-installed";

function loadInstalled() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    STATE.installed = raw ? JSON.parse(raw) : [];
  } catch {
    STATE.installed = [];
  }
}

function saveInstalled() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE.installed));
}

function isInstalled(id) {
  return STATE.installed.some((i) => i.id === id);
}

function findExtension(id) {
  return STATE.extensions.find((e) => e.id === id) || null;
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------
function toast(title, desc = "") {
  const t = h("div", { class: "toast" }, [
    h("div", { class: "toast-title" }, title),
    desc ? h("div", { class: "toast-desc" }, desc) : null,
  ]);
  $("#toast-host").appendChild(t);
  setTimeout(() => {
    t.style.opacity = "0";
    t.style.transition = "opacity 0.3s";
    setTimeout(() => t.remove(), 300);
  }, 3000);
}

// ---------------------------------------------------------------------------
// Icon mapping (lucide-like inline SVGs)
// ---------------------------------------------------------------------------
const ICONS = {
  image: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>',
  eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  calculator: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/></svg>',
  bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  "file-text": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>',
  search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  camera: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>',
  "trending-up": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
  layers: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83L12.83 2.18Z"/><path d="m2 12 8.58 3.91a2 2 0 0 0 1.66 0L22 12"/><path d="m2 17 8.58 3.91a2 2 0 0 0 1.66 0L22 17"/></svg>',
  truck: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 16.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
  "message-square": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  "bar-chart": '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/></svg>',
  puzzle: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13.5 2a2 2 0 0 0-2 2v1.34A2 2 0 0 1 9 5.34V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1.34a2 2 0 0 1 0 4H4a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.34a2 2 0 0 1 2.5-1.94V19a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2h-1.34a2 2 0 0 1-1.94-2.5A2 2 0 0 1 17.66 9H20a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2h-3a2 2 0 0 0-2 2z"/></svg>',
};

function iconSvg(name) {
  return ICONS[name] || ICONS.puzzle;
}

// ---------------------------------------------------------------------------
// Tab switching
// ---------------------------------------------------------------------------
function switchTab(tabId) {
  $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tabId));
  $$(".tab-panel").forEach((p) => p.classList.remove("active"));
  const panel = $("#panel-" + (tabId === "marketplace" ? "marketplace" : tabId === "custom" ? "custom" : tabId === "mine" ? "mine" : "seller"));
  if (panel) panel.classList.add("active");
  if (tabId === "mine") renderMine();
}

// ---------------------------------------------------------------------------
// Fetch catalog from Python backend
// ---------------------------------------------------------------------------
async function loadExtensions() {
  try {
    const res = await fetch("/api/extensions");
    const data = await res.json();
    STATE.extensions = data.extensions || [];
    STATE.categories = data.categories || [];
    renderMarketplace();
    renderCustomBuilder();
    renderSellerPanel();
  } catch (e) {
    console.error("Failed to load extensions", e);
    $("#all-grid").innerHTML = '<div class="empty-state">خطا در بارگذاری — مطمئن شوید سرور پایتون در حال اجراست.</div>';
  }
}

// ---------------------------------------------------------------------------
// MARKETPLACE
// ---------------------------------------------------------------------------
function getFiltered() {
  const { query, type, category } = STATE.filter;
  return STATE.extensions.filter((e) => {
    if (category !== "all" && e.category !== category) return false;
    if (type !== "all" && e.type !== type) return false;
    if (query) {
      const q = query.toLowerCase();
      const hay = `${e.name} ${e.nameFa} ${e.shortDesc} ${(e.features || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderMarketplace() {
  // hero stats
  const statsEl = $("#hero-stats");
  statsEl.innerHTML = "";
  const extCount = STATE.extensions.filter((e) => e.type === "seller-extension").length;
  const toolCount = STATE.extensions.filter((e) => e.type === "seller-panel").length;
  const mvpCount = STATE.extensions.filter((e) => e.mvpPriority).length;
  statsEl.appendChild(makeHeroStat(extCount + " مورد", "اکستنشن مرورگر"));
  statsEl.appendChild(makeHeroStat(toolCount + " مورد", "ابزار پنل فروشنده"));
  statsEl.appendChild(makeHeroStat(mvpCount + " اولویت", "حداقل‌های MVP"));

  // category bar
  const catBar = $("#category-bar");
  catBar.innerHTML = "";
  STATE.categories.forEach((c) => {
    const btn = h("button", {
      class: `cat-chip ${c.key === STATE.filter.category ? "active" : ""}`,
      onclick: () => {
        STATE.filter.category = c.key;
        renderMarketplace();
      },
    }, c.label);
    catBar.appendChild(btn);
  });

  const list = getFiltered();
  const mvpList = list
    .filter((e) => e.mvpPriority)
    .sort((a, b) => a.mvpPriority - b.mvpPriority);

  // MVP section
  const mvpHead = $("#mvp-head");
  const mvpGrid = $("#mvp-grid");
  mvpGrid.innerHTML = "";
  if (mvpList.length > 0 && STATE.filter.category === "all" && !STATE.filter.query) {
    mvpHead.hidden = false;
    mvpList.forEach((ext) => mvpGrid.appendChild(makeExtCard(ext)));
  } else {
    mvpHead.hidden = true;
  }

  // All list
  const grid = $("#all-grid");
  const empty = $("#empty-state");
  grid.innerHTML = "";
  $("#list-count").textContent = String(list.length);
  if (list.length === 0) {
    empty.hidden = false;
    grid.style.display = "none";
  } else {
    empty.hidden = true;
    grid.style.display = "";
    list.forEach((ext) => grid.appendChild(makeExtCard(ext)));
  }

  // Update list title
  const isFiltered = STATE.filter.category !== "all" || STATE.filter.query;
  $("#list-title").textContent = isFiltered ? "نتایج جست‌وجو" : "تمام اکستنشن‌ها";
}

function makeHeroStat(value, label) {
  return h("div", { class: "hero-stat" }, [
    h("div", { class: "hero-stat-value" }, value),
    h("div", { class: "hero-stat-label" }, label),
  ]);
}

function makeExtCard(ext) {
  const installed = isInstalled(ext.id);
  const isChrome = ext.type === "seller-extension";

  const card = h("div", { class: "ext-card" }, []);

  // head
  const iconWrap = h("div", {
    class: `ext-icon accent-${ext.accent}`,
    html: iconSvg(ext.icon),
  });

  card.appendChild(h("div", { class: "ext-card-head" }, [
    h("div", { class: "ext-card-left" }, [
      iconWrap,
      h("div", {}, [
        h("div", { class: "ext-name" }, ext.nameFa),
        h("div", { class: "ext-name-en" }, ext.name),
      ]),
    ]),
    h("div", { class: "ext-card-right" }, [
      h("span", {
        class: `badge-mini ${isChrome ? "bg-orange" : "bg-blue"}`,
        html: (isChrome ? "اکستنشن" : "ابزار"),
      }),
      ext.mvpPriority ? h("span", { class: "badge-mini static" }, `MVP #${ext.mvpPriority}`) : null,
    ]),
  ]));

  // desc
  card.appendChild(h("p", { class: "ext-desc" }, ext.shortDesc));

  // features
  const feats = h("div", { class: "ext-features" });
  (ext.features || []).slice(0, 3).forEach((f) => feats.appendChild(h("span", { class: "ext-feature" }, f)));
  if ((ext.features || []).length > 3) {
    feats.appendChild(h("span", { class: "ext-feature" }, `+${ext.features.length - 3}`));
  }
  card.appendChild(feats);

  // meta
  card.appendChild(h("div", { class: "ext-meta" }, [
    h("div", { class: "ext-meta-left" }, [
      h("span", { class: "star", html: "★" }),
      h("span", {}, String(ext.rating.toFixed(1))),
      h("span", {}, "·"),
      h("span", {}, `${ext.installs}`),
    ]),
    h("span", {}, `v${ext.version}`),
  ]));

  // actions
  const actions = h("div", { class: "ext-actions" });
  if (installed) {
    actions.appendChild(h("button", { class: "btn btn-primary btn-flex", disabled: true }, "نصب‌شده"));
  } else {
    actions.appendChild(h("button", {
      class: "btn btn-primary btn-flex",
      onclick: () => triggerBuild({ id: ext.id }),
    }, "ساخت و نصب"));
  }
  if (ext.preview) {
    actions.appendChild(h("button", {
      class: "btn btn-ghost btn-sm",
      onclick: () => openPreview(ext),
    }, "پیش‌نمایش"));
  }
  card.appendChild(actions);

  return card;
}

// ---------------------------------------------------------------------------
// CUSTOM BUILDER
// ---------------------------------------------------------------------------
const PERM_LIST = [
  { id: "storage", label: "ذخیره‌سازی" },
  { id: "alarms", label: "هشدار دوره‌ای" },
  { id: "notifications", label: "نوتیفیکیشن" },
  { id: "activeTab", label: "دسترسی به تب فعال" },
  { id: "contextMenus", label: "منوی راست‌کلیک" },
  { id: "downloads", label: "دانلود" },
  { id: "desktopCapture", label: "ضبط صفحه" },
  { id: "cookies", label: "کوکی‌ها" },
];

const CUSTOM_PERMS = new Set(["storage"]);
let CUSTOM_TYPE = "seller-extension";

const SAMPLES = [
  {
    title: "تحلیل‌گر قیمت رقبا",
    body: "اکستنشی که هر روز قیمت ۵ رقیب برتر را چک می‌کند و نمودار ۳۰ روزه قیمت نشان می‌دهد و در صورت افت بیش از ۱۰٪ به من نوتیفیکیشن می‌دهد.",
    perms: ["alarms", "notifications", "storage"],
    type: "seller-extension",
  },
  {
    title: "کمک‌کننده بارگذاری محصول",
    body: "ابزار پنل که فایل اکسل را می‌گیرد، ستون‌ها را به فیلدهای محصول نگاشت می‌کند، تصاویر را به WebP تبدیل می‌کند و در صف آپلود می‌گذارد.",
    perms: ["storage"],
    type: "seller-panel",
  },
  {
    title: "اسکرابر کاتالوگ رقبا",
    body: "اکستنشن که با کلیک راست روی هر صفحه لیست محصول، عنوان/قیمت/MOQ/رتبه فروشنده را استخراج کرده و خروجی CSV می‌دهد.",
    perms: ["contextMenus", "activeTab", "downloads"],
    type: "seller-extension",
  },
  {
    title: "چت یکپارچه با خریدار",
    body: "ابزار پنل که تمام پیام‌های خریدار از چند کانال را در یک صندوق ورودی می‌آورد، پیش‌فاکتور تولید می‌کند و هشدار می‌دهد اگر RFQ بی‌پاسخ بماند.",
    perms: ["storage"],
    type: "seller-panel",
  },
];

function renderCustomBuilder() {
  // perm grid
  const permGrid = $("#perm-grid");
  if (permGrid.childElementCount > 0) return; // already rendered
  PERM_LIST.forEach((p) => {
    permGrid.appendChild(h("button", {
      class: `perm-btn ${CUSTOM_PERMS.has(p.id) ? "active" : ""}`,
      onclick: (e) => {
        if (CUSTOM_PERMS.has(p.id)) CUSTOM_PERMS.delete(p.id);
        else CUSTOM_PERMS.add(p.id);
        e.target.classList.toggle("active");
      },
    }, p.label));
  });

  // type cards
  $$(".type-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".type-card").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      CUSTOM_TYPE = btn.dataset.ctype;
    });
  });

  // samples
  const samplesList = $("#samples-list");
  samplesList.innerHTML = "";
  SAMPLES.forEach((s) => {
    samplesList.appendChild(h("button", {
      class: "sample-item",
      onclick: () => applySample(s),
    }, [
      h("div", { class: "sample-head" }, [
        h("span", { class: "sample-title" }, s.title),
        h("span", { class: `badge-mini ${s.type === "seller-extension" ? "bg-orange" : "bg-blue"}` },
          s.type === "seller-extension" ? "اکستنشن" : "ابزار"),
      ]),
      h("p", { class: "sample-desc" }, s.body),
    ]));
  });
  $("#sample-count").textContent = `${SAMPLES.length} نمونه`;

  // buttons
  $("#clear-btn").onclick = () => {
    $("#ext-name").value = "";
    $("#ext-desc").value = "";
    CUSTOM_PERMS.clear();
    CUSTOM_PERMS.add("storage");
    CUSTOM_TYPE = "seller-extension";
    $$(".perm-btn").forEach((b) => b.classList.toggle("active", b.textContent.trim() === "ذخیره‌سازی"));
    $$(".type-card").forEach((b) => b.classList.toggle("active", b.dataset.ctype === "seller-extension"));
  };

  $("#submit-custom").onclick = () => {
    const name = $("#ext-name").value.trim();
    const desc = $("#ext-desc").value.trim();
    if (!name && !desc) {
      toast("لطفاً نام یا توضیحات وارد کنید");
      return;
    }
    triggerBuild({
      custom: {
        name: name || undefined,
        description: desc || undefined,
        type: CUSTOM_TYPE,
        permissions: Array.from(CUSTOM_PERMS),
      },
    });
  };
}

function applySample(s) {
  $("#ext-name").value = s.title;
  $("#ext-desc").value = s.body;
  CUSTOM_PERMS.clear();
  s.perms.forEach((p) => CUSTOM_PERMS.add(p));
  CUSTOM_TYPE = s.type;
  $$(".perm-btn").forEach((b) => {
    const label = b.textContent.trim();
    const perm = PERM_LIST.find((p) => p.label === label);
    b.classList.toggle("active", perm ? CUSTOM_PERMS.has(perm.id) : false);
  });
  $$(".type-card").forEach((b) => b.classList.toggle("active", b.dataset.ctype === s.type));
  toast("نمونه بارگذاری شد", s.title);
}

// ---------------------------------------------------------------------------
// MY EXTENSIONS
// ---------------------------------------------------------------------------
function renderMine() {
  const grid = $("#mine-grid");
  const empty = $("#mine-empty");
  grid.innerHTML = "";

  const extCount = STATE.installed.filter((i) => i.type === "seller-extension").length;
  const toolCount = STATE.installed.filter((i) => i.type === "seller-panel").length;
  $("#mine-count-ext").textContent = `${faNum(extCount)} اکستنشن`;
  $("#mine-count-tool").textContent = `${faNum(toolCount)} ابزار`;

  if (STATE.installed.length === 0) {
    empty.hidden = false;
    grid.style.display = "none";
    return;
  }
  empty.hidden = true;
  grid.style.display = "";

  STATE.installed.forEach((item) => {
    const full = findExtension(item.id);
    const isChrome = item.type === "seller-extension";

    const card = h("div", { class: "ext-card" });
    card.appendChild(h("div", { class: "ext-card-head" }, [
      h("div", { class: "ext-card-left" }, [
        h("div", { class: `ext-icon accent-${item.accent}`, html: iconSvg(item.icon) }),
        h("div", {}, [
          h("div", { class: "ext-name" }, item.nameFa),
          h("div", { class: "ext-name-en" }, `v${item.version} · نصب در ${faDate(item.installedAt)}`),
        ]),
      ]),
      h("span", { class: `badge-mini ${isChrome ? "bg-orange" : "bg-blue"}` },
        isChrome ? "اکستنشن" : "ابزار"),
    ]));

    if (item.isCustom) {
      card.appendChild(h("div", { class: "custom-badge" }, [
        h("div", { class: "custom-badge-title" }, "✨ ساخته‌شده با توضیحات شما"),
        item.description ? h("div", { class: "custom-badge-desc" }, item.description) : null,
      ]));
    }

    if (full) {
      const feats = h("div", { class: "ext-features" });
      (full.features || []).slice(0, 3).forEach((f) => feats.appendChild(h("span", { class: "ext-feature" }, f)));
      card.appendChild(feats);
    }

    const actions = h("div", { class: "ext-actions" });
    if (full && full.preview) {
      actions.appendChild(h("button", {
        class: "btn btn-ghost btn-flex",
        onclick: () => openPreview(full),
      }, "پیش‌نمایش"));
    }
    if (full) {
      actions.appendChild(h("button", {
        class: "btn btn-ghost btn-flex",
        onclick: () => triggerBuild({ id: full.id }),
      }, "بازسازی"));
    }
    actions.appendChild(h("button", {
      class: "btn-danger",
      onclick: () => {
        STATE.installed = STATE.installed.filter((i) => i.id !== item.id);
        saveInstalled();
        renderMine();
        updateInstalledBadge();
        toast("اکستنشن حذف شد", item.nameFa);
      },
      html: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    }));
    card.appendChild(actions);

    grid.appendChild(card);
  });
}

function updateInstalledBadge() {
  const badge = $("#installed-count");
  if (STATE.installed.length > 0) {
    badge.hidden = false;
    badge.textContent = String(STATE.installed.length);
  } else {
    badge.hidden = true;
  }
}

// ---------------------------------------------------------------------------
// SELLER PANEL
// ---------------------------------------------------------------------------
function renderSellerPanel() {
  // nav
  const nav = $("#seller-nav");
  if (nav.childElementCount > 0) return;
  const navItems = [
    { id: "dashboard", label: "داشبورد" },
    { id: "catalog", label: "کاتالوگ" },
    { id: "orders", label: "سفارش‌ها" },
    { id: "rfq", label: "RFQ" },
    { id: "logistics", label: "لجستیک" },
    { id: "marketing", label: "بازاریابی" },
    { id: "customers", label: "خریداران" },
  ];
  navItems.forEach((n, i) => {
    nav.appendChild(h("button", {
      class: `seller-nav-item ${i === 0 ? "active" : ""}`,
      onclick: (e) => {
        $$(".seller-nav-item").forEach((b) => b.classList.remove("active"));
        e.target.closest(".seller-nav-item").classList.add("active");
      },
    }, [
      h("span", {}, n.label),
      n.id === "rfq" ? h("span", { class: "badge-mini bg-amber" }, "۳") : null,
    ]));
  });

  // stat cards
  const statCards = $("#stat-cards");
  statCards.innerHTML = "";
  statCards.appendChild(makeStatCard("فروش ماهانه", "۳۸۲٬۴۰۰٫۰۰۰ ﷼", "۱۲٪↑", "up", "primary"));
  statCards.appendChild(makeStatCard("سفارش‌های فعال", "۲۴۸", "۸٪↑", "up"));
  statCards.appendChild(makeStatCard("RFQ‌های جدید", "۳", "۲", "down", "amber"));
  statCards.appendChild(makeStatCard("نرخ تبدیل", "۳٫۴٪", "۰٫۲٪↓", "down"));

  // 30-day chart
  const chart = $("#bar-chart-30");
  chart.innerHTML = "";
  for (let i = 0; i < 30; i++) {
    const v = 35 + Math.sin(i / 3) * 25 + Math.cos(i / 2) * 15 + (i / 30) * 25;
    chart.appendChild(h("div", { class: "bar", style: `height: ${Math.max(20, Math.min(95, v + 30))}%` }));
  }

  // top products
  const top = $("#top-products");
  top.innerHTML = "";
  [
    { name: "هدست بی‌سیم X9", sold: 1240, revenue: "$10,416" },
    { name: "ایرپاد M2", sold: 980, revenue: "$3,038" },
    { name: "اسپیکر مینی", sold: 420, revenue: "$2,394" },
    { name: "شارژر ۲۰W", sold: 380, revenue: "$836" },
  ].forEach((p, i) => {
    top.appendChild(h("div", { class: "top-item" }, [
      h("span", { class: "top-rank" }, String(i + 1)),
      h("div", { class: "top-info" }, [
        h("div", { class: "top-name" }, p.name),
        h("div", { class: "top-meta" }, `${faNum(p.sold)} فروش · ${p.revenue}`),
      ]),
      h("div", { class: "top-bar" }, h("div", { class: "top-bar-fill", style: `width: ${Math.min(100, p.sold / 12)}%` })),
    ]));
  });

  // orders
  const orders = $("#orders-list");
  orders.innerHTML = "";
  [
    { id: "#ORD-2841", buyer: "خریدار از دبی", total: "$8,420", status: "pending" },
    { id: "#ORD-2840", buyer: "خریدار استانبول", total: "$1,550", status: "shipped" },
    { id: "#ORD-2839", buyer: "خریدار آلمان", total: "$5,280", status: "delivered" },
    { id: "#ORD-2838", buyer: "خریدار تهران", total: "$2,100", status: "pending" },
  ].forEach((o) => {
    const statusFa = o.status === "delivered" ? "تحویل شده" : o.status === "shipped" ? "ارسال شده" : "در انتظار";
    orders.appendChild(h("div", { class: "order-item" }, [
      h("div", {}, [
        h("div", { class: "order-id" }, o.id),
        h("div", { class: "order-buyer" }, o.buyer),
      ]),
      h("div", { class: "order-right" }, [
        h("span", {}, o.total),
        h("span", { class: `order-status ${o.status}` }, statusFa),
      ]),
    ]));
  });

  // alerts
  const alerts = $("#alerts-list");
  alerts.innerHTML = "";
  [
    { tone: "warn", text: "۳ RFQ بدون پاسخ مانده‌اند", sub: "بیش از ۲ ساعت" },
    { tone: "info", text: "موجودی «هدست X9» به ۸۰ عدد رسید", sub: "حداکثر ۲۴ ساعت دیگر به MOQ" },
    { tone: "danger", text: "سفارش #ORD-2838 نیاز به تأیید دارد", sub: "۱۲ دقیقه پیش ثبت شد" },
    { tone: "success", text: "اکستنشن «Price Alert» به‌روزرسانی شد", sub: "نسخه ۱.۴.۲ نصب شد" },
  ].forEach((a) => {
    alerts.appendChild(h("div", { class: `alert-item ${a.tone}` }, [
      h("span", { class: "alert-dot" }),
      h("div", {}, [
        h("div", { class: "alert-text" }, a.text),
        a.sub ? h("div", { class: "alert-sub" }, a.sub) : null,
      ]),
    ]));
  });

  // suggested tools (panel extensions)
  const panelExts = STATE.extensions.filter((e) => e.type === "seller-panel");
  const installedPanelIds = STATE.installed.filter((i) => i.type === "seller-panel").map((i) => i.id);
  $("#seller-tools-count").textContent = `${installedPanelIds.length}/${panelExts.length}`;

  // sidebar list of panel tools
  const sideList = $("#seller-tools-list");
  sideList.innerHTML = "";
  panelExts.forEach((e) => {
    const installed = installedPanelIds.includes(e.id);
    sideList.appendChild(h("button", {
      class: "st-item",
      onclick: () => triggerBuild({ id: e.id }),
    }, [
      h("div", { class: `st-item-icon accent-${e.accent}`, html: iconSvg(e.icon) }),
      h("span", { class: "st-item-name" }, e.nameFa),
      installed ? h("span", { class: "dot-installed" }) : h("span", { html: "+" }),
    ]));
  });

  // suggested grid at bottom
  const suggested = $("#suggested-grid");
  suggested.innerHTML = "";
  panelExts.forEach((e) => {
    const installed = installedPanelIds.includes(e.id);
    suggested.appendChild(h("div", { class: "suggested-item" }, [
      h("div", { class: `ext-icon accent-${e.accent}`, style: "width: 32px; height: 32px;", html: iconSvg(e.icon) }),
      h("div", { class: "suggested-info" }, [
        h("div", { class: "suggested-name" }, e.nameFa),
        h("div", { class: "suggested-desc" }, e.shortDesc),
      ]),
      h("button", {
        class: `btn ${installed ? "btn-ghost" : "btn-primary"} btn-xs`,
        onclick: () => triggerBuild({ id: e.id }),
      }, installed ? "نصب‌شده" : "ساختن"),
    ]));
  });
}

function makeStatCard(label, value, delta, deltaDir, tone) {
  const arrow = deltaDir === "up" ? "↑" : "↓";
  return h("div", { class: "stat-card" }, [
    h("div", { class: "stat-card-head" }, [
      h("div", { class: `stat-icon ${tone || ""}` }, ""),
      h("span", { class: `stat-delta ${deltaDir}` }, `${delta} ${arrow}`),
    ]),
    h("div", { class: "stat-label" }, label),
    h("div", { class: "stat-value" }, value),
  ]);
}

// ---------------------------------------------------------------------------
// BUILD SIMULATOR (modal + NDJSON streaming)
// ---------------------------------------------------------------------------
function triggerBuild(request) {
  STATE.buildRequest = request;
  resetBuildState();
  $("#build-modal").hidden = false;
  startBuildStream();
}

function resetBuildState() {
  STATE.buildState = {
    logs: [],
    activeStep: -1,
    stepStatuses: {},
    progress: 0,
    extMeta: null,
    files: [],
    fileContents: {},
    activeFile: "",
    done: false,
  };
  $("#terminal").innerHTML = "";
  $("#step-chips").innerHTML = "";
  $("#file-tree").innerHTML = "";
  $("#code-block").textContent = "";
  $("#code-file-name").textContent = "# manifest.json";
  $("#progress-fill").style.width = "0%";
  $("#progress-num").textContent = "0%";
  $("#progress-label").textContent = "آماده…";
  $("#build-title").textContent = "در حال آماده‌سازی…";
  $("#build-sub").textContent = "Connecting to forge service…";
  $("#build-modal-icon").className = "modal-icon";
  $("#build-modal-icon").innerHTML = '<svg class="spin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';
  $("#build-install").disabled = true;
  $("#build-download").disabled = true;
  setBuildFooter(true);
  switchBuildTab("terminal");
}

function setBuildFooter(loading) {
  const foot = $("#modal-foot-left");
  if (loading) {
    foot.innerHTML = '<svg class="spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg><span>در حال بیلد… لطفاً صبر کنید</span>';
  } else {
    foot.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M21.801 12A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/></svg><span>اکستنشن آماده است — همین حالا نصب کنید</span>';
  }
}

function appendLog(text, kind) {
  const term = $("#terminal");
  const line = h("div", { class: kind || "info" }, text);
  term.appendChild(line);
  term.scrollTop = term.scrollHeight;
}

async function startBuildStream() {
  try {
    const res = await fetch("/api/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(STATE.buildRequest),
    });
    if (!res.ok || !res.body) throw new Error("build-failed");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 1);
        try {
          const ev = JSON.parse(line);
          handleBuildEvent(ev);
        } catch {
          /* ignore malformed line */
        }
      }
    }
  } catch (e) {
    appendLog("✗ خطا در اتصال به سرویس build", "warn");
  }
}

function handleBuildEvent(ev) {
  const S = STATE.buildState;
  switch (ev.type) {
    case "start": {
      S.extMeta = ev.extension;
      S.files = ev.files.map((f) => ({ path: f.path, language: f.language }));
      ev.files.forEach((f) => (S.fileContents[f.path] = f.content));
      S.activeFile = ev.files[0] ? ev.files[0].path : "";

      // header UI
      $("#build-title").textContent = ev.extension.nameFa;
      $("#build-sub").textContent = `نسخه ${ev.extension.version} · ${
        ev.extension.type === "seller-extension" ? "اکستنشن مرورگر" : "ابزار پنل فروشنده"
      }`;
      const icon = $("#build-modal-icon");
      icon.className = `ext-icon accent-${ev.extension.accent}`;
      icon.style.width = "40px";
      icon.style.height = "40px";
      icon.innerHTML = iconSvg(ev.extension.icon);

      // first log line
      appendLog(`$ forge build --id ${ev.extension.id} --version ${ev.extension.version}`, "cmd");

      // render file tree + step chips
      renderFileTree();
      renderStepChips();
      renderCodeView();
      break;
    }
    case "step-start": {
      S.activeStep = ev.index;
      S.stepStatuses[ev.index] = "running";
      appendLog(`▶ مرحله ${ev.index + 1}: ${ev.label}${ev.detail ? " — " + ev.detail : ""}`, "info");
      updateStepChips();
      $("#progress-label").textContent = `مرحله ${ev.index + 1} از ۷`;
      break;
    }
    case "step-progress": {
      if (ev.line) appendLog("  " + ev.line, "info");
      break;
    }
    case "step-done": {
      S.stepStatuses[ev.index] = ev.status;
      const msg = ev.status === "warn"
        ? `  ⚠ هشدار غیربحرانی در مرحله ${ev.index + 1}`
        : `  ✓ مرحله ${ev.index + 1} تکمیل شد`;
      appendLog(msg, ev.status === "warn" ? "warn" : "ok");
      S.progress = Math.round(((ev.index + 1) / 7) * 100);
      $("#progress-fill").style.width = S.progress + "%";
      $("#progress-num").textContent = S.progress + "%";
      updateStepChips();
      break;
    }
    case "complete": {
      S.done = true;
      S.progress = 100;
      S.activeStep = -1;
      $("#progress-fill").style.width = "100%";
      $("#progress-num").textContent = "100%";
      $("#progress-label").textContent = "تکمیل شد";
      appendLog("✓ بیلد موفقیت‌آمیز بود — اکستنشن آماده نصب است", "ok");
      appendLog(`$ forge install ${ev.extensionId}`, "cmd");
      $("#build-install").disabled = false;
      $("#build-download").disabled = false;
      setBuildFooter(false);
      break;
    }
  }
}

function renderFileTree() {
  const S = STATE.buildState;
  const tree = $("#file-tree");
  tree.innerHTML = "";
  const folderName = `${S.extMeta.id}-v${S.extMeta.version}/`;
  tree.appendChild(h("div", { class: "file-tree-folder" }, [
    h("span", {}, "📁 "),
    h("span", {}, folderName),
  ]));
  S.files.forEach((f) => {
    tree.appendChild(h("button", {
      class: `file-tree-file ${f.path === S.activeFile ? "active" : ""}`,
      onclick: () => {
        S.activeFile = f.path;
        renderCodeView();
        renderFileTree();
        switchBuildTab("code");
      },
    }, [
      h("span", {}, "📄 "),
      h("span", { class: "file-name" }, f.path),
      h("span", { class: "file-lang" }, f.language),
    ]));
  });
}

function renderStepChips() {
  const chips = $("#step-chips");
  chips.innerHTML = "";
  for (let i = 0; i < 7; i++) {
    const status = STATE.buildState.stepStatuses[i];
    let icon = "";
    if (status === "success") icon = "✓";
    else if (status === "warn") icon = "⚠";
    else if (status === "running") icon = "●";
    else icon = "○";
    chips.appendChild(h("div", { class: `step-chip ${status || ""}` }, [
      h("span", {}, icon),
      h("span", { class: "chip-text" }, `مرحله ${i + 1}`),
    ]));
  }
}

function updateStepChips() {
  renderStepChips();
}

function renderCodeView() {
  const S = STATE.buildState;
  if (!S.activeFile) return;
  $("#code-file-name").textContent = "# " + S.activeFile;
  $("#code-block").textContent = S.fileContents[S.activeFile] || "// file content unavailable";
}

function switchBuildTab(name) {
  $$(".bt-btn").forEach((b) => b.classList.toggle("active", b.dataset.btab === name));
  $$(".bt-panel").forEach((p) => p.classList.remove("active"));
  const panel = $("#bt-" + name);
  if (panel) panel.classList.add("active");
}

// ---------------------------------------------------------------------------
// INSTALL / DOWNLOAD
// ---------------------------------------------------------------------------
function installExtension() {
  const S = STATE.buildState;
  if (!S.extMeta) return;
  const meta = S.extMeta;
  const record = {
    id: meta.id,
    name: meta.name,
    nameFa: meta.nameFa,
    icon: meta.icon,
    accent: meta.accent,
    version: meta.version,
    installedAt: new Date().toISOString(),
    type: meta.type,
    isCustom: !!meta.isCustom,
    description: meta.isCustom ? (STATE.buildRequest.custom && STATE.buildRequest.custom.description) : undefined,
  };
  // dedupe — replace if same id
  STATE.installed = STATE.installed.filter((i) => i.id !== record.id);
  STATE.installed.push(record);
  saveInstalled();
  updateInstalledBadge();
  toast("اکستنشن نصب شد", meta.nameFa);
  closeBuildModal();
  switchTab("mine");
}

function downloadPackage() {
  const S = STATE.buildState;
  if (!S.extMeta) return;
  const meta = S.extMeta;
  const manifest = S.fileContents["manifest.json"] || "{}";
  const fileLines = Object.keys(S.fileContents).map((p) => `- ${p}`).join("\n");
  const md = `# ${meta.name} v${meta.version}\n` +
    `Simulated Chrome Extension Package\n\n` +
    `## Files\n${fileLines}\n\n` +
    `## manifest.json\n\n\`\`\`json\n${manifest}\n\`\`\`\n`;
  const blob = new Blob([md], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${meta.id}-${meta.version}.zip.md`;
  a.click();
  URL.revokeObjectURL(url);
  toast("بسته دانلود شد", `${meta.id}.zip`);
}

function closeBuildModal() {
  $("#build-modal").hidden = true;
}

// ---------------------------------------------------------------------------
// LIVE PREVIEW
// ---------------------------------------------------------------------------
const PREVIEW_KINDS = ["image-search", "quickview", "profit-calc", "bulk-upload", "rfq", "sales-dashboard", "invoice", "generic"];

function openPreview(ext) {
  STATE.previewExt = ext;
  $("#preview-modal").hidden = false;

  // header
  $("#preview-title").textContent = `پیش‌نمایش زنده — ${ext.nameFa}`;
  $("#preview-sub").textContent = ext.type === "seller-extension"
    ? "اکستنشن مرورگر — شبیه‌سازی پاپ‌آپ و تزریق صفحه"
    : "ابزار پنل فروشنده — شبیه‌سازی داشبورد";

  const icon = $("#preview-icon");
  icon.className = `ext-icon accent-${ext.accent}`;
  icon.style.width = "36px";
  icon.style.height = "36px";
  icon.innerHTML = iconSvg(ext.icon);
  $("#pb-badge").textContent = ext.icon;

  // sidebar files
  const files = $("#ps-files");
  files.innerHTML = "";
  [
    "manifest.json", "background.js", "content.js", "popup.html", "popup.js", "styles.css"
  ].forEach((p, i) => {
    files.appendChild(h("button", {
      class: `ps-file-row ${i === 0 ? "active" : ""}`,
    }, [
      h("span", {}, "📄"),
      h("span", {}, p),
    ]));
  });

  // info card
  const info = $("#ps-info");
  info.innerHTML = "";
  info.appendChild(h("div", { class: "ps-info-title" }, "اطلاعات بسته"));
  info.appendChild(makePsInfoRow("نسخه", ext.version));
  info.appendChild(makePsInfoRow("سایز", "۱۴۲ KB"));
  info.appendChild(makePsInfoRow("پرمیشن", String(ext.permissions.length)));

  // body
  renderPreviewBody(ext);
}

function makePsInfoRow(label, value) {
  return h("div", { class: "ps-info-row" }, [
    h("span", { class: "label" }, label),
    h("span", { class: "value" }, value),
  ]);
}

function renderPreviewBody(ext) {
  const body = $("#pb-body");
  body.innerHTML = "";
  const kind = (ext.preview && ext.preview.kind) || "generic";
  switch (kind) {
    case "image-search": body.appendChild(previewImageSearch()); break;
    case "quickview": body.appendChild(previewQuickView()); break;
    case "profit-calc": body.appendChild(previewProfitCalc()); break;
    case "bulk-upload": body.appendChild(previewBulkUpload()); break;
    case "rfq": body.appendChild(previewRFQ()); break;
    case "sales-dashboard": body.appendChild(previewSalesDashboard()); break;
    case "invoice": body.appendChild(previewInvoice()); break;
    default: body.appendChild(previewGeneric(ext));
  }
}

function previewImageSearch() {
  const wrap = h("div", { class: "pv-image-search" });
  wrap.appendChild(h("div", { class: "pv-head" }, [
    h("h3", { style: "font-size:14px;font-weight:700;margin:0;" }, "جست‌وجوی تصویری"),
    h("span", { class: "badge-mini static" }, "۲۴۸K"),
  ]));
  const drop = h("div", { class: "pv-drop" }, "عکس را اینجا رها کنید یا کلیک کنید");
  drop.onclick = () => {
    drop.textContent = "✓ تصویر بارگذاری شد";
    const results = [
      { name: "هدست بی‌سیم مدل X9", price: "$8.40", moq: "MOQ: 100", score: 96 },
      { name: "هدفون بلوتوث پرو", price: "$12.20", moq: "MOQ: 50", score: 91 },
      { name: "ایرپاد اقتصادی", price: "$3.10", moq: "MOQ: 200", score: 87 },
      { name: "اسپیکر مینی", price: "$5.70", moq: "MOQ: 100", score: 82 },
    ];
    results.forEach((r) => {
      wrap.appendChild(h("div", { class: "pv-result" }, [
        h("div", { class: "pv-result-img" }),
        h("div", { style: "flex:1;line-height:1.4;" }, [
          h("div", { class: "pv-result-name" }, r.name),
          h("div", { class: "pv-result-meta" }, `${r.price} · ${r.moq}`),
        ]),
        h("span", { class: "pv-similarity" }, `شباهت ${r.score}%`),
      ]));
    });
  };
  wrap.appendChild(drop);
  return wrap;
}

function previewQuickView() {
  const wrap = h("div", { class: "pv-quickview" });
  for (let i = 0; i < 3; i++) {
    wrap.appendChild(h("div", { class: "pv-qv-card" }, [
      h("div", { class: "pv-qv-img" }),
      h("div", { class: "pv-qv-name" }, "محصول " + (i + 1)),
      h("div", { class: "pv-qv-price" }, "$12." + i + "0"),
    ]));
  }
  const active = h("div", { class: "pv-qv-active" }, [
    h("div", { style: "display:flex;justify-content:space-between;" }, [
      h("div", {}, [
        h("div", { style: "font-size:12px;font-weight:700;" }, "هدست بی‌سیم مدل X9"),
        h("div", { style: "font-size:10px;color:var(--fg-muted);" }, "MOQ: 100 · ارسال ۷ روزه · رتبه ۴.۶"),
      ]),
      h("span", { class: "badge-mini bg-amber", style: "background:var(--green-soft);color:var(--green-ink);" }, "موجود"),
    ]),
  ]);
  const chart = h("div", { class: "pv-qv-chart" });
  [40, 55, 50, 70, 65, 80, 75, 90, 70, 60, 55, 70].forEach((v) => {
    chart.appendChild(h("div", { style: `height: ${v}%;` }));
  });
  active.appendChild(chart);
  active.appendChild(h("p", { style: "margin:4px 0 0;font-size:10px;color:var(--fg-muted);" }, "نمودار ۱۲ هفته‌ای قیمت"));
  wrap.appendChild(active);
  return wrap;
}

function previewProfitCalc() {
  const wrap = h("div", { class: "pv-profit-calc" });
  const form = h("div", { class: "pv-profit-formula" });
  [
    ["قیمت خرید واحد", "8.50"],
    ["قیمت فروش", "14.99"],
    ["کارمزد پلتفرم ٪", "5"],
    ["هزینه حمل", "1.20"],
  ].forEach(([label, val]) => {
    form.appendChild(h("div", {}, [
      h("label", { class: "pv-label", style: "font-size:10px;display:block;margin-bottom:4px;" }, label),
      h("input", { value: val, style: "width:100%;padding:6px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;" }),
    ]));
  });
  wrap.appendChild(form);
  wrap.appendChild(h("div", { class: "pv-profit-result" }, [
    h("div", { class: "label" }, "سود خالص هر واحد"),
    h("div", { class: "value" }, "$4.54"),
    h("div", { class: "label" }, "حاشیه سود: ۳۰.۳٪"),
  ]));
  return wrap;
}

function previewBulkUpload() {
  const wrap = h("div", { class: "pv-bulk" });
  wrap.appendChild(h("div", { class: "pv-head" }, [
    h("h3", { style: "font-size:14px;font-weight:700;margin:0;" }, "آپلود دسته‌جمعی محصول"),
    h("span", { class: "badge-mini static" }, "۲۴۸ ردیف"),
  ]));
  wrap.appendChild(h("div", { class: "pv-bulk-drop" }, "فایل اکسل را اینجا رها کنید"));
  const table = h("div", { class: "pv-bulk-table" });
  table.appendChild(h("div", { class: "pv-bulk-row head" }, [
    h("span", {}, "عنوان"), h("span", { style: "text-align:center;" }, "قیمت"),
    h("span", { style: "text-align:center;" }, "MOQ"), h("span", { style: "text-align:center;" }, "وضعیت"),
  ]));
  [
    { t: "هدست X9", p: "$8.4", m: "100", s: "ok" },
    { t: "ایرپاد M2", p: "$3.1", m: "200", s: "ok" },
    { t: "اسپیکر Mini", p: "$5.7", m: "100", s: "warn" },
    { t: "شارژر ۲۰W", p: "$2.2", m: "500", s: "ok" },
  ].forEach((r) => {
    table.appendChild(h("div", { class: "pv-bulk-row" }, [
      h("span", {}, r.t), h("span", { style: "text-align:center;" }, r.p),
      h("span", { style: "text-align:center;" }, r.m),
      h("span", { style: "text-align:center;" }, r.s === "ok" ? "✓" : "⚠"),
    ]));
  });
  wrap.appendChild(table);
  wrap.appendChild(h("button", { class: "btn btn-primary btn-block" }, "آپلود ۲۴۸ ردیف"));
  return wrap;
}

function previewRFQ() {
  const wrap = h("div", { class: "pv-rfq" });
  const list = h("div", { class: "pv-rfq-list" });
  [
    { name: "خریدار از دبی", active: true },
    { name: "خریدار استانبول" },
    { name: "خریدار آلمان" },
  ].forEach((b) => {
    list.appendChild(h("div", { class: `pv-rfq-item ${b.active ? "active" : ""}` }, [
      h("div", { style: "font-weight:500;" }, b.name),
      h("div", { class: "pv-rfq-meta" }, "۲ دقیقه پیش"),
    ]));
  });
  const chat = h("div", { class: "pv-rfq-chat" });
  chat.appendChild(h("div", { style: "font-size:12px;font-weight:700;margin-bottom:8px;" }, "گفتگو با خریدار"));
  [
    { who: "them", text: "سلام، برای ۱۰۰۰ عدد هدست قیمت بدید." },
    { who: "me", text: "برای ۱۰۰۰ عدد قیمت ۸.۴۰ دلار برای هر عدد." },
    { who: "them", text: "عالی است — پیش‌فاکتور بفرستید." },
  ].forEach((m) => {
    chat.appendChild(h("div", { class: `pv-rfq-msg ${m.who}` }, m.text));
  });
  wrap.appendChild(list);
  wrap.appendChild(chat);
  return wrap;
}

function previewSalesDashboard() {
  const wrap = h("div", { class: "pv-sales-dashboard" });
  const stats = h("div", { class: "pv-stat-grid" });
  [
    { l: "فروش امروز", v: "$12,840", t: "primary" },
    { l: "سفارش‌ها", v: "۱۴۸", t: "" },
    { l: "نرخ تبدیل", v: "۳.۴٪", t: "" },
    { l: "سبد رهاشده", v: "۲۳", t: "warn" },
  ].forEach((s) => {
    stats.appendChild(h("div", { class: `pv-stat-card ${s.t}` }, [
      h("div", { class: "pv-stat-label" }, s.l),
      h("div", { class: "pv-stat-value" }, s.v),
    ]));
  });
  wrap.appendChild(stats);

  const chart = h("div", { class: "pv-sales-chart" });
  [60, 75, 50, 80, 65, 90, 70].forEach((v) => {
    chart.appendChild(h("div", { class: "bar", style: `height:${v}%;` }));
  });
  wrap.appendChild(chart);

  const row = h("div", { class: "pv-sales-row" });
  row.appendChild(h("div", { class: "pv-sales-mini" }, [
    h("div", { class: "label" }, "سود خالص پس از کسر کارمزد"),
    h("div", { class: "value green" }, "$8,420"),
  ]));
  row.appendChild(h("div", { class: "pv-sales-mini" }, [
    h("div", { class: "label" }, "محصول پرفروش"),
    h("div", { class: "value" }, "هدست بی‌سیم X9"),
  ]));
  wrap.appendChild(row);
  return wrap;
}

function previewInvoice() {
  const wrap = h("div", { class: "pv-invoice" });
  wrap.appendChild(h("div", { class: "pv-invoice-head" }, [
    h("div", {}, [
      h("div", { style: "font-size:14px;font-weight:800;" }, "فاکتور فروش"),
      h("div", { style: "font-size:10px;color:var(--fg-muted);" }, "INV-2026-00128"),
    ]),
    h("span", { class: "badge-mini static" }, "FOB Shanghai"),
  ]));
  wrap.appendChild(h("div", { class: "pv-invoice-parties" }, [
    h("div", {}, [
      h("div", { style: "color:var(--fg-muted);" }, "خریدار"),
      h("div", { style: "font-weight:500;" }, "شروعان تجارت دبی"),
      h("div", { style: "color:var(--fg-muted);" }, "دبی، امارات"),
    ]),
    h("div", { style: "text-align:left;" }, [
      h("div", { style: "color:var(--fg-muted);" }, "فروشنده"),
      h("div", { style: "font-weight:500;" }, "B2B Marketplace Ltd"),
      h("div", { style: "color:var(--fg-muted);" }, "شینگن، چین"),
    ]),
  ]));
  const table = h("div", { class: "pv-invoice-table" });
  table.appendChild(h("div", { class: "pv-invoice-row head" }, [
    h("span", {}, "محصول"), h("span", { style: "text-align:center;" }, "تعداد"),
    h("span", { style: "text-align:center;" }, "قیمت"), h("span", { style: "text-align:left;" }, "جمع"),
  ]));
  [
    { t: "هدست X9", q: "1000", p: "$8.40", total: "$8,400" },
    { t: "ایرپاد M2", q: "500", p: "$3.10", total: "$1,550" },
  ].forEach((r) => {
    table.appendChild(h("div", { class: "pv-invoice-row" }, [
      h("span", {}, r.t), h("span", { style: "text-align:center;" }, r.q),
      h("span", { style: "text-align:center;" }, r.p), h("span", { style: "text-align:left;" }, r.total),
    ]));
  });
  wrap.appendChild(table);
  wrap.appendChild(h("div", { class: "pv-invoice-total" }, [
    h("div", { class: "row" }, [h("span", {}, "جمع کل"), h("span", {}, "$9,950")]),
    h("div", { class: "row" }, [h("span", {}, "حمل (FOB)"), h("span", {}, "$420")]),
    h("div", { class: "row total" }, [h("span", {}, "قابل پرداخت"), h("span", {}, "$10,370")]),
  ]));
  return wrap;
}

function previewGeneric(ext) {
  const wrap = h("div", { class: "pv-generic" });
  wrap.appendChild(h("div", { class: "pv-generic-head" }, [
    h("div", { class: `ext-icon accent-${ext.accent}`, style: "width:48px;height:48px;", html: iconSvg(ext.icon) }),
    h("div", {}, [
      h("h3", { style: "font-size:14px;font-weight:700;margin:0;" }, ext.nameFa),
      h("p", { style: "font-size:11px;color:var(--fg-muted);margin:0;" }, ext.shortDesc),
    ]),
  ]));
  wrap.appendChild(h("div", { class: "pv-generic-features" }, [
    h("div", { style: "font-weight:500;" }, "ویژگی‌ها:"),
    h("ul", {}, (ext.features || []).map((f) => h("li", {}, f))),
  ]));
  wrap.appendChild(h("div", { class: "pv-generic-perms" },
    (ext.permissions || []).map((p) => h("span", { class: "badge-mini static" }, p))
  ));
  return wrap;
}

function closePreview() {
  $("#preview-modal").hidden = true;
}

// ---------------------------------------------------------------------------
// Helpers — Persian digits + dates
// ---------------------------------------------------------------------------
const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

function faNum(n) {
  return String(n).replace(/\d/g, (d) => FA_DIGITS[+d]);
}

function faDate(iso) {
  try {
    const d = new Date(iso);
    const date = new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "short", day: "numeric" }).format(d);
    return faNum(date);
  } catch {
    return "—";
  }
}

// ---------------------------------------------------------------------------
// EVENT WIRING — DOMContentLoaded
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", () => {
  // load installed from storage
  loadInstalled();
  updateInstalledBadge();

  // tabs
  $$(".tab").forEach((t) => {
    t.addEventListener("click", () => switchTab(t.dataset.tab));
  });

  // search + filters
  $("#search-input").addEventListener("input", (e) => {
    STATE.filter.query = e.target.value;
    renderMarketplace();
  });
  $$(".tt-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".tt-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      STATE.filter.type = b.dataset.type;
      renderMarketplace();
    });
  });

  // build modal close
  $("#build-close").addEventListener("click", closeBuildModal);
  $("#build-install").addEventListener("click", installExtension);
  $("#build-download").addEventListener("click", downloadPackage);
  $$(".bt-btn").forEach((b) => {
    b.addEventListener("click", () => switchBuildTab(b.dataset.btab));
  });
  // click outside to close
  $("#build-modal").addEventListener("click", (e) => {
    if (e.target.id === "build-modal") closeBuildModal();
  });

  // preview modal
  $("#preview-close").addEventListener("click", closePreview);
  $("#preview-modal").addEventListener("click", (e) => {
    if (e.target.id === "preview-modal") closePreview();
  });
  $$(".ds-btn").forEach((b) => {
    b.addEventListener("click", () => {
      $$(".ds-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      const device = b.dataset.device;
      const browser = $("#preview-browser");
      if (device === "mobile") browser.style.maxWidth = "380px";
      else if (device === "tablet") browser.style.maxWidth = "640px";
      else browser.style.maxWidth = "920px";
    });
  });

  // mine reset
  $("#mine-reset").addEventListener("click", () => {
    if (confirm("همه اکستنشن‌های نصب‌شده حذف شوند؟")) {
      STATE.installed = [];
      saveInstalled();
      renderMine();
      updateInstalledBadge();
      toast("همه اکستنشن‌ها حذف شدند");
    }
  });

  // keyboard ESC closes modals
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("#build-modal").hidden) closeBuildModal();
      if (!$("#preview-modal").hidden) closePreview();
    }
  });

  // fetch the catalog from FastAPI
  loadExtensions();
});
