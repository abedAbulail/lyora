export type IconName =
  | "arrow" | "cafe" | "restaurant" | "shop" | "salon" | "bakery"
  | "sparkle" | "gift" | "dashboard" | "store" | "users" | "subscription"
  | "payments" | "activity" | "reports" | "settings" | "search" | "rewards"
  | "check" | "platform" | "points";

const paths: Record<IconName, React.ReactNode> = {
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  cafe: <><path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm12 2h2a3 3 0 1 1 0 6h-2M8 3v2m4-2v2" /></>,
  restaurant: <><path d="M7 3v7m4-7v7M7 7h4m-2 3v11M17 3v18m0-18c3 2 3 7 0 9" /></>,
  shop: <><path d="M4 9h16l-1 12H5L4 9Zm-1 0 2-6h14l2 6M9 21v-7h6v7" /></>,
  salon: <><path d="M4 4l16 16M20 4 4 20M8 8l2-2m4 12 2-2M8 16l2 2m4-12 2 2" /></>,
  bakery: <><path d="M4 10h16l-1 11H5L4 10Zm0 0a3 3 0 0 1 6 0 3 3 0 0 1 6 0 3 3 0 0 1 6 0M9 15h6" /></>,
  sparkle: <path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Zm7 12 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" />,
  gift: <><path d="M3 10h18v11H3zM2 6h20v4H2zm10 0v15M12 6H8a2 2 0 1 1 2-2l2 2Zm0 0h4a2 2 0 1 0-2-2l-2 2Z" /></>,
  dashboard: <><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/></>,
  store: <><path d="M3 9h18l-1-6H4L3 9Zm2 0v12h14V9M9 21v-7h6v7" /></>,
  users: <><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2m2-13a3 3 0 0 1 0 6m1 2a5 5 0 0 1 3 5" /></>,
  subscription: <><path d="M4 5h16v14H4zM4 9h16M8 15h4" /></>,
  payments: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4" /></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  reports: <><path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h8" /></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5" /></>,
  rewards: <><path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  platform: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" /></>,
  points: <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2m10-10h-2M4 12H2" /></>,
};

export function UiIcon({ name, className, size = 20 }: { name: IconName; className?: string; size?: number }) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
