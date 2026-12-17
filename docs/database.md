# قاعدة البيانات

Restaurant workspace migration `0009_restaurant_workspace.sql` extends the existing tables with branding, earning rules, timezone, pending registration metadata, local employee profiles/permissions, and reward images/status/soft deletion. It adds verified-registration provisioning, tenant-scoped staff/customer/reward functions, safe deductions, permission-aware ledger access, and customer/reward auditing. See [restaurant-workspace.md](restaurant-workspace.md).

The complete admin dashboard adds migrations `0007_admin_dashboard.sql` and `0008_admin_security_audit.sql`: business type/deletion metadata, billing cycles and due dates, the `platform_payments` and `platform_activity` tables, restricted admin read/write functions, and sanitized security/export auditing. See [admin.md](admin.md) for schemas, billing definitions, retention behavior, and API contracts. Existing migrations remain immutable.

المصدر التنفيذي هو migrations: [التأسيس](../db/migrations/0001_foundation.sql)، [الوصول](../db/migrations/0002_access_control.sql)، [المصادقة](../db/migrations/0003_authentication.sql)، [المطاعم والولاء](../db/migrations/0004_restaurants_and_loyalty.sql)، [حالة الحسابات](../db/migrations/0005_admin_account_state.sql)، [هوية منفذ التدقيق](../db/migrations/0006_audit_actor.sql). فُحصت على PGlite وعلى PostgreSQL 18.7 الحقيقي مع اختبار تزامن.

## الجداول

| الجدول | الغرض وأبرز القيود |
| --- | --- |
| `app_users` | هوية الأعمال وبريد موحد ودور منصة عام وauth_user_id؛ المصادقة في auth_users دون كلمات مرور في هذا الجدول |
| `stores` | المطعم وحالته وslug فريد والتواصل والعنوان ونوع الولاء |
| `store_memberships` | المستخدم ودوره owner أو employee في متجر؛ عضوية واحدة لكل مستخدم ومتجر |
| `customers` | ملف عميل داخل متجر مع ارتباط اختياري بمستخدم؛ لكل مستخدم ملف واحد في المتجر |
| `loyalty_programs` | برنامج points أو stamps وحالة draft أو active أو archived |
| `rewards` | مكافأة داخل برنامج وتكلفة موجبة بوحدات البرنامج |
| `loyalty_accounts` | حساب واحد لكل عميل وبرنامج داخل المتجر |
| `loyalty_entries` | سجل وحدات موقعة earn أو redeem أو adjustment؛ request_key فريد داخل المتجر |
| `schema_migrations` | اسم كل migration وSHA-256 وتاريخ تطبيقه؛ ينشئه برنامج المهاجرات |
| `auth_users` | هوية المصادقة والبريد المؤكد واسم العرض، مع UUID مرتبط بهوية الأعمال |
| `auth_sessions` | جلسات الخادم وتاريخ انتهائها؛ تدير المكتبة الرمز وcookie الموقّع |
| `auth_accounts` | حسابات المصادقة وhash كلمة المرور؛ لا كلمة مرور صريحة |
| `auth_verifications` | قيم التحقق والاستعادة المؤقتة؛ أسرار لا تطبع في السجلات |
| `auth_rate_limits` | عدادات تحديد المحاولات المشتركة عبر نسخ الخادم |
| `access_audit` | قرارات الإدارة وهوية المستخدم المنفذ والهدف ومستخدم DB؛ يشمل التعطيل والإنشاء ومنح الأدوار |
| `store_subscriptions` | اشتراك اختباري لكل مطعم: الحالة وطريقة التفعيل test والمنفذ وتاريخ الانتهاء |
| `subscription_events` | حدث موثق لكل تفعيل اختباري جديد |

```mermaid
erDiagram
  app_users ||--o{ store_memberships : joins
  app_users o|--o{ customers : links
  stores ||--o{ store_memberships : has
  stores ||--o{ customers : has
  stores ||--o{ loyalty_programs : owns
  customers ||--o{ loyalty_accounts : holds
  loyalty_programs ||--o{ loyalty_accounts : tracks
  loyalty_programs ||--o{ rewards : offers
  loyalty_accounts ||--o{ loyalty_entries : records
  rewards o|--o{ loyalty_entries : redeemed
  store_memberships ||--o{ loyalty_entries : acts
  stores ||--o| store_subscriptions : subscribes
  stores ||--o{ subscription_events : activates
```

كل علاقة بين كيانين تابعين لمتجر تستخدم store_id في مفتاح أجنبي مركب. ويرتبط سجل الولاء بالحساب والمكافأة عبر program_id كذلك، لمنع استبدال مكافأة من برنامج آخر ولو كان في نفس المتجر.

## سجل الولاء

- earn كمية موجبة بلا مكافأة؛ redeem كمية سالبة مع مكافأة؛ adjustment كمية غير صفرية بلا مكافأة ومع سبب مكتوب.
- الأرصدة غير مخزنة في عمود مستقل. مصدرها مجموع قيود الحساب، مع استخدام bigint للوحدات الصحيحة. يجب عدم تحويل bigint إلى JavaScript number دون التحقق من المدى.
- trigger يمنع تعديل أو حذف سجل مفرد. لا TRUNCATE أو DML مباشر للأعمال من حساب التشغيل؛ الكتابة بوظائف محددة. التصحيحات الإدارية في الواجهة لم تنفذ.
- record_restaurant_loyalty يعيد القيد السابق عند تكرار request_key بنفس المحتوى، ويرفض إعادة استعماله لمحتوى مختلف.
- الوظيفة تقفل حساب الولاء وتتحقق من العضوية والاشتراك والبرنامج والعميل والتكلفة، وتمنع الرصيد السالب. قراءة التكلفة على الخادم ومنع التكرار وقفل الحساب في المعاملة نفسها؛ اختبار استبدالين متزامنين على PostgreSQL الحقيقي أثبت نجاح أحدهما فقط عند عدم كفاية الرصيد لكليهما.

## عزل المتاجر

RLS مفعل ومفروض على جداول المطعم الستة الأصلية وstores، وعلى الاشتراك وأحداثه. نطاق المتجر والمستخدم محلي للمعاملة. دون نطاق لا تظهر بيانات. سياسات الدليل تكشف بيانات المطعم العامة وحالة اشتراكه للحسابات المؤكدة، بينما تبقى ملفات العملاء الخاصة معزولة. المدير لديه سياسة قراءة إدارية صريحة مرتبطة بهويته الفعالة، دون BYPASSRLS؛ مسارات المتجر المعتادة تظل تتطلب العضوية.

auth_* عامة للمصادقة ولا تعتمد RLS المتاجر؛ يملك التطبيق CRUD عليها ولا API يعرض صفوفها. trigger ينشئ app_users بدور user فقط. الكتابة في الأعمال عبر وظائف SECURITY DEFINER مقيدة بالجلسة والصلاحية وsearch_path ثابت؛ لا DML عام أو تعيين دور منصة من API. بيانات المستخدمين الإدارية تعاد عبر platform_user_directory المحمي، وسجل التدقيق غير متاح مباشرة للتطبيق.

الاختبارات تستخدم دورًا محدودًا فعليًا داخل PostgreSQL المضمّن لاختبار العزل. لا تعتمد على قراءة المالك، لأن superuser يتجاوز RLS. سياسات RLS تشمل WITH CHECK أيضًا، لكن منح الكتابة المستقبلية يحتاج مراجعة صلاحيات كل جدول واختبارات إضافية.

## الحذف والتوسعة

المفاتيح الأجنبية ON DELETE RESTRICT تحفظ العلاقات والسجل. لا خدمات حذف نهائي؛ التعطيل والأرشفة يحفظان الأرصدة. الاشتراك الاختباري والتدقيق منفذان، والباقات والفوترة الفعلية وQR والمحافظ والنسخ الاحتياطي لاحقًا. seed:admin صريح ومحلي ببيانات .env اختارها المستخدم؛ لا كلمات مرور أو حسابات مخفية في المصدر.

تاريخ الإنشاء timestamptz؛ العرض بحسب المنطقة الزمنية للمستخدم. لا نفترض عملة أو بلدًا للمتجر من لغة الواجهة.
