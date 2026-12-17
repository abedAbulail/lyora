import "./admin.css";
export const metadata = { title: "Lyora | Administration" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="ad-root" lang="en" dir="ltr">
      {children}
    </div>
  );
}
