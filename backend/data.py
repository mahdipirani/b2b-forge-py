"""B2B Marketplace Extension Catalog — Python data module.

Each extension has a unique id, metadata, the generated source files
(manifest.json, background.js, popup.html, ...), and a list of build steps
the simulator will run through. The Python code mirrors the TypeScript
catalog 1:1 so the UI/UX is identical to the original Next.js version.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import List, Optional, Dict, Any


@dataclass
class ExtFile:
    path: str
    language: str
    content: str

    def to_dict(self) -> Dict[str, str]:
        return {"path": self.path, "language": self.language, "content": self.content}


@dataclass
class BuildStep:
    label: str
    duration_ms: int
    detail: Optional[str] = None
    status: str = "pending"


@dataclass
class Extension:
    id: str
    name: str
    name_fa: str
    short_desc: str
    description: str
    category: str
    category_fa: str
    type: str  # 'seller-extension' | 'seller-panel'
    icon: str
    accent: str
    popularity: int
    rating: float
    installs: str
    version: str
    permissions: List[str]
    features: List[str]
    files: List[ExtFile]
    build_steps: List[BuildStep]
    mvp_priority: Optional[int] = None
    preview: Optional[Dict[str, str]] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "nameFa": self.name_fa,
            "shortDesc": self.short_desc,
            "description": self.description,
            "category": self.category,
            "categoryFa": self.category_fa,
            "type": self.type,
            "icon": self.icon,
            "accent": self.accent,
            "popularity": self.popularity,
            "rating": self.rating,
            "installs": self.installs,
            "version": self.version,
            "permissions": self.permissions,
            "features": self.features,
            "files": [f.to_dict() for f in self.files],
            "buildSteps": [
                {
                    "label": s.label,
                    "durationMs": s.duration_ms,
                    "detail": s.detail,
                    "status": s.status,
                }
                for s in self.build_steps
            ],
            "mvpPriority": self.mvp_priority,
            "preview": self.preview,
        }


# ----------------------------------------------------------------------------
# Helpers to generate boilerplate code samples (manifest, popup, etc.)
# ----------------------------------------------------------------------------

def _manifest(name: str, description: str, perms: List[str]) -> str:
    import json
    perms_json = json.dumps(perms, indent=2, ensure_ascii=False)
    perms_block = "\n".join("  " + line for line in perms_json.splitlines())
    return (
        '{\n'
        '  "manifest_version": 3,\n'
        f'  "name": "{name}",\n'
        f'  "version": "1.0.0",\n'
        f'  "description": "{description}",\n'
        f'  "permissions": {perms_block},\n'
        '  "host_permissions": ["https://*.b2b-marketplace.com/*"],\n'
        '  "action": {\n'
        '    "default_popup": "popup.html",\n'
        '    "default_icon": "icons/128.png"\n'
        '  },\n'
        '  "background": { "service_worker": "background.js" },\n'
        '  "content_scripts": [\n'
        '    {\n'
        '      "matches": ["https://*.b2b-marketplace.com/*"],\n'
        '      "js": ["content.js"]\n'
        '    }\n'
        '  ]\n'
        '}\n'
    )


def _popup_shell(title: str, body_html: str) -> str:
    return (
        '<!DOCTYPE html>\n'
        '<html lang="fa" dir="rtl">\n'
        '<head>\n'
        '  <meta charset="UTF-8" />\n'
        f'  <title>{title}</title>\n'
        '  <link rel="stylesheet" href="styles.css" />\n'
        '</head>\n'
        '<body>\n'
        f'{body_html}\n'
        '<script src="popup.js"></script>\n'
        '</body>\n'
        '</html>\n'
    )


POPUP_CSS = """:root {
  --primary: #ff6a00;
  --ink: #1f2937;
  --muted: #6b7280;
  --line: #e5e7eb;
}
* { box-sizing: border-box; }
body {
  width: 360px;
  margin: 0;
  font-family: "Vazirmatn", system-ui, sans-serif;
  color: var(--ink);
}
.btn {
  background: var(--primary);
  color: #fff;
  border: 0;
  border-radius: 8px;
  padding: 10px 14px;
  cursor: pointer;
}
"""

SW_BOILERPLATE = """// background service worker
chrome.runtime.onInstalled.addListener(() => {
  console.log("[B2B Ext] installed");
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "fetch-product") {
    fetch("https://api.b2b-marketplace.com/v1/product/" + msg.id)
      .then(r => r.json())
      .then(sendResponse);
    return true;
  }
});
"""

CONTENT_BOILERPLATE = """// content script injected into marketplace pages
function extractProduct() {
  return {
    title: document.querySelector("h1.product-title")?.textContent?.trim(),
    price: document.querySelector("[data-price]")?.textContent?.trim(),
    moq: document.querySelector("[data-moq]")?.textContent?.trim(),
    seller: document.querySelector("[data-seller-name]")?.textContent?.trim(),
  };
}
chrome.runtime.sendMessage({ type: "product-detected", payload: extractProduct });
"""


# ----------------------------------------------------------------------------
# The actual catalog — 15 extensions
# ----------------------------------------------------------------------------

EXTENSIONS: List[Extension] = [
    # 1) Image Search
    Extension(
        id="image-search",
        name="Image Search for Products",
        name_fa="جست‌وجوی تصویری محصول",
        short_desc="کلیک‌راست روی هر عکس در وب و پیدا کردن مشابه آن در مارکت‌پلیس",
        description=(
            "به کاربران اجازه می‌دهد با راست‌کلیک روی هر تصویر در هر سایتی، "
            "محصولات مشابه را در مارکت‌پلیس شما پیدا کنند. تصویر به فرمت base64 "
            "تبدیل شده و به API جست‌وجوی تصویری ارسال می‌شود."
        ),
        category="Product Research",
        category_fa="تحقیق محصول",
        type="seller-extension",
        icon="image",
        accent="orange",
        popularity=92,
        rating=4.7,
        installs="248K",
        version="1.0.0",
        permissions=["contextMenus", "storage", "activeTab"],
        features=[
            "کلیک‌راست روی هر عکس و جست‌وجوی مشابه",
            "آپلود عکس از سیستم با drag & drop",
            "نمایش ۲۰ نتیجه مرتب شده بر اساس امتیاز شباهت",
            "کشیدن عکس به نوار کناری برای جست‌وجوی سریع",
        ],
        mvp_priority=1,
        files=[
            ExtFile("manifest.json", "json", _manifest("Image Search for Products", "Find similar products by image", ["contextMenus", "storage", "activeTab"])),
            ExtFile("background.js", "javascript", """chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "img-search",
    title: "جست‌وجوی این تصویر در مارکت‌پلیس",
    contexts: ["image"]
  });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId === "img-search" && info.srcUrl) {
    const res = await fetch(info.srcUrl);
    const blob = await res.blob();
    const reader = new FileReader();
    reader.onload = () => {
      chrome.storage.local.set({ pendingImage: reader.result });
      chrome.action.openPopup?.();
    };
    reader.readAsDataURL(blob);
  }
});
"""),
            ExtFile("content.js", "javascript", CONTENT_BOILERPLATE),
            ExtFile("popup.html", "html", _popup_shell("جست‌وجوی تصویری", """  <div class="head">
    <h3>جست‌وجوی تصویری</h3>
    <span>۲۴۸K نصب</span>
  </div>
  <div class="drop" id="drop">عکس را اینجا رها کنید یا کلیک کنید</div>
  <div id="results"></div>""")),
            ExtFile("popup.js", "javascript", """document.getElementById("drop")?.addEventListener("click", async () => {
  const f = await pickFile();
  const data = await toBase64(f);
  const results = await callVisionApi(data);
  render(results);
});
"""),
            ExtFile("styles.css", "css", POPUP_CSS),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 800),
            BuildStep("تولید manifest.json", 600, "MV3 + contextMenus"),
            BuildStep("پیاده‌سازی background.js", 900),
            BuildStep("ساخت popup.html و CSS", 700),
            BuildStep("اتصال به Vision API", 1100, "POST /v1/imagesearch"),
            BuildStep("بسته‌بندی فایل ZIP", 500),
            BuildStep("امضای دیجیتال و انتشار", 900),
        ],
        preview={"kind": "image-search"},
    ),

    # 2) QuickView + Price History
    Extension(
        id="quickview",
        name="QuickView + Price History",
        name_fa="QuickView + تحلیل قیمت",
        short_desc="نمایش سریع اطلاعات محصول و نمودار تاریخچه قیمت ۶ ماهه",
        description=(
            "با حرکت موس روی هر محصول در صفحه لیست، یک کارت شیشه‌ای نمایش داده می‌شود "
            "که شامل قیمت، MOQ، زمان ارسال، رتبه فروشنده و یک نمودار ۶ ماهه قیمت است."
        ),
        category="Product Research",
        category_fa="تحقیق محصول",
        type="seller-extension",
        icon="eye",
        accent="amber",
        popularity=88,
        rating=4.6,
        installs="192K",
        version="1.2.0",
        permissions=["storage", "activeTab"],
        features=[
            "هاور روی محصول و دیدن کارت اطلاعاتی",
            "نمودار ۶ ماهه قیمت با شناسایی نوسانات",
            "شناسایی ترندهای فصلی تقاضا",
            "ذخیره لیست زیر نظر (watchlist)",
        ],
        mvp_priority=2,
        files=[
            ExtFile("manifest.json", "json", _manifest("QuickView + Price History", "Hover to see product info and price chart", ["storage", "activeTab"])),
            ExtFile("background.js", "javascript", SW_BOILERPLATE),
            ExtFile("content.js", "javascript", """// attach hover listeners to product cards
document.querySelectorAll("[data-product-card]").forEach((card) => {
  card.addEventListener("mouseenter", () => showQuickView(card));
});

async function showQuickView(card) {
  const id = card.dataset.productId;
  const data = await chrome.runtime.sendMessage({ type: "fetch-product", id });
  renderTooltip(card, data);
}
"""),
            ExtFile("popup.html", "html", _popup_shell("QuickView", """  <h3>QuickView</h3>
  <p>روی هر محصول هاور کنید.</p>
  <canvas id="chart" width="320" height="180"></canvas>""")),
            ExtFile("popup.js", "javascript", """import { drawLineChart } from "./chart.js";
chrome.storage.local.get("priceHistory", ({ priceHistory = [] }) => {
  drawLineChart(document.getElementById("chart"), priceHistory);
});
"""),
            ExtFile("chart.js", "javascript", """export function drawLineChart(canvas, points) {
  const ctx = canvas.getContext("2d");
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = (i / (points.length - 1)) * canvas.width;
    const y = canvas.height - p;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#ff6a00";
  ctx.stroke();
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 700),
            BuildStep("تولید manifest.json", 500),
            BuildStep("ساخت content script با hover listener", 950),
            BuildStep("پیاده‌سازی تول‌تیپ شیشه‌ای", 850),
            BuildStep("اتصال به Price History API", 1000, "GET /v1/price-history"),
            BuildStep("رسم نمودار canvas", 750),
            BuildStep("بسته‌بندی ZIP", 450),
        ],
        preview={"kind": "quickview"},
    ),

    # 3) Profit Calculator
    Extension(
        id="profit-calc",
        name="Profit Calculator",
        name_fa="ماشین‌حساب سود",
        short_desc="محاسبه خودکار حاشیه سود با درنظرگرفتن تمام هزینه‌ها",
        description=(
            "قیمت خرید، هزینه حمل، کارمزد پلتفرم، مالیات و تخفیف‌ها را وارد می‌کند و "
            "حاشیه سود ناخالص/خالص، نقطه سربه‌سر و بازگشت سرمایه را محاسبه می‌کند."
        ),
        category="Pricing & Profitability",
        category_fa="قیمت‌گذاری و سودآوری",
        type="seller-extension",
        icon="calculator",
        accent="green",
        popularity=81,
        rating=4.8,
        installs="147K",
        version="2.0.1",
        permissions=["storage"],
        features=[
            "محاسبه سود ناخالص و خالص",
            "نقطه سربه‌سر و ROI",
            "ذخیره سناریوها و مقایسه",
            "وارد کردن هزینه‌های حمل با Incoterms",
        ],
        mvp_priority=3,
        files=[
            ExtFile("manifest.json", "json", _manifest("Profit Calculator", "Calculate profit margin considering all costs", ["storage"])),
            ExtFile("popup.html", "html", _popup_shell("ماشین‌حساب سود", """  <h3>ماشین‌حساب سود</h3>
  <label>قیمت خرید (Unit)
    <input id="buy" type="number" />
  </label>
  <label>قیمت فروش
    <input id="sell" type="number" />
  </label>
  <label>کارمزد پلتفرم ٪
    <input id="fee" type="number" value="5" />
  </label>
  <label>هسته حمل
    <input id="ship" type="number" />
  </label>
  <button class="btn" id="calc">محاسبه</button>
  <div id="result"></div>""")),
            ExtFile("popup.js", "javascript", """document.getElementById("calc").addEventListener("click", () => {
  const buy = +buyEl.value;
  const sell = +sellEl.value;
  const fee = +feeEl.value / 100;
  const ship = +shipEl.value;
  const net = sell - buy - ship - sell * fee;
  const margin = (net / sell) * 100;
  result.innerHTML = `سود خالص: ${net.toFixed(2)} | حاشیه: ${margin.toFixed(1)}٪`;
});
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 600),
            BuildStep("طراحی فرمول محاسبه سود", 800),
            BuildStep("تولید manifest.json", 400),
            BuildStep("ساخت UI فرم و خروجی", 900),
            BuildStep("افزودن localStorage برای سناریوها", 700),
            BuildStep("بسته‌بندی ZIP", 400),
        ],
        preview={"kind": "profit-calc"},
    ),

    # 4) Price Alert
    Extension(
        id="price-alert",
        name="Price Alert",
        name_fa="هشدار قیمت",
        short_desc="اعلان وقتی قیمت رقیب از آستانه‌ای پایین‌تر می‌رود",
        description=(
            "قیمت آستانه را برای هر محصول تنظیم می‌کند؛ هرگاه قیمت رقیب از آن پایین‌تر برود، "
            "نوتیفیکیشن مرورگر فعال می‌شود."
        ),
        category="Pricing & Profitability",
        category_fa="قیمت‌گذاری و سودآوری",
        type="seller-extension",
        icon="bell",
        accent="red",
        popularity=76,
        rating=4.5,
        installs="98K",
        version="1.4.2",
        permissions=["alarms", "notifications", "storage"],
        features=[
            "تنظیم قیمت آستانه برای هر محصول",
            "بررسی دوره‌ای با chrome.alarms",
            "نوتیفیکیشن دسکتاپ",
            "گزارش هفتگی نوسانات",
        ],
        files=[
            ExtFile("manifest.json", "json", _manifest("Price Alert", "Get notified when competitor price drops", ["alarms", "notifications", "storage"])),
            ExtFile("background.js", "javascript", """chrome.alarms.create("check-prices", { periodInMinutes: 30 });

chrome.alarms.onAlarm.addListener(async () => {
  const { rules = [] } = await chrome.storage.local.get("rules");
  for (const r of rules) {
    const current = await fetchPrice(r.productId);
    if (current <= r.threshold) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icons/128.png",
        title: "هشدار قیمت",
        message: `قیمت ${r.productId} به ${current} رسید`,
      });
    }
  }
});
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 500),
            BuildStep("تولید manifest.json با alarms", 400),
            BuildStep("پیاده‌سازی background polling", 850),
            BuildStep("اتصال به Notifications API", 700),
            BuildStep("بسته‌بندی ZIP", 350),
        ],
        preview={"kind": "generic"},
    ),

    # 5) Invoice Generator
    Extension(
        id="invoice-gen",
        name="Invoice Generator",
        name_fa="صدور فاکتور تمیز",
        short_desc="تولید خودکار فاکتور استاندارد با لوگو و اینکوترمز",
        description=(
            "با انتخاب سفارش در پنل، فاکتور استاندارد با لوگو، شرایط پرداخت، "
            "ردیف‌های محصول، مالیات و Incoterms تولید می‌شود."
        ),
        category="Order & Logistics",
        category_fa="مدیریت سفارش و لجستیک",
        type="seller-extension",
        icon="file-text",
        accent="blue",
        popularity=72,
        rating=4.4,
        installs="67K",
        version="1.0.3",
        permissions=["activeTab", "storage"],
        features=[
            "قالب فاکتور قابل سفارشی‌سازی",
            "اضافه کردن لوگو و امضا",
            "محاسبه خودکار مالیات",
            "خروجی PDF با html2pdf",
        ],
        files=[
            ExtFile("manifest.json", "json", _manifest("Invoice Generator", "Generate clean invoices with logo and incoterms", ["activeTab", "storage"])),
            ExtFile("popup.html", "html", _popup_shell("فاکتور", """  <button class="btn" id="gen">تولید فاکتور</button>
  <div id="preview"></div>""")),
            ExtFile("popup.js", "javascript", """document.getElementById("gen").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true });
  const order = await chrome.tabs.sendMessage(tab.id, { type: "extract-order" });
  const html = renderInvoice(order);
  document.getElementById("preview").innerHTML = html;
});
function renderInvoice(o) {
  return `<div class="invoice"><h1>فاکتور</h1>...</div>`;
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 550),
            BuildStep("طراحی قالب فاکتور HTML", 800),
            BuildStep("پیاده‌سازی content extraction", 750),
            BuildStep("اتصال به html2pdf", 600),
            BuildStep("بسته‌بندی ZIP", 400),
        ],
        preview={"kind": "invoice"},
    ),

    # 6) SEO Optimizer
    Extension(
        id="seo-optimizer",
        name="SEO Title & Description Optimizer",
        name_fa="بهینه‌ساز عنوان و توضیحات",
        short_desc="پیشنهاد کلمات کلیدی پرجست‌وجو و بررسی خوانایی",
        description=(
            "وقتی فروشنده در حال ویرایش محصول است، اکستنشن کلمات کلیدی پرجست‌وجو را "
            "پیشنهاد می‌دهد، خوانایی متن را امتیاز می‌دهد و نسخه‌های جایگزین عنوان تولید می‌کند."
        ),
        category="Marketing & Content",
        category_fa="بازاریابی و محتوا",
        type="seller-extension",
        icon="search",
        accent="purple",
        popularity=65,
        rating=4.3,
        installs="41K",
        version="0.9.7",
        permissions=["activeTab"],
        features=[
            "پیشنهاد ۱۰ کلمه کلیدی پرجست‌وجو",
            "امتیاز خوانایی ۰..۱۰۰",
            "تولید ۳ نسخه جایگزین عنوان",
            "بررسی طول عنوان و توضیحات",
        ],
        files=[
            ExtFile("manifest.json", "json", _manifest("SEO Optimizer", "Suggest keywords and check readability", ["activeTab"])),
            ExtFile("content.js", "javascript", """const titleInput = document.querySelector("input[name='title']");
const descInput = document.querySelector("textarea[name='description']");

titleInput.addEventListener("input", debounce(() => analyze(), 600));

async function analyze() {
  const keywords = await fetchKeywords(titleInput.value);
  showSuggestionsPanel(keywords);
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 500),
            BuildStep("اتصال به Keyword API", 700),
            BuildStep("پیاده‌سازی readability score", 800),
            BuildStep("تولید manifest.json", 350),
            BuildStep("بسته‌بندی ZIP", 400),
        ],
        preview={"kind": "generic"},
    ),

    # 7) Session Manager
    Extension(
        id="session-manager",
        name="Session & Security Manager",
        name_fa="مدیریت نشست‌ها",
        short_desc="مشاهده دستگاه‌های فعال و قطع دسترسی مشکوک",
        description=(
            "تمام دستگاه‌های فعال فروشنده را نمایش می‌دهد، ورود دو مرحله‌ای را اجرا می‌کند "
            "و در صورت شناسایی دسترسی مشکوک، اکستنشن نشست را قطع می‌کند."
        ),
        category="Security & Productivity",
        category_fa="امنیت و بهره‌وری",
        type="seller-extension",
        icon="shield",
        accent="slate",
        popularity=58,
        rating=4.2,
        installs="29K",
        version="1.1.0",
        permissions=["cookies", "storage", "identity"],
        features=[
            "نمایش نقشه دستگاه‌های فعال",
            "ورود دو مرحله‌ای با OTP",
            "قطع نشست مشکوک",
            "لاگ امنیتی ۳۰ روزه",
        ],
        files=[
            ExtFile("manifest.json", "json", _manifest("Session Manager", "Manage active devices and 2FA", ["cookies", "storage", "identity"])),
            ExtFile("background.js", "javascript", """chrome.cookies.onChanged.addListener((change) => {
  if (change.cookie.name === "session") {
    verifySession(change.cookie.value);
  }
});

async function verifySession(token) {
  const r = await fetch("https://api.b2b-marketplace.com/v1/session/verify", {
    headers: { Authorization: "Bearer " + token }
  });
  if (!r.ok) chrome.action.setBadgeText({ text: "!" });
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل امنیتی", 700),
            BuildStep("تولید manifest.json با cookies", 450),
            BuildStep("پیاده‌سازی 2FA با OTP", 950),
            BuildStep("اتصال به Session API", 800),
            BuildStep("بسته‌بندی ZIP", 400),
        ],
        preview={"kind": "generic"},
    ),

    # 8) Screen Capture
    Extension(
        id="screen-capture",
        name="Screen Capture & Record",
        name_fa="اسکرین‌شات و ضبط ویدئو",
        short_desc="مستندسازی باگ‌ها و آموزش تیم با ضبط صفحه",
        description=(
            "از صفحه فعلی اسکرین‌شات می‌گیرد یا ویدئو ضبط می‌کند، حاشیه و متن اضافه می‌کند "
            "و به‌طور خودکار در تیم فروشنده به اشتراک می‌گذارد."
        ),
        category="Security & Productivity",
        category_fa="امنیت و بهره‌وری",
        type="seller-extension",
        icon="camera",
        accent="teal",
        popularity=63,
        rating=4.1,
        installs="38K",
        version="1.0.0",
        permissions=["activeTab", "desktopCapture", "tabs"],
        features=[
            "ضبط ویدئو با صدا",
            "حاشیه و فلش روی اسکرین‌شات",
            "اشتراک‌گذاری با لینک کوتاه",
            "ذخیره محلی یا ابری",
        ],
        files=[
            ExtFile("manifest.json", "json", _manifest("Screen Capture", "Capture screenshots and record screen", ["activeTab", "desktopCapture", "tabs"])),
            ExtFile("background.js", "javascript", """chrome.action.onClicked.addListener(async (tab) => {
  const streamId = await chrome.desktopCapture.chooseDesktopMedia(["screen", "window"], tab);
  chrome.tabs.sendMessage(tab.id, { type: "start-record", streamId });
});
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 500),
            BuildStep("تولید manifest.json", 400),
            BuildStep("پیاده‌سازی desktopCapture", 900),
            BuildStep("ساخت UI annotation", 850),
            BuildStep("بسته‌بندی ZIP", 350),
        ],
        preview={"kind": "generic"},
    ),

    # 9) Demand Analyzer (panel)
    Extension(
        id="demand-analyzer",
        name="Demand Analyzer",
        name_fa="تحلیل‌گر تقاضا",
        short_desc="تحلیل تقاضا بر اساس جست‌وجوها و ترندهای فصلی",
        description=(
            "داده‌های جست‌وجو و رفتار خریداران B2B را تحلیل می‌کند، ترندهای فصلی را "
            "شناسایی می‌کند و پیش‌بینی ۳۰ روزه تقاضا را ارائه می‌دهد."
        ),
        category="Pricing & Profitability",
        category_fa="قیمت‌گذاری و سودآوری",
        type="seller-panel",
        icon="trending-up",
        accent="orange",
        popularity=84,
        rating=4.6,
        installs="—",
        version="2.3.0",
        permissions=["internal"],
        features=[
            "نمودار حجم جست‌وجو ۹۰ روزه",
            "شناسایی ترندهای فصلی",
            "پیش‌بینی ۳۰ روزه با ML",
            "گزارش رقبا بر اساس تقاضا",
        ],
        files=[
            ExtFile("src/routes/demand.ts", "typescript", """import { Router } from "express";
const r = Router();
r.get("/trends/:sku", async (req, res) => {
  const data = await db.query("SELECT date, search_volume FROM demand WHERE sku = ?", [req.params.sku]);
  res.json(analyzeSeasonality(data));
});
export default r;
"""),
            ExtFile("src/services/forecast.ts", "typescript", """import { ARIMA } from "./arima.js";
export function forecast30Days(history: number[]) {
  const model = new ARIMA(history, { p: 1, d: 1, q: 1 });
  return model.predict(30);
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل مدل تقاضا", 900),
            BuildStep("اتصال به search_logs DB", 800),
            BuildStep("پیاده‌سازی ARIMA forecast", 1100),
            BuildStep("ساخت داشبورد نمودار", 1000),
            BuildStep("Deploy به داشبورد فروشنده", 800),
        ],
        preview={"kind": "sales-dashboard"},
    ),

    # 10) Bulk Upload (panel)
    Extension(
        id="bulk-upload",
        name="Bulk Upload & Catalog",
        name_fa="آپلود دسته‌جمعی و کاتالوگ",
        short_desc="آپلود دسته‌جمعی محصول با اکسل و به‌روزرسانی گروهی",
        description=(
            "فایل اکسل با هزاران محصول را آپلود می‌کند، آن را اعتبارسنجی می‌کند، تصاویر را "
            "به WebP تبدیل می‌کند و در صف آپلود می‌گذارد."
        ),
        category="Inventory & Catalog",
        category_fa="مدیریت موجودی و کاتالوگ",
        type="seller-panel",
        icon="layers",
        accent="blue",
        popularity=90,
        rating=4.7,
        installs="—",
        version="3.1.0",
        permissions=["internal"],
        features=[
            "پشتیبانی از اکسل با ۱۰K+ ردیف",
            "اعتبارسنجی و پیش‌نمایش",
            "تبدیل خودکار به WebP",
            "به‌روزرسانی گروهی قیمت/موجودی",
        ],
        mvp_priority=4,
        files=[
            ExtFile("src/routes/bulk.ts", "typescript", """import multer from "multer";
const upload = multer({ dest: "/tmp" });
app.post("/bulk/upload", upload.single("file"), async (req, res) => {
  const rows = await parseExcel(req.file.path);
  const validated = rows.map(validateRow).filter(Boolean);
  await enqueue("catalog-import", validated);
  res.json({ queued: validated.length });
});
"""),
            ExtFile("src/services/image.ts", "typescript", """import sharp from "sharp";
export async function toWebP(buf: Buffer) {
  return sharp(buf).webp({ quality: 80 }).toBuffer();
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل فرمت اکسل", 700),
            BuildStep("اتصال به image optimizer", 850),
            BuildStep("پیاده‌سازی job queue", 950),
            BuildStep("ساخت UI drag & drop", 1000),
            BuildStep("Deploy به پنل", 800),
        ],
        preview={"kind": "bulk-upload"},
    ),

    # 11) Image Optimizer (panel)
    Extension(
        id="image-optimizer",
        name="Image Optimizer",
        name_fa="بهینه‌ساز تصاویر",
        short_desc="تبدیل خودکار به WebP، حذف پس‌زمینه، واترمارک",
        description=(
            "تصاویر محصول را به WebP فشرده می‌کند، پس‌زمینه را با AI حذف می‌کند، "
            "واترمارک برند را اضافه می‌کند. تمام تصاویر در یک صف پردازش می‌شوند."
        ),
        category="Inventory & Catalog",
        category_fa="مدیریت موجودی و کاتالوگ",
        type="seller-panel",
        icon="image",
        accent="purple",
        popularity=79,
        rating=4.5,
        installs="—",
        version="1.8.2",
        permissions=["internal"],
        features=[
            "فشرده‌سازی WebP با کاهش حجم ۷۰٪",
            "حذف پس‌زمینه با AI",
            "واترمارک برند",
            "تولید thumbnail چند سایز",
        ],
        files=[
            ExtFile("src/services/image.ts", "typescript", """import sharp from "sharp";
export async function optimize(buf: Buffer, brand: string) {
  const noBg = await removeBackground(buf);
  const withWatermark = await addWatermark(noBg, brand);
  return sharp(withWatermark)
    .resize(800)
    .webp({ quality: 80 })
    .toBuffer();
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل نیازمندی‌ها", 600),
            BuildStep("اتصال به AI remove-bg", 1000),
            BuildStep("پیاده‌سازی watermark", 750),
            BuildStep("ساخت WebP pipeline", 850),
            BuildStep("Deploy به پنل", 700),
        ],
        preview={"kind": "generic"},
    ),

    # 12) Shipping Calculator (panel)
    Extension(
        id="shipping-calc",
        name="Shipping Calculator (Incoterms)",
        name_fa="محاسبه‌گر حمل با اینکوترمز",
        short_desc="برآورد هزینه حمل بر اساس FOB, CIF, EXW",
        description=(
            "هزینه حمل دریایی/هوایی/زمینی را بر اساس وزن، حجم، مبدأ/مقصد و Incoterms محاسبه می‌کند. "
            "شامل بیمه، گمرک و کارمزد دلال."
        ),
        category="Logistics",
        category_fa="لجستیک و اینکوترمز",
        type="seller-panel",
        icon="truck",
        accent="amber",
        popularity=75,
        rating=4.4,
        installs="—",
        version="1.5.0",
        permissions=["internal"],
        features=[
            "پشتیبانی از FOB, CIF, EXW, DDP",
            "محاسبه وزن حجمی",
            "بیمه و گمرک",
            "مقایسه ۳ نرخ حامل",
        ],
        files=[
            ExtFile("src/services/shipping.ts", "typescript", """interface ShipmentInput {
  weight: number; volume: number;
  origin: string; destination: string;
  incoterm: "FOB" | "CIF" | "EXW" | "DDP";
}
export function calculate(input: ShipmentInput) {
  const freight = baseFreight(input);
  const insurance = input.incoterm === "CIF" ? freight * 0.011 : 0;
  const customs = input.incoterm === "DDP" ? estimateCustoms(input) : 0;
  return { freight, insurance, customs, total: freight + insurance + customs };
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل Incoterms", 700),
            BuildStep("اتصال به carrier APIs", 950),
            BuildStep("پیاده‌سازی محاسبه وزن حجمی", 800),
            BuildStep("ساخت UI مقایسه نرخ", 900),
            BuildStep("Deploy به پنل", 650),
        ],
        preview={"kind": "generic"},
    ),

    # 13) RFQ Manager (panel)
    Extension(
        id="rfq-manager",
        name="RFQ Manager",
        name_fa="مدیریت RFQ و چت یکپارچه",
        short_desc="مدیریت درخواست‌های استعلام قیمت و چت با خریدار",
        description=(
            "تمام درخواست‌های استعلام قیمت (RFQ) ورودی را در یک داشبورد جمع می‌کند، "
            "پیش‌فاکتور تولید می‌کند و چت یکپارچه با خریدار را فراهم می‌کند."
        ),
        category="Marketing B2B",
        category_fa="بازاریابی و فروش B2B",
        type="seller-panel",
        icon="message-square",
        accent="green",
        popularity=87,
        rating=4.6,
        installs="—",
        version="2.0.0",
        permissions=["internal"],
        features=[
            "صندوق ورودی یکپارچه RFQ",
            "تولید پیش‌فاکتور با یک کلیک",
            "چت زنده با خریدار",
            "هشدار RFQ پاس‌نشده",
        ],
        mvp_priority=5,
        files=[
            ExtFile("src/routes/rfq.ts", "typescript", """app.get("/rfq", async (req, res) => {
  const list = await db.rfq.findMany({ where: { sellerId: req.user.id } });
  res.json(list);
});
app.post("/rfq/:id/quote", async (req, res) => {
  const quote = await generateQuote(req.body);
  await db.quote.create({ data: quote });
  notifyBuyer(req.params.id, quote);
  res.json(quote);
});
"""),
            ExtFile("src/services/chat.ts", "typescript", """import { Server } from "socket.io";
const io = new Server(server);
io.on("connection", (s) => {
  s.on("message", (m) => broadcastToBuyer(m));
});
"""),
        ],
        build_steps=[
            BuildStep("تحلیل فرآیند RFQ", 800),
            BuildStep("اتصال به WebSocket برای چت", 1100),
            BuildStep("پیاده‌سازی pre-invoice generator", 950),
            BuildStep("ساخت inbox UI", 1000),
            BuildStep("Deploy به پنل", 800),
        ],
        preview={"kind": "rfq"},
    ),

    # 14) Sales Dashboard (panel)
    Extension(
        id="sales-dashboard",
        name="Sales Dashboard & Profit Report",
        name_fa="داشبورد فروش و گزارش سودآوری",
        short_desc="نمودار فروش روزانه، نرخ تبدیل، سبد رهاشده",
        description=(
            "داشبوردی با نمودار فروش روزانه/هفتگی، محصولات پرفروش، نرخ تبدیل، "
            "سبد رهاشده و گزارش سود خالص پس از کسر کارمزد، حمل، بازگشتی‌ها و تخفیف‌ها."
        ),
        category="Analytics & Reports",
        category_fa="تحلیل و گزارش",
        type="seller-panel",
        icon="bar-chart",
        accent="orange",
        popularity=95,
        rating=4.9,
        installs="—",
        version="4.0.0",
        permissions=["internal"],
        features=[
            "نمودار فروش روزانه/هفتگی/ماهانه",
            "نرخ تبدیل و سبد رهاشده",
            "گزارش سود خالص پس از کسر کارمزد",
            "خروجی PDF برای مدیران",
        ],
        mvp_priority=6,
        files=[
            ExtFile("src/routes/dashboard.ts", "typescript", """app.get("/dashboard/sales", async (req, res) => {
  const range = req.query.range ?? "7d";
  const data = await db.order.aggregate({
    where: { createdAt: { gte: startOf(range) } },
    _sum: { total: true },
    _avg: { conversionRate: true }
  });
  res.json(data);
});
"""),
            ExtFile("src/services/profit.ts", "typescript", """export function netProfit(orders: Order[]) {
  const gross = orders.reduce((s, o) => s + o.total, 0);
  const fees = orders.reduce((s, o) => s + o.platformFee, 0);
  const shipping = orders.reduce((s, o) => s + o.shippingCost, 0);
  const returns = orders.filter(o => o.returned).reduce((s, o) => s + o.total, 0);
  return gross - fees - shipping - returns;
}
"""),
        ],
        build_steps=[
            BuildStep("تحلیل منبع داده‌ها", 800),
            BuildStep("پیاده‌سازی aggregation queries", 1100),
            BuildStep("ساخت نمودار با Recharts", 1000),
            BuildStep("افزودن گزارش PDF", 950),
            BuildStep("Deploy به پنل", 800),
        ],
        preview={"kind": "sales-dashboard"},
    ),
]


CATEGORIES_FA = [
    {"key": "all", "label": "همه"},
    {"key": "Product Research", "label": "تحقیق محصول"},
    {"key": "Pricing & Profitability", "label": "قیمت‌گذاری و سود"},
    {"key": "Order & Logistics", "label": "سفارش و لجستیک"},
    {"key": "Marketing & Content", "label": "بازاریابی و محتوا"},
    {"key": "Marketing B2B", "label": "بازاریابی B2B"},
    {"key": "Inventory & Catalog", "label": "موجودی و کاتالوگ"},
    {"key": "Logistics", "label": "لجستیک"},
    {"key": "Analytics & Reports", "label": "تحلیل و گزارش"},
    {"key": "Security & Productivity", "label": "امنیت و بهره‌وری"},
]


def find_extension(ext_id: str) -> Optional[Extension]:
    """Return the extension with the given id, or None."""
    for e in EXTENSIONS:
        if e.id == ext_id:
            return e
    return None


def all_extensions_dict() -> List[Dict[str, Any]]:
    """Return all extensions as plain dicts (JSON-serialisable)."""
    return [e.to_dict() for e in EXTENSIONS]
