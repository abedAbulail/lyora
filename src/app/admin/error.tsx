"use client";
import Link from "next/link";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="ad-loading">
      <h1>Unable to load this view</h1>
      <p>
        Check your connection and try again. Invalid filters can be cleared by
        opening the dashboard.
      </p>
      <button onClick={reset}>Try again</button>{" "}
      <Link href="/admin">Dashboard</Link>
    </div>
  );
}
