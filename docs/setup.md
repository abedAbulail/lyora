# الإعداد والتشغيل

## المتطلبات

Node.js 24 LTS وnpm. الأوامر أدناه لـPowerShell؛ `npm.cmd` يتفادى حظر تشغيل npm.ps1 دون تغيير Execution Policy. لا تستخدم بيانات الإنتاج لإعداد بيئة التطوير.

```powershell
npm.cmd ci
npm.cmd run setup:local
npm.cmd run dev
```

setup:local ينشئ .env بسر عشوائي ولا يستبدل ملفًا قائمًا. الصفحة العامة والنماذج متاحة دون DB، والحسابات ولوحات المطاعم والولاء تحتاج قاعدة مهيأة. دليل التجربة الكاملة في [restaurants.md](restaurants.md)، وإعدادات البريد في [authentication.md](authentication.md).

## متغيرات البيئة

| المتغير | الاستخدام | هل يلزم للبناء؟ |
| --- | --- | --- |
| `DATABASE_URL` | حساب تشغيل محدود لا يملك الجداول ولا BYPASSRLS | لا |
| `MIGRATION_DATABASE_URL` | حساب المالك لـdb:migrate وaccess:grant المحلية | لا |
| `AUTH_URL` و`AUTH_SECRET` | أصل الموقع وسر المصادقة، مطلوبان لطلبات الحسابات | لا |
| `AUTH_EMAIL_MODE` | preview للمعاينة المحلية أو smtp؛ الإنتاج smtp فقط | لا |
| `SMTP_URL` و`AUTH_EMAIL_FROM` | اتصال البريد والمرسل عند smtp | لا |
| `ADMIN_EMAIL` و`ADMIN_PASSWORD` | لـseed:admin المحلي فقط؛ لا يرسلان للمتصفح | لا |
| `ENABLE_TEST_SUBSCRIPTIONS` | تفعيل الاشتراك التجريبي عند true أثناء التطوير؛ مرفوض في الإنتاج | لا |

لا تضف NEXT_PUBLIC لأي سر. لا تنشر .env أو سجلات اتصال. حساب المالك للترحيل وأدوات الإدارة وseed:admin فقط؛ لا يعتمد عليه خادم الأعمال. اختر TLS وشهاداته وفق المزود ولا تعطل التحقق.

## قاعدة محلية دون Docker

هذه الطريقة تستخدم PostgreSQL 18.7 الأصلي عبر حزمة embedded-postgres كأداة تطوير فقط، دون تثبيت خدمة نظام أو إنشاء مستخدم Windows. البيانات محفوظة في .local/postgres18 ومتجاهلة في Git، ويُسمح بالاتصال من loopback فقط عبر IPv4 وIPv6 وSCRAM.

```powershell
npm.cmd run db:local
npm.cmd run db:check
```

يهيئ db:local البيانات مرة واحدة، ويشغل الخادم بالخلفية، وينشئ قاعدة lyora وحساب lyora_app المحدود، ويطبق migrations بحساب lyora_owner. إعادة الأمر تحافظ على البيانات ولا تعيد التهيئة. يستعمل كلمات المرور الموجودة في متغيري الاتصال المحليين؛ لا يعيد تعيين كلمات مرور أدوار قائمة. يرفض إعدادات خادم بعيد أو قاعدة مختلفة أو منفذ مستخدم بواسطة خدمة أخرى، ولا يحذف ملفات أو يغير خدمة PostgreSQL أخرى.

```powershell
npm.cmd run db:local:stop
```

الإيقاف يستخدم pg_ctl stop -m fast ويحفظ البيانات. عند إعادة تشغيل الجهاز شغّل db:local من جديد قبل استخدام الحسابات؛ تشغيل Next.js وحده لا يشغل PostgreSQL. لا تستخدم هذه الأداة للإنتاج، ولا تحذف .local/postgres18 إن كنت تريد الحفاظ على حسابات التطوير. تفاصيل الخادم في .local/postgres18.log، ولا تنشر السجل إذا احتوى بيانات تطبيق.

حزمة قاعدة التطوير تحمل ملفات PostgreSQL الأصلية المناسبة للمنصة؛ على بيئة لا تدعم ملفات المنصة استخدم Docker أو قاعدة مستقلة. لا حاجة لتشغيل db:migrate يدويًا بعد db:local لأنه يشغلها تلقائيًا. مرجع الأداة: [embedded-postgres](https://github.com/leinelissen/embedded-postgres).

## قاعدة محلية باستخدام Docker — بديل

شغل Docker Desktop/Engine أولًا. الإعداد المحلي ينشر المنفذ على 127.0.0.1 فقط، ويستخدم كلمات مرور تطوير معلنة في compose.yaml وdb/local/init.sql و.env.example. غير مناسبة للاستضافة.

لا تشغل Docker والقاعدة المحلية المضمنة على المنفذ 5432 في نفس الوقت. لكل طريقة تخزين منفصل؛ بدء Docker لا ينقل حسابات .local/postgres18 تلقائيًا.

```powershell
docker compose up -d postgres
docker compose ps
npm.cmd run db:migrate
npm.cmd run db:check
```

ينشئ init.sql دور `lyora_app` المحدود في أول تهيئة لوحدة تخزين PostgreSQL فقط. migrations تفترض وجود هذا الدور. إذا استخدمت قاعدة موجودة أو مستضافة، أنشئ الدور بهذا الاسم عبر إدارة قاعدة البيانات مع كلمة مرور جديدة، ومنحه CONNECT وبدون SUPERUSER أو BYPASSRLS أو ملكية الجداول؛ ثم شغل migrations بحساب المالك. `db:check` يتحقق من الاتصال والدور والجداول وعزل القراءة غير المحددة.

```powershell
docker compose stop postgres
```

هذا يوقف الخدمة ويحافظ على البيانات في volume. إعادة تشغيل Compose لا تعيد تهيئة كلمات المرور أو الأدوار تلقائيًا في volume موجود.

## migrations

الأسماء متسلسلة مثل `0002_add_feature.sql`. جميع الملفات الجديدة تطبق ضمن معاملة واحدة وقفل advisory لمنع التسابق. إعادة التشغيل لا تعيد تنفيذ الملفات المطبقة. اختلاف checksum أو حذف ملف مطبق أو إدخال migration قبل تاريخ مطبق يوقف التنفيذ. تُحفظ ملفات SQL بنهايات أسطر LF عبر .gitattributes.

لا تعدل migration مطبقًا. أصلح الخطأ بملف جديد. لا توجد أداة rollback آلية؛ اختبر migration على نسخة تطوير وخذ نسخة احتياطية قبل تطبيقه على بيانات فعلية. أخطاء البرنامج العام منقحة؛ عند التشخيص استخدم أداة قاعدة موثوقة دون نشر بيانات الاتصال.

## التحقق والبناء

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd start
```

أو استخدم `npm.cmd run check` لأول أربعة فحوص. الاختبارات تهيئ PostgreSQL مضمّنًا في الذاكرة، لا تقرأ DATABASE_URL ولا تعدل قاعدة خارجية. `next build` لا يغني عن lint؛ الأمران منفصلان. بعد start افحص `/` و`/api/health`.

إذا كان خادم تطوير قائمًا وأردت بناءً مستقلًا في PowerShell: عيّن `$env:LYORA_ISOLATED_BUILD='1'` ثم نفذ npm.cmd run build؛ الناتج في .local/next-review مع tsconfig.review.json. بعد الانتهاء أزل متغير الجلسة باستخدام Remove-Item Env:LYORA_ISOLATED_BUILD وأعد typecheck المعتاد لتوليد ملفات أنواع .next. راجع restaurants.md لإعداد المدير والاشتراك الاختباري.

## النشر والنسخ الاحتياطي

النشر الفعلي غير مجهز ولم يُختر مزود استضافة. ثبت الاعتماديات من lockfile، ونفذ الفحوص، ورحل DB بحساب المالك، ثم ابن وشغل بحساب التطبيق. المصادقة والصلاحيات منفذتان؛ يلزم فحص PostgreSQL مستقل وHTTPS وSMTP ومصدر عنوان عميل موثوق والمراقبة قبل النشر.

لا توجد جدولة نسخ احتياطي أو ضمان احتفاظ منفذ حاليًا. قبل التسليم تُحدد آلية المزود أو أداة النسخ، والاحتفاظ المستهدف سبعة أيام وفق موارد الاستضافة، وتُختبر استعادة نسخة في قاعدة منفصلة. يوثق المزود والأوامر ونتيجة الاستعادة بعد اختيار الاستضافة.

## مراجع القرارات

- [تثبيت Next.js ومتطلبات التشغيل](https://nextjs.org/docs/app/getting-started/installation)
- [قيود PostgreSQL](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [سياسات RLS](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)
- [PostgreSQL 18 في صورة Docker الرسمية](https://hub.docker.com/_/postgres)
- [PGlite للاختبارات](https://pglite.dev/docs/)

Restaurant theme rollout: run npm.cmd run db:migrate before starting this version on an existing database. Migration 0015_public_store_branding.sql extends public store identity with the saved primary/secondary colors used by customer sign-in pages. It retains active-store filtering and the runtime-role execution grant. The local development database has been migrated.

Text color and customer-logo update: apply migration 0016_restaurant_text_color_and_logo.sql with npm.cmd run db:migrate before starting this version against another database. It adds nullable text_color and extends the existing authorized settings and customer branding functions. The local development database is migrated.

Wallet member IDs: set server-only WALLET_API_KEY and apply migration 0017_customer_wallet_passes.sql before starting this version on another database. The local database is migrated. Use a public HTTPS AUTH_URL before issuing production passes. Details and provider-plan requirements: docs/customer-wallet.md.
