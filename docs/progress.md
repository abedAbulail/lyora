# سجل التنفيذ

## 2026-12-14 — Complete restaurant loyalty management

Implemented full restaurant registration with verified-email provisioning, contact/branding/images, earning rules, and initial rewards; an Arabic/English owner/employee workspace; scoped staff profiles and granular permissions; normalized customer search/registration; replay-safe credits, purchase calculations, confirmed deductions and reward redemption; editable/soft-deleted rewards; branded customer cards and camera QR scanning; actual dashboard totals; settings/password management; and readable audited activity/history. Existing authentication, RLS, subscriptions, immutable ledger, and admin functionality were reused.

Applied migration `0009_restaurant_workspace.sql` to local PostgreSQL. It adds branding/rules/timezones, pending sanitized registration metadata, local employee profiles/permissions, reward images/status, scoped functions, verification provisioning, permission checks around the legacy ledger, indexes, and audit triggers. See [restaurant-workspace.md](restaurant-workspace.md) for all files, API contracts, rules, and deployment requirements.

Final validation: **60 automated tests passed**, including all earlier admin/authentication/RLS tests and new restaurant integration tests. **Both complete Edge browser workflows passed together**: admin regression (including 18 exports) and restaurant registration/email verification, owner/staff login, permission checks, customers, purchase earnings, confirmation/cancellation, simultaneous PostgreSQL deductions, request replay, rewards, branding/rules, Arabic RTL, desktop/tablet/mobile, real QR decoding from a continuous test video stream, camera-denial fallback, stamps, employee deactivation, and logout. ESLint, generated route types/TypeScript, isolated production build, and runtime database/RLS checks passed. New dependencies installed with zero known vulnerabilities.

Deployment still needs the existing HTTPS/auth/SMTP/database configuration and an active restaurant subscription. Physical device camera permission/hardware should be checked on the deployed device; automated camera-stream decoding and denial handling are verified. QA restaurants are archived after browser testing, preserving immutable ledger/audit history.

## 2026-12-14 — Complete administration dashboard

Added the `/admin` workspace, dedicated login, server/database RBAC, business and account controls, employee inspection, billing cycles and payment receipts, audit/history views, actual-data charts, filtered reports in CSV/XLSX/PDF, responsive navigation, and password settings. Existing Better Auth, RLS, restaurant APIs, and owner provisioning were reused. Administration navigation now opens `/admin`; `/platform` is retained.

Database migrations `0007_admin_dashboard.sql` and `0008_admin_security_audit.sql` add the payment/activity ledger, billing metadata, retained business deletion, restricted admin functions, and sanitized security/export auditing. They were applied to the local PostgreSQL 18 database. Details and API contracts are in [admin.md](admin.md).

Validation: 52 unit/database/authentication tests pass; the Edge browser end-to-end workflow passes, including actual admin login, unauthorized/regular-account denial, business create/edit/status/delete confirmations, subscription and payment forms, live SQL comparisons for totals/MRR, all 18 export combinations, search/filters/sorting/pagination, desktop/mobile layouts, and logout. ESLint, TypeScript, production build, and runtime database/RLS verification pass. Dependency installation audit reports zero known vulnerabilities. Browser artifacts are in `.local/playwright-report`.

Payments are recorded manually because no payment provider existed. Production still needs deployment credentials, HTTPS/SMTP, migrations, and a verified administrator provisioned through the existing access workflow. Test financial/audit fixtures remain in the development database after permanent closure, preserving the same retention guarantees as ordinary businesses. CSV/XLSX exports are limited to 50,000 rows, PDF to 5,000, and charts to 366 days.

## 12 ديسمبر 2026 — لوحات الأدوار والمطاعم والولاء والاشتراك الاختباري

### المنفذ

- أُنشئت مساحة عمل عربية متجاوبة للمستخدم العادي وصاحب المطعم ومدير المنصة، مع بروفايل فعلي قابل لتعديل الاسم، وحسابات وعدادات من DB.
- جُهز حساب المدير الذي حدده المستخدم في .env وشُغلت أداة seed:admin؛ لا كلمة مرور في المصدر أو التوثيق ولا تسجيل دخول مبني على تطابق البريد فقط. bootstrap محلي ويرفض الإنتاج وقاعدة بعيدة، ويستعمل hashing المكتبة.
- لوحة /platform تعرض المطاعم ومالكيها وحالات الاشتراك والحسابات والإحصاءات، وتنشئ حساب صاحب مطعم ومطعمه ذريًا، وتفعّل أو توقف المطاعم والحسابات. حساب المدير محمي من التعطيل الذاتي، وتعطيل المستخدم يلغي جلساته.
- التسجيل يدعم حسابًا شخصيًا أو صاحب مطعم، ثم /onboarding لإنشاء المطعم واختيار نقاط أو أختام. أضيف دليل /restaurants وانضمام المستخدم نفسه لبرنامج مطعم مفعل.
- لوحة المطعم تدير البيانات والعملاء والمكافآت ومنح الرصيد والاستبدال والسجل، وصفحة العميل تعرض رصيده ومكافآته وعملياته فقط. التكاليف من الخادم، والحساب يقفل قبل تقييم الرصيد، والطلبات المكررة لا تضاعف الرصيد.
- الاشتراك اختباري واضح لمدة 30 يومًا، بزر من المالك أو المدير وبعلم خادم لا يعمل في الإنتاج. إعادة التفعيل أثناء سريانه لا تمدد المدة أو تكرر الحدث. لا بوابة دفع أو Wallet حسب طلب المستخدم.
- أضيفت migrations 0004 و0005 و0006 للمطاعم والاشتراكات والوظائف المحمية وحالة المستخدم والتدقيق بهوية المنفذ؛ طبقت على قاعدة التطوير. DML المباشر للأعمال ما زال محجوبًا عن حساب التطبيق، وتنفذ الكتابة عبر وظائف محددة الصلاحيات.
- أضيف مسار بناء ومراجعة معزول LYORA_ISOLATED_BUILD وtsconfig.review.json لتجنب العبث بخادم التطوير الجاري. حُدث دليل [المطاعم والأدوار](restaurants.md) وبقية التوثيق.

### التحقق

- نجح بناء الإنتاج في .local/next-review، ونجح lint وفحص TypeScript، و44 اختبارًا للمصادقة والصلاحيات والمخطط والاشتراك والولاء.
- نجح اختبار HTTP كامل على نسخة Next.js منفصلة وقاعدة PostgreSQL مؤقتة: دخول المدير، إنشاء صاحب مطعم ومطعم، التفعيل المتكرر دون تمديد، تسجيل مستخدم وتأكيد بريده، الانضمام والنقاط والاستبدال، الإنشاء الذاتي ومطعم الأختام وإضافتها واستبدالها، تحديث البروفايل، منع متجر آخر، تعليق المطعم، وتعطيل الحساب وإبطال جلساته وحماية المدير.
- أُرسل استبدالان متزامنان إلى PostgreSQL الحقيقي برصيد يكفي واحدًا: أعاد أحدهما 200 والآخر 400، وظل الرصيد صحيحًا. تكرار طلب منح بنفس المفتاح لم يضاعف الرصيد.
- روجعت لقطات مدير ومطعم وبروفايل عميل بعرض 390 و1440؛ لم يظهر تمرير أفقي للصفحة أو صفحة خطأ. الصور في .local/verification.
- أوقف خادم الاختبار وحذفت قاعدته المؤقتة ورسائله، دون ملء قاعدة المستخدم بمتاجر أو هويات وهمية. حساب المدير المطلوب وقاعدة التطوير وخادم المستخدم بقوا متاحين. لم تُرسل رسائل فعلية أو تنفذ دفعات.

الحدود: لا QR أو موظفين بواجهة مستقلة أو دفع فعلي أو Wallet أو استضافة وSMTP ونسخ احتياطي مفعلة. القوائم محدودة بأحدث السجلات بحسب restaurants.md، والاشتراك تجربة وليس منتج فوترة مكتملًا.

## 12 ديسمبر 2026 — إصلاح خدمة الحسابات غير المتاحة

أكد سجل المستخدم أن POST التسجيل يرجع 503. فُحصت متغيرات البيئة دون طباعة أسرار: أصل الحسابات ووجود السر ووضع preview صحيحة، لكن منفذ PostgreSQL المحلي 5432 لا يستقبل اتصالًا. تنبيه hydration في السجل يخص خاصية location مضافة إلى body، وهو منفصل عن فشل التسجيل.

أضيفت أداة db:local المبنية على embedded-postgres 18.7.0-beta.19 لتشغيل PostgreSQL 18.7 الحقيقي داخل .local/postgres18 دون Docker أو خدمة نظام. تتصل من loopback فقط، وتستخدم حساب المالك للتهيئة والترحيل وحسابًا محدودًا للتطبيق. البيانات محفوظة؛ لا تهيئة متكررة ولا حذف تلقائي. أضيف db:local:stop للإيقاف السليم، ووثقت طريقة التشغيل والخلاف بين تخزين Docker والتخزين المحلي.

شُغل الخادم وطُبقت migrations الثلاث فعليًا. نجح db:check بحساب التطبيق، وعاد /api/auth/get-session بالاستجابة 200 null دون جلسة. نجح اختبار حقيقي عبر خادم Next.js الجاري على 3000: تسجيل حساب مؤقت، تأكيد البريد من المعاينة المحلية، الدخول، قراءة الهوية وdashboard، منع الوصول إلى platform ومتجر غير مصرح به، ثم الخروج ورفض إعادة استعمال الجلسة. حذفت هوية الاختبار وحساب مصادقتها وجلساتها ورسالتها المحلية فقط. قاعدة التطوير وخادم المستخدم بقيا شغالين.

نجح تكرار db:local دون إعادة التهيئة (Schema is up to date)، ونجح db:check مرة ثانية. نجحت الاختبارات الـ33 وlint وفحص TypeScript بعد إضافة الأداة. لم يُعد بناء الإنتاج بالتزامن مع خادم التطوير الذي يشغله المستخدم، إذ لا توجد تعديلات على صفحات التطبيق في هذا الإصلاح. لا يزال SMTP وHTTPS والنشر غير مهيأة، لكن الدخول المحلي جرى اختباره على PostgreSQL مستقل فعليًا.

## 12 ديسمبر 2026 — المرحلة الثانية، الحسابات والصلاحيات

### التغييرات المنفذة

- اختار المستخدم الإيميل وكلمة المرور. دُمجت Better Auth 1.7.30 ذاتيًا على PostgreSQL مع تأكيد البريد والدخول والخروج والاستعادة وإبطال الجلسات وتحديد المحاولات.
- أضيفت migrations 0002 و0003 دون تعديل 0001: اكتشاف وصول المستخدم، وجداول الهوية والجلسات والحسابات والتحقق وتحديد المحاولات والتدقيق، وربط الهوية بدور user فقط.
- أضيفت مصفوفة أدوار والتحقق من الحساب والعضوية والمتجر ومنع تصعيد الموظف أو تجاوز مدير المنصة لعزل المتاجر. تقرأ المسارات هوية الجلسة بدل معرف مستخدم أو دور يرسله العميل.
- أضيفت نماذج عربية للتسجيل والدخول وتأكيد البريد والاستعادة، ومساحات محمية للمستخدم والمتجر والعميل ومدير المنصة، وقراءات API محدودة للهوية والمتجر والملف الخاص.
- أضيف setup:local لتوليد سر في .env دون طباعة أو استبدال إعدادات قائمة، وأداة access:grant إدارية تشترط حسابًا مؤكدًا وتدقق كل منح أو سحب وصول في معاملة.
- أضيف بريد SMTP قابل للتهيئة ومعاينة محلية خاصة لا ترسل فعليًا، وReferrer-Policy=no-referrer وX-Content-Type-Options=nosniff. مُنعت إعدادات preview وHTTP في الإنتاج.
- حُدث README والبنية والبيانات والقرارات والتشغيل وحدود الوحدات. دليل المرحلة في [الحسابات والصلاحيات](authentication.md).

### نتائج التحقق الفعلية

| الفحص | النتيجة |
| --- | --- |
| npm.cmd run check | نجح: lint وتوليد أنواع المسارات وفحص TypeScript و33 اختبارًا وبناء الإنتاج |
| بعد تحسين رابط طلب استعادة جديد واستثناء .local من lint | أعيد lint والبناء، وكلاهما نجح |
| اختبارات الصلاحيات | مالك وموظف وعميل، منع متجر آخر، حساب معطل وعضوية ملغاة ومتجر معلق، وعدم تجاوز مدير المنصة |
| اختبارات handlers الفعلية للمصادقة | تأكيد البريد، hash كلمة المرور، كلمة خاطئة، جلسة صحيحة ومزورة ومنتهية، الخروج وإبطال cookie قديم، Origin مخالف، تحديد المحاولات، الاستعادة وإبطال الجلسات ومنع إعادة استعمال الرمز |
| اختبارات الإدارة | رفض حساب غير مؤكد، ومنح وسحب وصول مع سجل تدقيق ورفض تعديل الأدوار من حساب التشغيل |
| HTTP على Next.js بعد البناء | 14 حالة نجحت: الصفحة والنماذج العامة وhealth تعيد 200؛ dashboard وplatform والمتجر تحول الزائر إلى login؛ APIs الهوية والمتجر والملف الخاص تعيد 401 دون جلسة؛ طلب المصادقة يعيد 503 عند رفض إعدادات الإنتاج المحلية غير المكتملة |
| فحص مرئي بمتصفح Chrome مع ملف تعريف مستقل | صفحة الدخول بعرض 390 وscrollWidth=390، والتسجيل بعرض 1440 وscrollWidth=1440؛ لا قص أفقي، وصور المراجعة محفوظة تحت .local/verification |
| روابط Markdown المحلية | جميعها تشير إلى ملفات موجودة |
| npm audit أثناء التثبيت | لم تسجل ثغرات في 391 حزمة مثبتة |
| npm.cmd run db:check | فشل الاتصال المحلي؛ لا يوجد PostgreSQL مستقل يستمع على 5432 |

اختبارات المصادقة استخدمت PostgreSQL مضمّنًا بدور lyora_app والمهاجرات الحقيقية، مع التقاط البريد في الذاكرة دون إرسال. الرسالة العامة Authentication operation failed التي تظهر أثناء الاختبار متوقعة عند فحص Origin غير مسموح. لم تُطبع أسرار أو رموز استعادة.

راجعت AGENTS.md الذي أنشأه Next.js بعد التأسيس، وقرأت أدلة المصادقة وRoute Handlers وcookies من حزمة Next.js المثبتة قبل كتابة الكود. استُخدمت صلاحية خارج العزل لتنزيل الحزم وتشغيل tsx وفحص Chrome؛ ملف تعريف المتصفح جديد داخل المشروع، ولا يمس ملف المستخدم الحقيقي. أُوقف خادم HTTP ومتصفح الفحص بعد التحقق. لم تُنشأ حسابات فعلية أو أدوار إدارية أو عضويات خارج بيانات الاختبار.

### القيود والخطوة التالية

Docker Engine غير متاح، وتأكد ذلك خارج العزل أيضًا؛ Docker Desktop غير موجود في مسار التثبيت المعتاد، ولا توجد قاعدة على المنفذ المحلي. لذلك لم تُطبق migrations على خادم PostgreSQL مستقل ولم يُنفذ دخول كامل عبر Next.js متصل بقاعدة مستقلة. لم يجهز SMTP أو HTTPS، ولم تُرسل رسائل فعلية أو يُنشر التطبيق. حساب التشغيل لا يكتب بيانات الأعمال.

لتجربة الدخول محليًا يلزم تشغيل PostgreSQL وdb:migrate وdb:check ثم npm.cmd run dev، وتأكيد البريد من ملف المعاينة. قبل النشر يلزم smoke فعلي على PostgreSQL مستقل وSMTP وHTTPS ومصدر عنوان العميل الموثوق. الخطوة الوظيفية التالية: إنشاء المتجر وإدارة الفريق والعملاء، ثم أول تدفق ولاء ذري.

## 12 ديسمبر 2026 — تأسيس المشروع

### نقطة البداية

وجدت وثيقة مهام Word وسكربت PowerShell لإنشائها فقط. راجعت المتطلبات التي تحدد Next.js وPostgreSQL وفصل بيانات المتاجر. أبقيت الملفين الأصليين كما هما. لا يوجد AGENTS.md منطبق في مسار المشروع. المجلد ضمن مستودع أب يشمل مشاريع أخرى؛ لم يُعدّل شيء خارج lyora.

### التغييرات

- أُنشئ هيكل التطبيق ووحداته الأساسية وصفحة عربية متجاوبة وGET /api/health.
- أُضيفت إعدادات TypeScript وESLint والبيئة النموذجية وتجاهل الأسرار وملفات البناء.
- أُضيف مخطط PostgreSQL للمتاجر والعضويات والعملاء والبرامج والمكافآت والحسابات والسجل، مع RLS ومفاتيح مركبة وقيود عدم تكرار السجل وعدم تعديل صفوفه.
- أُعد اتصال خادم مؤجل ومعاملة نطاق متجر، وبرنامج migrations بمعاملات وقفل وبصمات الملفات، وفحص اتصال محدود الدور.
- أُعد Docker Compose لقاعدة محلية ودور تشغيل منفصل.
- وُثّق النطاق والبنية والبيانات والتشغيل والقرارات وحدود كل وحدة. التوثيق جزء من كل تغيير لاحق.

### التحقق

| الفحص | النتيجة الفعلية |
| --- | --- |
| `npm.cmd run check` | نجح كاملًا: lint ثم توليد أنواع المسارات وفحص TypeScript ثم الاختبارات ثم بناء الإنتاج |
| اختبارات PostgreSQL والبيئة | 16 اختبارًا ناجحًا، دون فشل أو تخطٍ؛ migrations الفعلية طُبقت على PGlite مع أدوار محدودة لاختبار RLS |
| فحص HTTP بعد `npm.cmd start -- --hostname 127.0.0.1 --port 3107` | الصفحة أعادت 200 وبها lang=ar وdir=rtl؛ /api/health أعاد 200 وstatus=ok وCache-Control=no-store؛ مسار غير موجود أعاد 404 |
| `docker compose config --quiet` | خرج برمز 0، مع تنبيه منع قراءة إعداد Docker العام ضمن العزل؛ هذا فحص تركيب فقط |
| روابط التوثيق المحلية | جميع الروابط تشير إلى ملفات موجودة |
| تدقيق npm أثناء تثبيت الاعتماديات | لم يسجل ثغرات في الاعتماديات المثبتة؛ لا يمثل ضمانًا أمنيًا مستقبليًا |
| اتصال بخادم PostgreSQL مستقل | لم ينفذ؛ Docker Engine غير شغال ولا يوجد DATABASE_URL حقيقي مُعد |

أُوقف خادم فحص HTTP بعد التحقق. لتشغيل الواجهة استخدم `npm.cmd run dev` من جذر المشروع.

الإصدارات المثبتة: Node.js 24.19.0 في البيئة، Next.js 16.5.1 وReact 19.3.1 وTypeScript 6.0.3 وpg 8.23.1 وPGlite 0.6.3. التفاصيل الدقيقة لكل الاعتماديات في package-lock.json.

لاحظت حدود بيئة العمل التالية وعالجتها دون تغيير إعدادات الجهاز: استخدمت npm.cmd بدل npm.ps1 المحظور؛ نزّلت الاعتماديات بصلاحية اتصال خارج العزل؛ وشُغّلت الاختبارات والتحقق الكامل خارج العزل لأن tsx يستعلم عن معلومات مستخدم Windows المحجوبة داخله. اختبارات البيانات بقيت في الذاكرة ولم تتصل بقاعدة خارجية. ظهر تعارض TypeScript 7 مع أدوات Next.js فاستُخدم TypeScript 6 المتوافق دون تجاهل peer dependencies. تنبيه انتهاء دعم ESLint 9 موثق في decisions.md؛ إضافات إعداد Next.js الحالي لا تعلن دعم ESLint 10 بعد.

### القيود والخطوة التالية

Docker Engine غير متاح في البيئة وقت الفحص الأولي، ولا يوجد اتصال PostgreSQL مستقل مُعد. لا يوجد نشر أو خدمات مدفوعة أو حسابات خارجية أُنشئت. ميزات الحسابات والولاء وQR والدفع والمحافظ والنسخ الاحتياطي لم تنفذ؛ هذا إصدار تأسيس.

الخطوة التالية: حسم طريقة دخول المستخدمين ومزود الهوية، ثم تنفيذ الجلسات والعضويات والصلاحيات واختبارات الوصول، قبل فتح أي نقطة وصول أعمال أو منح حساب التشغيل الكتابة.

## Customer portal — December 15, 2026

Implemented `/customer`, store-specific phone verification, and compatibility with existing `/cards/{storeId}` links. The mobile Arabic/English portal reads the existing loyalty ledger for points/stamps, lifetime earnings, progress, rewards, redemption status, and paginated employee-attributed history. It refreshes every three seconds while visible and on focus.

Employee first purchases enroll/reuse customers by phone and award units atomically. Random QR identifiers resolve through staff/store authorization and work with the existing camera scanner. Customer sessions are store-scoped and hashed; OTPs are single-use, expire after five minutes, and have issuance/attempt limits. QR identifiers are excluded from future audit snapshots.

Validation: lint, type checking, all 65 integration/regression tests, production build, the customer browser flow, and the existing restaurant browser flow (including actual camera QR decoding). Local migrations 0010 and 0011 were applied. Mobile points/stamps and desktop screenshots are available in `.local/customer-*.png`.

Production SMS still requires the HTTPS webhook and credentials described in [customer-portal.md](customer-portal.md). Local browser validation used explicit development-only SMS preview. Existing phone records must include country codes; ambiguous historical duplicates require operator resolution. No external SMS service was provisioned or production deployment performed.

### Temporary direct phone login

Customer login now opens directly at `/resturant/customer`, with optional `storeId` preselection. Phone submission creates the existing store-scoped session immediately and generates no verification code or SMS request. `CUSTOMER_LOGIN_MODE=phone` is the current default; `verified` restores the retained SMS flow. Unauthenticated card visits and logout return to the canonical login page. Migration 0012 was applied locally.

Validation: lint, typecheck, all 66 regression tests, production build, and the customer browser test passed. The browser test confirms no login-code records are created and verifies direct login, store isolation, live employee updates, redemption, and logout.

### Restaurant-specific customer identity and URL

The canonical customer entry is now `/{restaurant-slug}/customer`, derived from the registered name and stable after display-name edits. Arabic names, duplicate names, and reserved route names are handled. A valid session opens the card directly; otherwise the same restaurant URL shows phone login. Directory/staff links use it and old entry URLs redirect.

Migration 0013 adds database-enforced normalized phone uniqueness for active profiles per restaurant and routes legacy customer enrollment through the current deduplicating function, resolving audit BUG-01. Only empty unlinked duplicates are archived; any duplicate with ledger history or a linked identity aborts the migration safely for reconciliation. Local migration succeeded without modifying ledger entries.

Validation: 72 regression tests, all three browser workflows, lint/types/build passed. The extended customer browser flow additionally passed on an Arabic restaurant slug after correcting URI decoding; it verifies persistent sessions, legacy redirects, no store selector on a restaurant's login, same-phone independent restaurant cards, and logout on the same URL. Details: qa-followup-customer-identity-ar.md.

### Easier restaurant-only registration

Registration now uses four visible steps: owner account, restaurant details (optional logo/colors), loyalty rules, and first rewards. Back/Next preserve values and uploads, validation applies to the current step, and mobile/Arabic layouts are supported. `/register` redirects directly to the restaurant wizard; the personal-account choice and public personal signup are removed.

Email confirmation is currently disabled for restaurant signup. Migration 0014 introduces server-controlled `restaurant_ready` eligibility without falsely setting `email_verified`, provisions the restaurant transactionally at signup, and completes previously pending restaurant registrations. Successful signup issues a login session and opens the dashboard immediately, without generating or sending a verification email. Disabled-account checks, role isolation, rate limits and password recovery remain active.

Validation: all 78 regression tests passed, including six direct-registration API/database cases. The admin, customer and updated restaurant browser flows passed; an additional Arabic mobile wizard test passed (validation, step isolation, back/forward persistence and responsive layout). Lint, type checking and production compilation succeeded. Local migration 0014 was applied.

### Landing page brand redesign only

Redesigned `/` using the requested royal purple (#4A0086), deep purple (#2A0053), yellow (#F4B400), and light (#F8F7F5) palette. Added an original landing-page wordmark treatment, interactive illustrative points/stamps card with a working customer-directory QR, feature overview, onboarding explanation, customer entry, FAQ, and registration CTAs. Arabic/English and mobile navigation are supported. Plus Jakarta Sans and Noto Sans Arabic are self-hosted and scoped to this page; the new font license is included.

The user narrowed the request to the landing page. Shared styles/layouts/components, authentication, registration, dashboards, customer portal, APIs and database schemas were not changed. Styles are isolated in landing.module.css. Browser verification covered both languages at 390, 768 and 1440 pixels, preview toggles, FAQ, language switching, mobile navigation and registration/customer links, with no JavaScript exceptions or page overflow. Registration retained its original font and background in a separate style-isolation check. Lint, type checking and production build passed. Visual artifacts: .local/landing-review/.

### Reference-inspired landing page and animated restaurant journey

Updated only the homepage presentation to follow the supplied reference: a full-width purple hero, subtle skyline and orbit details, floating loyalty-card entrance, section movement, and interactive rewards/team/activity previews. Replaced the original onboarding list with six island steps: register, create rewards, add employees, share the restaurant link, award/redeem loyalty credit, and review activity. A yellow arrow follows a curved route through the steps, mirrored for Arabic. The mobile layout uses a vertical route. Animation pauses outside the section, supports pause/resume, and respects reduced-motion preferences.

Validation: Arabic and English browser checks at 320, 390, 768, 1024, 1110, and 1440 pixels passed for overflow, island content, and animation controls. All three workspace preview buttons, points/stamps toggles, FAQ, language switching, registration CTA, and mobile customer navigation passed. Reduced-motion settings stopped the arrow and disabled entrance animations. No browser exceptions; registration retained its original styling. Lint, type checking, and production build passed. Browser artifacts and local check results are in .local/landing-review/. Other application pages, APIs, and database logic were not modified.

Follow-up: removed the decorative platforms beneath the journey cards. Slowed the arrow's full cycle from 20 to 40 seconds and added eased acceleration/deceleration on each leg, with a 1.2-second stop at each card. Browser timeline sampling verified all six stops and slower departure/arrival speeds in both languages on desktop and mobile. The 12-viewport motion checks, lint, type checking, and production build passed again.

Brand-reference follow-up: unified homepage surfaces, gradients, borders, muted text, and SVG route accents around the supplied #4A0086, #F4B400, #F8F7F5, and #2A0053 swatches. Derived tints use CSS color-mix rather than unrelated color constants. Six Arabic/English browser layouts and interactions, lint, and type checking passed. The supplied logo source was subsequently provided as public/image.png. An enhanced transparent version is saved as public/lyora-logo.png and replaces the old monogram/text treatment in the landing header, footer, and card preview. The original source is retained. Alpha transparency, mobile/desktop loading, layout isolation, lint, TypeScript, and production build were verified. The edit prompt and asset details are in landing-logo.md.

Responsive journey follow-up: replaced the stretched alternating layout at widths up to 1200px with a single-column timeline, readable 12–13px body text, wider cards, and a dedicated route gutter. Cards grow naturally with their content. ResizeObserver measures the card centers and rebuilds the SVG route and stop fractions, keeping the arrow round and aligned through text wrapping and viewport changes. The desktop layout, eased 40-second journey, stops, loop fade, pause controls, and reduced-motion behavior remain supported. Verified 24 Arabic/English viewport combinations from 320px through 1440px, all six stop positions, card bounds, spacing, and arrow proportions; an enlarged-text check also passed. Local review artifacts are in .local/landing-review/.

Scroll-animation follow-up: added layered hero movement, a gentle card tilt/lift, background parallax, reversible text fade, staggered text entrance, and CTA hover lift. Added one-time scroll fade/slide reveals for section headings, features, workspace preview, journey cards, customer entry, FAQ, and final CTA. A passive scroll listener batches hero updates through requestAnimationFrame; IntersectionObserver handles reveals. Reveals use independent translation to preserve existing card positioning and the measured journey route. Reduced-motion preferences disable effects, including when changed while the page is open. Keyboard focus reveals pending content immediately, and content is visible without JavaScript.

Validation: six Arabic/English viewport checks verified scroll progress, reversible hero fade, section reveals, overflow, and runtime reduced-motion switching with no browser exceptions. Existing preview, FAQ, language, registration, and mobile-navigation interactions and style isolation passed. Lint, TypeScript, and production build passed. Local artifacts: .local/landing-review/scroll-motion-results.json and scroll screenshots.

Animated loyalty preview: the hero now starts with an empty stamp card and adds ten stamps individually, or counts points from zero to 100 when points mode is selected. After reaching the target, the progress fades away and reveals an illustrated gift, a brief confetti effect, and “مبروك! ربحت معنا هدية” (with an English version). Each mode starts its own demonstration, and a Replay button restarts it. The finite sequence starts when the card enters view, pauses offscreen or in a hidden tab, and shows a static reward for reduced-motion preferences. The preview remains illustrative and does not award real loyalty credit. Its reserved stage height avoids layout jumps.

Validation: four Arabic/English desktop/mobile browser cases verified intermediate stamp/point values, ten completed stamps/100 points, hidden progress, gift message, Replay, fixed card height, and reduced-motion behavior without browser exceptions. Lint, TypeScript, and production build passed. Local artifacts: .local/landing-review/loyalty-demo-results.json and stamp-gift screenshots.

Hero sizing fix: reserve the Replay button's layout space before completion, overlap both reward-note messages in a shared grid cell that accounts for their maximum wrapped height, and reserve two lines for the changing balance caption. This prevents the surrounding product stage and hero from growing when the reward appears. Browser frame sampling across 16 combinations (Arabic/English, stamps/points, and 320/390/768/1440px) measured zero height change for the hero, card, product stage, and reward note throughout the sequence. Lint and TypeScript passed. Results: .local/landing-review/hero-size-results.json.

Restaurant settings customer link: added a bilingual “Customer sign-in link” card above branding settings. It displays the full canonical restaurant-specific URL from the configured application origin and registered slug, with Copy link and Open customer page actions. Clipboard failures select the link and show manual-copy guidance. Four desktop/mobile Arabic/English browser cases verified encoded Arabic slugs, clipboard contents, the correct restaurant's phone sign-in page, and no overflow; manual-copy fallback also passed. Temporary local test restaurants were archived after verification. Lint, TypeScript, and production build passed. Screenshots: .local/landing-review/settings-customer-link-*.png.

Landing background update: changed the homepage-scoped light color from #F8F7F5 to the requested #EFDEFF, including surfaces and derived tints that share that color. Verified the landing CSS token and homepage HTTP response. No known limitations for this color-only change.

Application theme rollout: extended the landing identity to administration, restaurant workspaces, customer pages, account pages, registration, and sign-in. Added shared purple/lavender/yellow tokens and dashboard styling, self-hosted app-wide Arabic/Latin fonts, and the real Lyora logo. Dashboards use purple sidebars, lavender active navigation, rounded cards, coordinated tables/forms/charts, and responsive layouts inspired by the supplied reference. Admin registration/growth charts now appear before summary cards. Restaurant-specific customer card branding and meaningful status colors remain supported. See docs/design-system.md.

Validation: lint, type checking, and production build passed. Browser review covered 32 desktop/mobile layouts across Arabic/English restaurant dashboards, customers/settings, administration overview/businesses/settings, account dashboard, landing, registration, sign-in, password recovery, and customer directory: no horizontal page overflow or JavaScript exceptions. Registration Next/Back preserved entered values; final admin chart order and desktop/mobile layouts passed. Review screenshots and results are in .local/theme-review/. Temporary review restaurants were archived. No known presentation blockers; backend behavior was not changed.

Restaurant sign-in card: centered the logo, title, language switch, and login form inside one compact card. Email, password, and the full-width sign-in button use separate rows at every viewport. Styles are scoped to the restaurant sign-in page. Verified Arabic/English at 390px and 1440px: stacked fields, equal input/button widths, and no horizontal overflow. Screenshots: .local/theme-review/signin-card-*.png. Authentication behavior is unchanged.

Restaurant dashboard readability: replaced ten summary tiles with four key summary cards, a vertical bar chart for today's added/redeemed/deducted loyalty units, and an employee-status doughnut with exact counts and percentages. Every original metric remains available. Charts use existing authorized statistics, labeled values, proportional geometry, readable axes, accessible descriptions, and explicit empty states. Removed decorative yellow lines from summary cards throughout the app. Verified eight Arabic/English desktop/mobile layouts with empty and populated data, including bar heights, employee proportions, absence of card accents, no overflow, and no JavaScript exceptions. Lint, type checking, and production build passed. Local review fixtures were archived. Screenshots: .local/theme-review/charts-*.png.

Restaurant dashboard cleanup: removed the customer search/QR card and purchase-by-phone form from the dashboard overview, as requested. Summary cards, charts, and activity remain. Customer search stays on the customers page. Type checking and the route's lint check passed.

Modern employee management: split the page into account creation and team roster cards. Added an account-details group, permission tiles with concise explanations, clearer fields, team avatars, status badges, expandable editing rows, and a designed empty state. Desktop uses two columns; mobile stacks the cards and permission controls. Existing create/edit requests, required customer permission, read-only login email, and status controls remain functional. Browser validation passed eight Arabic/English desktop/mobile layouts with empty and populated teams, employee creation, saved permission selection, read-only email, status editing, no overflow, and no JavaScript exceptions. Lint, type checking, and production build passed. Review restaurant archived. Screenshots: .local/theme-review/employees-*.png.

Modern customer management: redesigned Customers & Loyalty with a customer directory and compact registration card, a grouped search/QR toolbar, avatar rows, highlighted balances, and clear detail links. Mobile displays individual customer cards with labeled phone and balance values. Full customer IDs remain available on the detail page; list rows show a short ID with the full value as a tooltip. Added an empty-search state. Verified eight Arabic/English desktop/mobile layouts with empty and populated data, no overflow or JavaScript exceptions, customer registration, phone search, no results, clear filters, and detail navigation. Lint, type checking, and production build passed. Local review restaurant archived. Screenshots: .local/theme-review/customers-*.png.

Restaurant topbar redesign: replaced the flat header with a rounded surface, workspace/section hierarchy, dashboard icon, bordered globe language switch, restaurant initial avatar, name, and role. Header controls wrap into a second row on mobile. Applied across restaurant workspace pages. Verified eight Arabic/English desktop/mobile layouts across dashboard and customers, correct section names, restaurant identity, working language switching, no overflow, and no JavaScript exceptions. Type checking and lint passed. Review restaurant archived. Screenshots: .local/theme-review/topbar-*.png.

Restaurant sidebar toggle: converted the topbar icon into an accessible button that opens/closes the sidebar. Added a small client frame around server-rendered sidebar and page content. Closing removes navigation from view and keyboard navigation and expands the desktop content into the available width; the button remains available to reopen it. Verified pointer and Enter/Space activation, aria-expanded/aria-controls, retained unsaved settings values, and no overflow or JavaScript exceptions in four Arabic/English desktop/mobile layouts. Lint and type checking passed. Review restaurant archived. Screenshots: .local/theme-review/sidebar-closed-*.png.

Settings redesign and working restaurant themes: grouped identity, appearance, and loyalty rules into separate cards with a live dashboard/customer-card color preview, native swatches, editable validated hex fields, and a separate link/security column. Added store-scoped theme generation for every restaurant section, topbar/sidebar, actions, tables, charts, customer sign-in, and customer profile tabs. Derived text/link/button colors support readable light/dark themes; customer polling updates frame colors when branding changes. Other restaurants and platform pages retain isolated themes. Added and locally applied 0015_public_store_branding.sql to expose the two saved public colors through the existing restricted lookup. Existing balances, permissions, and loyalty rules are unchanged.

Validation: 81 automated tests passed, including public-branding visibility and invalid/light/dark/identical-color contrast cases. Type checking, targeted lint, and production build passed. Browser review covered saving and reloading colors, 24 Arabic/English restaurant layouts, 12 customer profile tab layouts, customer sign-in, live profile color refresh, dark appearance, cross-store isolation, no horizontal overflow, and no JavaScript exceptions. Review fixtures were archived. Screenshots: .local/theme-review/branding-*.png.

Text color and customer restaurant branding: added a Text color swatch/hex setting with live preview and persisted it as nullable stores.text_color. Saved choices control headings, content, labels, and links in restaurant workspaces and customer pages; action foregrounds retain independent contrast. Existing restaurants retain automatic text until an owner saves a choice, and older settings callers cannot erase an existing saved color. Migration 0016_restaurant_text_color_and_logo.sql updates owner configuration, public branding metadata, and authenticated customer-card data; applied locally.

Customer headers now show the uploaded restaurant logo on both sign-in and profile pages, with the restaurant name as the no-logo fallback. Removed platform logo/wordmark treatments from customer headers, card labels, and footers. Profile polling updates saved text colors, restaurant name, and logo. Directory queries omit image payloads. Validation: 83 automated tests, targeted lint, type checking, and production build passed. Browser review passed eight restaurant layouts and eight customer sign-in/profile layouts in Arabic/English at desktop/mobile widths, exact text-color rendering, uploaded-logo display, no platform logo, live text/logo updates, name fallback, no overflow, and no JavaScript exceptions. Temporary review restaurant archived. Artifacts: .local/theme-review/text-color-settings-*.png and restaurant-logo-*.png.

Customer sign-in design: removed the decorative star icon completely. Rebuilt the card hierarchy with a centered restaurant-name label and heading, a separated form area, consistent spacing, and full-width 52px phone/code fields and actions. Restaurant logo and saved theme remain supported. Verified four Arabic/English desktop/mobile layouts, no star element, matching input/button widths, no horizontal overflow, and retained error rendering through an intercepted test response. No customer records changed. Targeted lint and type checking passed. Screenshots: .local/theme-review/customer-login-clean-*.png.

Customer country-code selector: replaced the free-form international phone box with one combined control containing a country-code menu and local-number input. Supports 200+ countries with Arabic/English labels, defaults to Palestine, and submits the full international number to the existing authentication endpoint. Pasted +/00 international numbers select their country automatically; libphonenumber-js handles country-specific trunk prefixes. Pinned the dependency and generated a stable localized country-options snapshot to avoid server/browser locale-data hydration differences. The country select remains keyboard/native-menu accessible.

Validation: targeted phone tests passed for Palestine, Egypt, UAE, UK, Italy, international paste, and invalid inputs. Browser checks passed four Arabic/English desktop/mobile layouts, PS/EG submitted prefixes, pasted UAE selection, equal field/button widths, 200+ options, no overflow, and no JavaScript exceptions. Authentication requests were intercepted for verification; no customer data changed. Targeted lint/type checking passed. Artifacts: .local/theme-review/customer-country-phone-*.png.

Customer profile and wallet member IDs: redesigned the card tab around a restaurant-branded identity card with member name, phone, QR, and Apple Wallet / Google Wallet (Android) actions. Loyalty balance/progress remain separately on the website and are excluded from provider pass fields. Integrated WalletWallet through a same-origin, session-authorized server endpoint; server-only WALLET_API_KEY was verified without disclosure. Added PNG logo conversion, private pass downloads, Google URL validation, persistent per-customer/store pass reuse, and transaction locking. Migration 0017_customer_wallet_passes.sql applied locally. The development server was restarted with external network access after the original sandbox prevented outbound wallet requests.

Validation: 87 automated tests, targeted lint, type checking, and production build passed. Four Arabic/English mobile/desktop browser layouts passed. Live provider verification generated a signed Apple pass containing the restaurant logo, member name, phone, and matching QR with no balances, verified the Google Wallet URL and Android-button navigation, checked one cached issuance, and rejected anonymous/cross-origin requests. Temporary pass was revoked successfully (HTTP 200) and review restaurant archived. Client bundles contained zero occurrences of the API-key value. Physical-device installation was not tested. WalletWallet branding features require an eligible plan after the trial. Static identity passes are reused; automatic identity-change push/revocation is outside this implementation. See docs/customer-wallet.md. Artifacts: .local/wallet-review/.

Vercel readiness review: production build and configuration lint passed on Node 24.19.0. Inspected 36 route dependency traces (largest about 6.51 MiB) and shared runtime trace (about 10.33 MiB), with no missing files. Found preview-mail files included by Next file tracing, then excluded .local/.env artifacts in next.config.ts and source uploads via .vercelignore. Rebuild confirmed zero unexpected local/environment files in the inspected traces. Pinned Node 24.x in package and lockfile for consistent cloud selection. Current runtime blockers: localhost database and AUTH_URL, preview email, and missing SMTP/sender configuration. Hosted database requires the non-owner lyora_app role and all migrations. Vercel Hobby terms restrict use to personal/non-commercial projects; commercial restaurant service requires an appropriate plan. Documented request/response limits, polling load, wallet timeout, deployment settings, and verification limits in docs/vercel-readiness.md. No Vercel deployment or external service account was created; actual cloud runtime remains untested.
