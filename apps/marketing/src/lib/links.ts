/** Recruiter console base URL; marketing CTAs send people there to sign up or sign in. */
export const DASHBOARD_URL = process.env.NEXT_PUBLIC_DASHBOARD_URL ?? "http://localhost:3002";

export const SIGN_UP_URL = `${DASHBOARD_URL}/sign-up`;
export const SIGN_IN_URL = `${DASHBOARD_URL}/sign-in`;

export const NAV_LINKS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#product", label: "Product" },
  { href: "#security", label: "Security" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "FAQ" },
];
