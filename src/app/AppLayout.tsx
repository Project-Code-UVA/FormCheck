import { useEffect, useRef } from "react";
import { Link, Outlet, useLocation } from "react-router";

export function AppLayout() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (previousPathname.current === pathname) {
      return;
    }
    previousPathname.current = pathname;

    // Client-side navigation keeps scroll and focus from the previous page.
    document.documentElement.scrollTop = 0;
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link className="wordmark" to="/" aria-label="FormCheck home">
          <span className="wordmark-mark" aria-hidden="true">
            F
          </span>
          FormCheck
        </Link>
        <span className="status-pill">Early development</span>
      </header>

      <main ref={mainRef} tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
