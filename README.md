# Lyora — منصة الولاء الرقمي

منصة متعددة المتاجر لإدارة برامج الولاء بالنقاط والأختام والعملاء والمكافآت. مصدر النطاق هو [وثيقة مهام المشروع](./مهام_مشروع_منصة_الولاء_الرقمي.docx).

## الحالة الحالية

توجد مساحات فعلية للمستخدم وصاحب المطعم ومدير المنصة: الحسابات والبروفايل، إنشاء المطاعم من المدير أو التسجيل، اشتراك اختباري بزر، برامج نقاط أو أختام، العملاء والمكافآت ومنح الرصيد والاستبدال والسجل. لوحة المدير تعرض إحصائيات حقيقية وتسمح بإيقاف المطاعم والحسابات وإعادة تفعيلها. تتوفر بطاقات تعريف العملاء في Apple Wallet وGoogle Wallet عبر WalletWallet؛ الدفع الفعلي مؤجل، ولا تُعرض أرصدة النقاط والأختام داخل بطاقة المحفظة.

## تشغيل الواجهة

المتطلب: Node.js 24 LTS وnpm. لا تحتاج الصفحة التأسيسية قاعدة بيانات لتعمل.

```powershell
npm.cmd ci
npm.cmd run setup:local
npm.cmd run dev
```

افتح http://localhost:3000. على macOS/Linux استخدم `npm` بدل `npm.cmd`. setup:local ينشئ .env بسر عشوائي ولا يستبدل إعدادات قائمة. استخدم npm install فقط عند تغيير الاعتماديات، واحتفظ بتحديث package-lock.json معها.

## تشغيل قاعدة التطوير

لتشغيل PostgreSQL حقيقي داخل المشروع دون Docker، نفذ بعد setup:local:

```powershell
npm.cmd run db:local
npm.cmd run db:check
```

الأمر يهيئ القاعدة ويطبق migrations ويتركها شغالة على localhost، ويحفظ البيانات في .local/postgres18. لإيقافها مع حفظ البيانات: `npm.cmd run db:local:stop`. يمكن أيضًا استخدام Docker حسب [دليل الإعداد](docs/setup.md)، لكن لا تشغّل الخيارين على المنفذ نفسه.

أنشئ حسابًا من /register، وراجع رابط تأكيد البريد المحلي في .local/mail. تعليمات الحسابات والبريد والإنتاج ومنح الأدوار في [authentication.md](docs/authentication.md).

لإنشاء المدير المحلي، عيّن ADMIN_EMAIL وADMIN_PASSWORD في .env ثم نفذ `npm.cmd run seed:admin`. بيانات حساب المدير المطلوبة موجودة في .env لنسخة العمل الحالية. الدخول من /login يحوله إلى /platform. لتفعيل الاشتراك بزر استخدم ENABLE_TEST_SUBSCRIPTIONS=true أثناء التطوير. الدليل العملي الكامل في [المطاعم والأدوار](docs/restaurants.md).

## التحقق

```powershell
npm.cmd run check
```

يشمل lint وفحص الأنواع واختبارات مخطط PostgreSQL المضمّن وبناء الإنتاج. لا يتطلب هذا الأمر قاعدة خارجية. `/api/health` يفحص استجابة التطبيق فقط، وليس جاهزية قاعدة البيانات.

## خريطة الملفات

```text
src/
  app/                 صفحات Next.js ونقاط HTTP
  components/          مكونات العرض المشتركة
  modules/             حدود وحدات الحسابات والمتاجر والعملاء والولاء
  server/auth/         المصادقة والجلسات والبريد
  server/db/           الاتصال ومعاملات نطاق المتجر
  lib/                 التحقق من إعدادات البيئة
db/
  migrations/          تغييرات المخطط المتسلسلة
  local/               تهيئة حساب التشغيل المحلي
scripts/               تطبيق migrations وفحص الاتصال
tests/                 اختبارات القيود والعزل والمهاجرات
public/                أصول متاحة للمتصفح
docs/                  توثيق المشروع
```

## التوثيق

- [نطاق البداية وخطة المراحل](docs/scope.md)
- [البنية ومسؤوليات الوحدات](docs/architecture.md)
- [قاعدة البيانات والعلاقات والعزل](docs/database.md)
- [الإعداد والتشغيل والبناء](docs/setup.md)
- [قرارات البنية وأسبابها](docs/decisions.md)
- [الحسابات والجلسات والصلاحيات](docs/authentication.md)
- [لوحات المدير والمطاعم والاشتراك والولاء](docs/restaurants.md)
- [Admin dashboard, billing, audit logs, APIs, and exports](docs/admin.md)
- [Complete restaurant workspace, staff permissions, loyalty, branding, and QR](docs/restaurant-workspace.md)
- [Customer portal, phone verification, SMS setup, and digital loyalty cards](docs/customer-portal.md)
- [سجل الإنجاز ونتائج التحقق](docs/progress.md)

كل تغيير يلزمه تحديث الوثيقة ذات الصلة وكتابة ما تغير، وسبب التغيير، وطريقة التحقق، والقيود المتبقية في سجل الإنجاز. لا تُكتب أسرار أو بيانات عملاء في التوثيق.
