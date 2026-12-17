"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="shell account-section"><h1>تعذر إكمال الطلب</h1><p>الخدمة غير متاحة حاليًا. حاول مجددًا بعد قليل.</p><button className="button" onClick={reset}>إعادة المحاولة</button></main>;
}
