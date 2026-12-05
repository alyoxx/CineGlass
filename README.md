<div align="center">

<img src="src/assets/images/cineglass_hero_backdrop_1796438085924.jpg" alt="CineGlass Banner" width="100%" style="border-radius: 16px;" />

# CineGlass

**واجهة ويب محلية عصرية بستايل Apple TV+ و macOS Frosted Glass للبث الشخصي**  
تعمل فوق [`walterwhite-69/Moviebox-API`](https://github.com/walterwhite-69/Moviebox-API) وتدمج **TVmaze API** المفتوحة لجلب البوسترات وبيانات المسلسلات والحلقات بدون أي مفاتيح API.

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Plyr.js](https://img.shields.io/badge/Player-Plyr.js%20%2B%20HLS.js-F59E0B?style=flat-square)](https://plyr.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)

</div>

---

## المميزات الرئيسية

- **تصميم زجاجي عصري (Apple Frosted Glass):** واجهة داكنة أنيقة ببطاقات شبه شفافة (`backdrop-filter`)، خطوط واضحة للعربية والإنجليزية، وانتقالات سلسة.
- **بحث فوري عائم (Floating Glass Search Bar):** شريط بحث علوي عائم (يدعم اختصار `⌘K` / `Ctrl+K`) يعرض النتائج بالبوسترات والتقييمات فورياً.
- **بيانات وصفية بدون API Key:** يعتمد على **TVmaze API** المفتوحة لجلب البوسترات، التقييمات، الملخصات، طاقم التمثيل، المواسم، والحلقات بدقة واستقرار.
- **تجهيز ذكي في الخلفية:** عند فتح أي فيلم أو تحديد موسم وحلقة، يقوم CineGlass تلقائياً بجلب روابط الفيديو والترجمات في الخلفية وإظهار زر **«تشغيل»** فور الجاهزية.
- **مشغل فيديو متكامل (`Plyr.js` + `hls.js`):** يدعم التبديل بين الجودات (`1080p` / `720p` / `Auto`)، وتشغيل بثوث `MP4` و `M3U8`، والتحكم الكامل بمسارات الترجمة.
- **وسيط بث وترجمة بدون أخطاء CORS:** يمرر بثوث الفيديو (مع دعم `Range` للتقديم والتأخير) ويعيد كتابة قوائم `M3U8`، كما يحوّل ملفات الترجمة من `SRT` إلى `WebVTT` تلقائياً مع دعم الترميز العربي (`UTF-8` و `Windows-1256`).
- **وصول عبر الشبكة المحلية (LAN):** يطلق خادماً على `0.0.0.0:8000` ويطبع رابط الوصول المحلي ورابط الشبكة المنزلية لتتمكن من المشاهدة من أي جهاز في نفس الشبكة.

---

## التثبيت السريع بأمر واحد

يعمل المثبت تلقائياً على **macOS** و **Linux**، ويفحص المتطلبات (`git`, `python3`, `venv`)، ويثبت **CineGlass** و **`walterwhite-69/Moviebox-API`** داخل بيئات معزولة (`~/.cineglass/`):

```bash
curl -sSL https://raw.githubusercontent.com/cineglass-app/CineGlass/main/install.sh | bash
```

---

## التشغيل

بعد اكتمال التثبيت، يمكنك تشغيل المنصة من أي مجلد في الطرفية عبر الأمر:

```bash
cineglass
```

سيتم تشغيل الخادم المحلي وطباعة روابط الوصول في الطرفية:

```text
  ✦ CineGlass  Apple-Inspired Local Streaming Studio
  ─────────────────────────────────────────────────────
  Local:      http://127.0.0.1:8000
  Network:    http://192.168.1.24:8000
  Moviebox:   Connected (http://127.0.0.1:8001)
  ─────────────────────────────────────────────────────
```

### خيارات إضافية

| الأمر | الوصف |
| :--- | :--- |
| `cineglass --port 8080` | تشغيل الخادم على منفذ مخصص بدلاً من `8000` |
| `cineglass --moviebox-url http://127.0.0.1:8001` | الربط مع عنوان مخصص لخدمة `Moviebox-API` |
| `cineglass --update` | تحديث `CineGlass` و `Moviebox-API` والاعتماديات |

---

## البنية التقنية للمشروع

```text
CineGlass/
├── main.py                      # نقطة الانطلاق على المنفذ 8000 وطباعة روابط LAN
├── install.sh                   # سكريبت التثبيت بأمر واحد وإنشاء أمر cineglass
├── requirements.txt             # اعتماديات Python (FastAPI, Uvicorn, HTTPX)
├── backend/
│   ├── app.py                   # تطبيق FastAPI وتقديم الواجهة ومسارات API
│   ├── metadata_service.py      # طبقة TVmaze API (بحث، مواسم، حلقات، بوسترات)
│   ├── moviebox_bridge.py       # إدارة وتشغيل والاتصال بـ Moviebox-API
│   └── proxy.py                 # وسيط MP4/HLS ومحوّل SRT إلى WebVTT وحماية SSRF
└── src/                         # الواجهة الأمامية (React + Tailwind CSS + Plyr + hls.js)
```

---

## تنبيه شفاف حول المصادر الخارجية

- هذا المشروع مفتوح المصدر ويعمل كواجهة محلية فقط دون استضافة أو تخزين أو إعادة توزيع أي ملفات فيديو أو محتوى محمي.
- تعتمد البيانات الوصفية وصور البوسترات وتفاصيل الحلقات على واجهة برمجة التطبيقات المفتوحة **[TVmaze API](https://www.tvmaze.com/api)**.
- يعتمد استخراج روابط البث والترجمات على أداة الطرف الثالث **[walterwhite-69/Moviebox-API](https://github.com/walterwhite-69/Moviebox-API)**؛ ويقع على عاتق المستخدم وحده التأكد من توافق استخدامه مع القوانين والأنظمة المحلية وشروط مزودي المحتوى.
