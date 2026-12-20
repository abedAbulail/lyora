import { BrandImage } from "@/components/brand";

export default function Loading() {
  return (
    <div className="lyora-loading" role="status" aria-label="Loading Lyora">
      <BrandImage />
      <span>Loading… / جارٍ التحميل…</span>
    </div>
  );
}
