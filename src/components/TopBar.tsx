import { href, ROUTES } from '../lib/router';
import { fmtDate } from '../lib/format';

export function TopBar({ path, asOf, onSearch }: { path: string; asOf: string | undefined; onSearch: () => void }) {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#/" aria-label="Cyber Market Pulse — home">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#134e3b" />
            <path
              d="M6 17h5.5l2.5-7 4 12 2.5-5H26"
              fill="none"
              stroke="#34d399"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="brand-name">
            Cyber <em>Market Pulse</em>
          </span>
        </a>
        <nav className="nav" aria-label="Sections">
          {ROUTES.map((route) => (
            <a
              key={route.path}
              className={`nav-link ${path === route.path ? 'is-active' : ''}`}
              href={href(route.path)}
              aria-current={path === route.path ? 'page' : undefined}
            >
              {route.label}
            </a>
          ))}
        </nav>
        <div className="topbar-tools">
          <button type="button" className="search-btn" onClick={onSearch} aria-label="Search everything">
            <svg viewBox="0 0 20 20" aria-hidden="true" className="search-btn-icon">
              <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M13 13l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <span className="search-btn-text">Search</span>
            <kbd>{isMac ? '⌘' : 'Ctrl'}K</kbd>
          </button>
          {asOf && (
            <span className="asof" title="Date through which the datasets were curated">
              As of {fmtDate(asOf)}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
