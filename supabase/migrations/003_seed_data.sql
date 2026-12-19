-- LAW HAMMER Legal Platform — Seed Data & Storage Buckets
-- Strictly verified team members, director, legal services, library categories, and CMS defaults.

-- Storage Buckets (Public media vs Private client documents)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('public-media', 'public-media', TRUE, 52428800, ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'application/pdf']),
  ('private-legal-documents', 'private-legal-documents', FALSE, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

-- Permissions Catalog
INSERT INTO public.permissions (code, name_ar, module, description) VALUES
  ('cms.manage', 'إدارة محتوى الموقع والإعدادات', 'CMS', 'Edit pages, sections, branding, and navigation'),
  ('media.manage', 'إدارة مكتبة الوسائط والفيديو', 'Media', 'Upload and manage images, videos, and files'),
  ('services.manage', 'إدارة الخدمات القانونية', 'Services', 'Create, update, reorder, and publish services'),
  ('bookings.view', 'عرض طلبات الحجز والاستشارات', 'Bookings', 'View client consultation and booking requests'),
  ('bookings.manage', 'تحديث حالة الطلبات وتعيين المحامين', 'Bookings', 'Update status, add internal notes, assign counsel'),
  ('team.manage', 'إدارة أعضاء الفريق', 'Team', 'Add/edit team members and biographies'),
  ('users.manage', 'إدارة حسابات المستخدمين والأدوار', 'Users', 'Create/disable accounts (non-superadmin only)'),
  ('editorial.create', 'إنشاء المقالات والأبحاث والتقارير', 'Editorial', 'Draft and submit legal content for review'),
  ('editorial.approve', 'اعتماد ونشر المحتوى القانوني', 'Editorial', 'Approve and publish team submissions'),
  ('library.manage', 'إدارة المكتبة القانونية الرقمية', 'Library', 'Manage laws, documents, and PDFs'),
  ('analytics.view', 'عرض تحليلات الزوار والتقارير', 'Analytics', 'Access visitor, click, device, and geo analytics'),
  ('audit.view', 'الاطلاع على سجل العمليات والتدقيق', 'Audit', 'View immutable security and activity audit logs')
ON CONFLICT (code) DO NOTHING;

-- Team Members (Director + 4 Core Counsel)
INSERT INTO public.team_members (slug, full_name, job_title, is_director, qualifications, specializations, bio, photo_url, display_order) VALUES
  (
    'abdulhameed-al-okaidi',
    'عبد الحميد خليل محمد العكيدي',
    'المدير العام والمحامي المسؤول',
    TRUE,
    '["بكالوريوس في القانون", "محامٍ مجاز لدى نقابة المحامين العراقيين"]'::jsonb,
    '["القانون المدني", "القانون الجزائي", "قانون الشركات"]'::jsonb,
    'يقود مكتب مطرقة القانون للمحاماة والاستشارات القانونية بخبرة مهنية راسخة في القضايا المدنية والجزائية وتأسيس الشركات وحوكمة أعمالها وتمثيلها أمام الجهات القضائية والحكومية في جمهورية العراق.',
    '/src/assets/images/director_abdulhameed_portrait_1797545820300.jpg',
    1
  ),
  (
    'mohammed-khalil-al-okaidi',
    'محمد خليل محمد العكيدي',
    'مستشار قانوني أول',
    FALSE,
    '["ماجستير قانون دولي"]'::jsonb,
    '["القانون الدولي", "العقود التجارية الدولية", "الامتثال القانوني"]'::jsonb,
    'متخصص في القانون الدولي وصياغة ومراجعة العقود التجارية والاتفاقيات الدولية وتقديم الاستشارات القانونية للشركات والمؤسسات.',
    '/src/assets/images/team_mohammed_portrait_1797545818058.jpg',
    2
  ),
  (
    'yasser-raad-al-mohammadawi',
    'ياسر رعد برع المحمداوي',
    'محامٍ متخصص في القانون الجزائي',
    FALSE,
    '["بكالوريوس في القانون"]'::jsonb,
    '["القانون الجزائي"]'::jsonb,
    'يختص بدراسة الملفات الجزائية ومتابعة الدعاوى والإجراءات التحقيقية والقضائية والتمثيل القانوني وفق الوكالات والتكليفات.',
    '/src/assets/images/team_yasser_portrait_1797545819174.jpg',
    3
  ),
  (
    'sajjad-kadhim-al-saadi',
    'سجاد كاظم جواد الساعدي',
    'محامٍ — القانون الجزائي والمدني',
    FALSE,
    '["بكالوريوس في القانون"]'::jsonb,
    '["القانون الجزائي", "القانون المدني"]'::jsonb,
    'يعمل على متابعة الدعاوى المدنية والجزائية والمطالبات المالية والنزاعات التعاقدية أمام المحاكم المختصة.',
    '/src/assets/images/team_sajjad_portrait_1797545818487.jpg',
    4
  ),
  (
    'ali-katea-al-kaabi',
    'علي كاطع جاعد الكعبي',
    'محامٍ — القانون المدني',
    FALSE,
    '["بكالوريوس في القانون"]'::jsonb,
    '["القانون المدني"]'::jsonb,
    'متخصص في القضايا المدنية والمطالبات والتعويضات وتنظيم الحقوق والالتزامات التعاقدية.',
    '/src/assets/images/team_ali_portrait_1797545819229.jpg',
    5
  )
ON CONFLICT (slug) DO NOTHING;

-- Library Categories (All 10 categories requested in Master Prompt §8)
INSERT INTO public.library_categories (slug, name_ar, display_order) VALUES
  ('iraqi-laws', 'القوانين العراقية', 1),
  ('legislation', 'التشريعات', 2),
  ('regulations', 'الأنظمة والتعليمات', 3),
  ('judicial-decisions', 'القرارات القضائية المنشورة', 4),
  ('legal-research', 'البحوث القانونية', 5),
  ('academic-studies', 'الدراسات الأكاديمية', 6),
  ('books-references', 'الكتب والمراجع', 7),
  ('contracts-templates', 'العقود والنماذج القانونية', 8),
  ('legal-reports', 'التقارير القانونية', 9),
  ('specialized-articles', 'المقالات المتخصصة', 10)
ON CONFLICT (slug) DO NOTHING;
