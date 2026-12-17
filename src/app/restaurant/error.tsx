"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="rw-root rw-loading">
      <h1>Unable to load / تعذّر التحميل</h1>
      <p>Please try again. / حاول مجددًا.</p>
      <button onClick={reset}>Retry / إعادة المحاولة</button>
    </div>
  );
}
