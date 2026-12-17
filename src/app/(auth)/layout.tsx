import { Brand } from "@/components/brand";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="shell"><header className="header"><Brand /></header><div className="auth-container">{children}</div></main>;
}
