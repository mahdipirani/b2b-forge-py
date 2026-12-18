# B2B Extension Forge — نسخه‌ی پایتون (FastAPI + Uvicorn)

شبیه‌ساز کامل ساخت اکستنشن برای مارکت‌پلیس B2B (با الهام از علی‌بابا).
**بدون نیاز به Node.js یا npm** — فقط پایتون.

## پیش‌نیازها

- Python 3.10 یا بالاتر
- pip (همراه پایتون نصب می‌شود)

## نصب و اجرا

### روش ۱: با run.sh (لینوکس / مک)

```bash
unzip b2b-extension-forge-py.zip
cd b2b-forge-py
chmod +x run.sh
./run.sh
```

اسکریپت خودش venv می‌سازد، وابستگی‌ها را نصب می‌کند و سرور را روی **پورت ۸۰۰۰** و **همه‌ی اینترفیس‌ها (0.0.0.0)** راه‌اندازی می‌کند — یعنی از بیرون در اینترنت هم دیده می‌شود.

### روش ۲: با run.bat (ویندوز)

```cmd
unzip b2b-extension-forge-py.zip
cd b2b-forge-py
run.bat
```

### روش ۳: دستی

```bash
# 1. باز کردن بسته
unzip b2b-extension-forge-py.zip
cd b2b-forge-py

# 2. ساخت venv و نصب وابستگی‌ها (اختیاری — می‌توانید از پایتون سیستم هم استفاده کنید)
python -m venv .venv
source .venv/bin/activate    # لینوکس/مک
# یا در ویندوز: .venv\Scripts\activate

pip install -r requirements.txt

# 3. اجرای سرور روی پورت ۸۰۰۰ (پیش‌فرض) و همه‌ی اینترفیس‌ها
python -m backend.app
# یا:
uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload
```

سپس در مرورگر برو به:
- **محلی:** `http://localhost:8000`
- **اینترنت (آی‌پی عمومی شما):** `http://YOUR_PUBLIC_IP:8000`

## دسترسی از اینترنت

سرور به‌صورت پیش‌فرض روی `0.0.0.0:8000` اجرا می‌شود، یعنی روی همه‌ی اینترفیس‌های شبکه‌ی ماشین شما گوش می‌دهد.

### برای اینکه از بیرون هم قابل دسترس باشد:

1. **پورت ۸۰۰۰ را در فایروال باز کنید:**

   ```bash
   # اوبونتو/دبیان
   sudo ufw allow 8000/tcp

   # CentOS/RHEL
   sudo firewall-cmd --add-port=8000/tcp --permanent
   sudo firewall-cmd --reload
   ```

2. **آی‌پی عمومی خود را پیدا کنید:**
   ```bash
   curl ifconfig.me
   ```

3. **از هر جای دنیا به این آدرس دسترسی دارید:**
   ```
   http://YOUR_PUBLIC_IP:8000
   ```

### اگر پشت NAT هستید (روتر خانگی)

باید **Port Forwarding** روی روتر تنظیم کنید:
- پورت خارجی 8000 → پورت داخلی 8000 → آی‌پی محلی کامپیوترتان

### اگر VPS / سرور ابری دارید

فقط کافی است پورت 8000 را در فایروال ابری باز کنید:
- AWS: Security Group → Inbound Rules → Custom TCP 8000
- DigitalOcean: Networking → Firewalls → Add Rule → TCP 8000
- Hetzner: Firewalls → Add Rule → TCP 8000

### استفاده از SSL (HTTPS)

برای دسترسی امن با HTTPS، می‌توانید از گواهی SSL استفاده کنید:

```bash
uvicorn backend.app:app --host 0.0.0.0 --port 8000 \
  --ssl-keyfile key.pem \
  --ssl-certfile cert.pem
```

یا با Let's Encrypt (با Caddy یا Nginx reverse proxy):

```bash
# با Caddy (ساده‌ترین راه)
echo ":80 { reverse_proxy localhost:8000 }" | caddy run
```

### تونل عمومی رایگان (در صورت نیاز)

اگر نمی‌خواهید پورت باز کنید، می‌توانید از تونل‌های رایگان استفاده کنید:

```bash
# با cloudflared
cloudflared tunnel --url http://localhost:8000

# با ngrok
ngrok http 8000

# با localtunnel
npx localtunnel --port 8000
```

هر کدام یک آدرس عمومی HTTPS به شما می‌دهند.

## ساختار پروژه

```
b2b-forge-py/
├── backend/
│   ├── __init__.py
│   ├── app.py             # FastAPI app + uvicorn launcher
│   ├── data.py            # کاتالوگ ۱۴ اکستنشن (Python dataclasses)
│   └── builder.py         # شبیه‌ساز بیلد + تولید اکستنشن سفارشی
├── frontend/
│   ├── index.html         # صفحه اصلی (HTML خالص)
│   ├── styles.css         # استایل‌ها (CSS خالص، RTL، تم نارنجی B2B)
│   └── app.js             # لاجیک کلاینت (vanilla JS — بدون React)
├── requirements.txt       # بدون پین نسخه — هر نسخه‌ای کار می‌کند
├── run.sh                 # اسکریپت اجرا برای لینوکس/مک
├── run.bat                # اسکریپت اجرا برای ویندوز
└── README.md
```

## API Endpoints

| Method | Path              | توضیحات                                     |
|--------|-------------------|---------------------------------------------|
| GET    | `/`               | صفحه‌ی اصلی HTML                            |
| GET    | `/static/*`       | فایل‌های استاتیک (CSS، JS)                 |
| GET    | `/api/extensions` | لیست ۱۴ اکستنشن (JSON)                     |
| GET    | `/api/extensions/{id}` | جزئیات یک اکستنشن                       |
| POST   | `/api/build`      | شبیه‌ساز بیلد با NDJSON streaming          |
| GET    | `/healthz`        | بررسی سلامت سرور                            |

### نمونه POST /api/build

**بدنه (Body):**
```json
{ "id": "image-search" }
```

یا برای ساخت سفارشی:
```json
{
  "custom": {
    "name": "تحلیل‌گر قیمت رقبا",
    "description": "اکستنشی که هر روز قیمت ۵ رقیب را چک می‌کند",
    "type": "seller-extension",
    "permissions": ["alarms", "notifications", "storage"]
  }
}
```

**خروجی:** NDJSON stream — یک JSON per line، با eventهای:
- `start` — اطلاعات اولیه اکستنشن + لیست فایل‌ها با محتوا
- `step-start` — شروع یک مرحله بیلد
- `step-progress` — لاگ‌های میانی
- `step-done` — پایان مرحله (success | warn)
- `complete` — بیلد کامل شد

## ویژگی‌ها

### ۴ تب اصلی
۱. **مارکت‌پلیس اکستنشن** — ۱۴ اکستنشن آماده (۸ اکستنشن مرورگر + ۶ ابزار پنل)
۲. **ساخت اکستنشن سفارشی** — فرم توصیف + ۴ نمونه آماده
۳. **اکستنشن‌های من** — داشبورد ابزارهای نصب‌شده
۴. **پنل فروشنده** — داشبورد کامل با نمودار و سفارش‌ها

### شبیه‌ساز بیلد
- ترمینال زنده با لاگ‌های رنگی
- ۷ مرحله بیلد با چیپ‌های وضعیت
- درخت فایل‌های تولیدشده
- نمایش کد هر فایل (manifest.json, background.js, popup.html و...)
- دکمه دانلود بسته + نصب

### پیش‌نمایش زنده
- مرورگر فیک با URL bar
- سوییچ desktop/tablet/mobile
- UI مخصوص هر اکستنشن (جست‌وجوی تصویری، QuickView، ماشین‌حساب سود، فاکتور، RFQ، داشبورد)

## نکات

- State با localStorage در مرورگر ذخیره می‌شود — اکستنشن‌های نصب‌شده بعد از reload باقی می‌مانند.
- هیچ LLM واقعی استفاده نشده — همه‌چیز شبیه‌سازی‌شده.
- API `/api/build` با NDJSON streaming کار می‌کند (یک خط JSON per event).
- تم رنگی: نارنجی B2B با پشتیبانی RTL کامل.
- فونت Vazirmatn از Google Fonts بارگذاری می‌شود (به اینترنت نیاز دارد).
- **`requirements.txt` بدون پین نسخه است** — هر نسخه‌ی نصب‌شده از FastAPI / Uvicorn کار می‌کند.

## تکنولوژی‌ها

**بک‌اند:**
- Python 3.10+
- FastAPI (هر نسخه)
- Uvicorn (هر نسخه)
- Pydantic (هر نسخه — وابستگی FastAPI)

**فرانت‌اند:**
- HTML خالص (بدون فریمورک)
- CSS خالص (بدون Tailwind، بدون build step)
- Vanilla JavaScript (بدون React، بدون bundler)
- فونت Vazirmatn از Google Fonts

## تغییر پورت یا هاست

```bash
# پورت دیگه
PORT=9000 python -m backend.app

# فقط محلی (نه اینترنت)
HOST=127.0.0.1 python -m backend.app

# بدون reload (پروداکشن)
RELOAD=0 python -m backend.app

# یا مستقیم با uvicorn
uvicorn backend.app:app --host 0.0.0.0 --port 8000 --workers 4
```

## دیباگ

اگر سرور بالا نیامد:

```bash
# بررسی لاگ
python -m backend.app 2>&1 | tee server.log

# اجرای مستقیم uvicorn با لاگ دیباگ
uvicorn backend.app:app --host 0.0.0.0 --port 8000 --log-level debug

# اگر پورت اشغال است
lsof -i :8000  # لینوکس/مک
netstat -ano | findstr 8000  # ویندوز
```

اگر فرانت‌اند بالا نیامد:
- مطمئن شوید `frontend/` در کنار `backend/` قرار دارد
- مسیر `/static/styles.css` و `/static/app.js` باید قابل دسترس باشد
- چک کنید `curl http://localhost:8000/static/app.js` محتوای JS برمی‌گرداند

## لایسنس

MIT — استفاده آزاد.
