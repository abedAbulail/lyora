import { BrandImage } from "@/components/brand";
import { AdminLogin } from "@/components/admin-controls";
import { getCurrentUser } from "@/server/auth/session";
import { redirect } from "next/navigation";
import Link from "next/link";
export default async function Page() {
  const user = await getCurrentUser();
  if (user?.platformRole === "platform_admin") redirect("/admin");
  return (
    <main className="ad-login">
      <div className="ad-login-card">
        <Link href="/" className="ad-logo">
          <BrandImage />
        </Link>
        <p className="ad-eyebrow">PLATFORM ADMINISTRATION</p>
        <h1>Welcome back.</h1>
        <p>Sign in to manage your platform.</p>
        <AdminLogin />
        <Link href="/forgot-password">Forgot your password?</Link>
      </div>
      <aside>
        <p>
          One platform.
          <br />
          Every business.
          <br />A clear view.
        </p>
        <small>Lyora administration workspace</small>
      </aside>
    </main>
  );
}
