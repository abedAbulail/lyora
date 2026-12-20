import { BrandImage } from "@/components/brand";

export default function Loading() {
  return (
    <div className="lyora-loading" role="status" aria-label="Loading administration workspace">
      <BrandImage />
      <span>Loading administration workspace…</span>
    </div>
  );
}
