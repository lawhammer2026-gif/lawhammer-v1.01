# LAW HAMMER — مطرقة القانون للمحاماة والاستشارات القانونية

منصة رقمية قانونية متكاملة (Full-Stack Corporate Legal Platform + ERP & CMS + PWA) مطوّرة لصالح شركة **مطرقة القانون للمحاماة والاستشارات القانونية** (`https://lawhammer.legal`) بالشراكة التقنية الحصرية مع **ABRAZ – الأبرز** (`https://iraqabraz.com`).

---

## المعمارية والتقنيات المعتمدة

- **الواجهة الأمامية (Frontend):** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Framer Motion + GSAP ScrollTrigger + Recharts + VitePWA (RTL Arabic `dir="rtl"`).
- **الخادم الخلفي (Backend):** Node.js + Express + Helmet CSP + Rate Limiting + Zod + Multer (مع فصل تام للملفات الحساسة عن التخزين العام).
- **قاعدة البيانات والـ RLS:**
  - مخطط Supabase PostgreSQL الكامل (28 جدولاً + RLS Policies + Storage Buckets + Seed) ضمن `supabase/migrations/`.
  - طبقة قاعدة بيانات علائقية محلية فورية عبر Node `node:sqlite` (`data/lawhammer.db`) لضمان التشغيل الفوري الكامل في بيئة التطوير، مع ربط Supabase Server Client (`server/services/supabaseClient.ts`) بمجرد توفير مفاتيح Supabase.
- **الأمان والصلاحيات:**
  - حصر صلاحية `SUPER_ADMIN` بحساب `abraz_superadmin` فقط ومنع ترقية أي مستخدم آخر في الخادم وقاعدة البيانات.
  - مصادقة ثنائية إلزامية (TOTP MFA) لحسابات `SUPER_ADMIN` و`ADMIN`، وتخزين التوكن داخل الذاكرة الحية فقط دون `localStorage` أو `sessionStorage`.
  - ترويسة الحماية، التشفير عبر `scrypt` و`AES-256-GCM`، وتسجيل العمليات غير القابل للتعديل في `audit_logs`.

---

## المتطلبات والبيئة والمتغيرات (`.env`)

انسخ `.env.example` إلى `.env` أو أضف المتغيرات في لوحة الأسرار (Secrets):

```env
APP_URL=https://lawhammer.legal
SESSION_SECRET=<32+_char_random_hex_secret>
ABRAZ_BOOTSTRAP_SECRET=<strong_one_time_bootstrap_secret>
ALLOWED_ORIGINS=https://lawhammer.legal,http://localhost:3000

# ربط Supabase السحابي (اختياري للتشغيل المحلي الفوري، مطلوب للإنتاج السحابي)
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_ANON_KEY=<supabase_anon_key>
SUPABASE_SERVICE_ROLE_KEY=<supabase_service_role_key>

# خدمة البريد (اختياري لإرسال تأكيدات الحجز)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM=info@lawhammer.legal
```

> **تنبيه أمني:** لا تضع `SUPABASE_SERVICE_ROLE_KEY` أو `ABRAZ_BOOTSTRAP_SECRET` أو `SESSION_SECRET` في أي ملفات Frontend أو متغيرات `VITE_*`.

---

## تفعيل حساب المالك التقني الأعلى (ABRAZ Super Admin) لأول مرة

1. اضبط `ABRAZ_BOOTSTRAP_SECRET` في متغيرات البيئة (أو اتركه غير مضبوط في التطوير المحلي لاستخدام الوضع المحلي المحمي قبل التفعيل).
2. افتح المسار `/team-login` في المتصفح.
3. سيظهر مسار التأسيس الأول لمرة واحدة: أدخل اسم المستخدم `abraz_superadmin` وكلمة مرور قوية (12+ محرف، أحرف كبيرة وصغيرة وأرقام ورموز) ورمز التأسيس `ABRAZ_BOOTSTRAP_SECRET`.
4. احفظ مفتاح المصادقة الثنائية (TOTP Secret) في تطبيق المصادقة (Google Authenticator / 1Password / Authy) وسجّل الدخول مباشرة إلى `/admin`.
5. بعد التأسيس الأول، يُغلق مسار التأسيس نهائياً ولا يمكن إنشاء أو ترقية أي حساب `SUPER_ADMIN` آخر.

---

## ترحيل قاعدة بيانات Supabase (عند التوصيل السحابي)

نفّذ الملفات التالية بالترتيب داخل **Supabase SQL Editor** أو عبر Supabase CLI:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_seed_data.sql`

---

## أوامر التشغيل والبناء والاختبار

```bash
# تثبيت الحزم
npm install

# تشغيل بيئة التطوير (Express + Vite Middleware على المنفذ 3000)
npm run dev

# فحص الأنواع (TypeScript)
npm run lint

# تشغيل اختبارات المنطق والأمان
npm test

# بناء نسخة الإنتاج
npm run build

# تشغيل خادم الإنتاج
npm start
```

---

## النشر على Hostinger (Node.js Web App)

1. ارفع المشروع إلى المستودع واضبط متغيرات البيئة في Hostinger Panel.
2. اضبط أمر البناء (Build Command): `npm run build`
3. اضبط أمر التشغيل (Start Command): `npm start`
4. تأكد من توجيه الدومين `https://lawhammer.legal` إلى المنفذ المعيّن (`PORT`) مع شهادة SSL فعّالة.
