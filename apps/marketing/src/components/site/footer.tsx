import { NAV_LINKS, SIGN_IN_URL, SIGN_UP_URL } from "@/lib/links";
import { Logo } from "./logo";

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface px-4 py-12 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-6 text-muted-fg">
            AI-led interviews with transparent, two-model scoring. People make the decisions.
          </p>
        </div>
        <nav aria-label="Product">
          <h2 className="text-sm font-semibold text-fg">Product</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-muted-fg transition-colors hover:text-fg">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Account">
          <h2 className="text-sm font-semibold text-fg">Account</h2>
          <ul className="mt-4 space-y-3 text-sm">
            <li>
              <a href={SIGN_UP_URL} className="text-muted-fg transition-colors hover:text-fg">
                Create an account
              </a>
            </li>
            <li>
              <a href={SIGN_IN_URL} className="text-muted-fg transition-colors hover:text-fg">
                Sign in
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <p className="mx-auto mt-12 max-w-6xl border-t border-border pt-6 text-sm text-subtle-fg">© 2026 Intervue AI</p>
    </footer>
  );
}
