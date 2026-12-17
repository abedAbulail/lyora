import Link from "next/link";
import Image from "next/image";

export function BrandImage() {
  return <Image src="/lyora-logo.png" alt="Lyora" width={174} height={58} className="brand-image" sizes="160px" loading="eager" />;
}

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Lyora — الرئيسية">
      <BrandImage />
    </Link>
  );
}
