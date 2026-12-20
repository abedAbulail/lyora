import { BrandImage } from "@/components/brand";

export default function Loading() {
  return (
    <div className="lyora-loading" role="status" aria-label="Loading restaurant workspace">
      <BrandImage />
      <span>Loading… / جارٍ التحميل…</span>
    </div>
  );
}
