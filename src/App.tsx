import { Component, useEffect, useState, type ReactNode } from 'react';
import { TopBar } from './components/TopBar';
import { SearchMenu } from './components/SearchMenu';
import { Empty } from './components/ui';
import { useData } from './lib/data';
import { fmtDate } from './lib/format';
import { useRoute } from './lib/router';
import { Pulse } from './views/Pulse';
import { MarketMap } from './views/MarketMap';
import { Deals } from './views/Deals';
import { Reports } from './views/Reports';
import { Voices } from './views/Voices';
import { Events } from './views/Events';
import { About } from './views/About';
import type { DataBundle } from './types';

const TITLES: Record<string, string> = {
  '/': 'Pulse',
  '/map': 'Market Map',
  '/deals': 'Deals',
  '/reports': 'Reports',
  '/voices': 'Voices',
  '/events': 'Events',
  '/about': 'About',
};

function viewFor(path: string, data: DataBundle): ReactNode {
  switch (path) {
    case '/':
      return <Pulse data={data} />;
    case '/map':
      return <MarketMap data={data} />;
    case '/deals':
      return <Deals data={data} />;
    case '/reports':
      return <Reports data={data} />;
    case '/voices':
      return <Voices data={data} />;
    case '/events':
      return <Events data={data} />;
    case '/about':
      return <About data={data} />;
    default:
      return (
        <Empty
          title="There is nothing at this address"
          hint="The link may be out of date. Head back to the Pulse page."
          action={
            <a className="btn" href="#/">
              Go to Pulse
            </a>
          }
        />
      );
  }
}

// Without this, one row of bad data would unmount the whole app and leave a blank page.
class RouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <Empty
        title="This page could not be displayed"
        hint="Something in the data did not load cleanly. The other pages still work; reloading usually clears this."
        action={
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Reload
          </button>
        }
      />
    );
  }
}

export default function App() {
  const route = useRoute();
  const { data, error } = useData();
  const [searchOpen, setSearchOpen] = useState(false);
  const title = TITLES[route.path];

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = title ? `${title} · Cyber Market Pulse` : 'Cyber Market Pulse';
  }, [route.path, title]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  let content: ReactNode;
  if (error) {
    content = <Empty title="The data did not load" hint={error} />;
  } else if (!data) {
    content = (
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Loading the market pulse…
      </div>
    );
  } else {
    content = viewFor(route.path, data);
  }

  return (
    <div className="app">
      <TopBar path={route.path} asOf={data?.meta.dataAsOf} onSearch={() => setSearchOpen(true)} />
      <main className="app-main" key={route.path}>
        <RouteBoundary>{content}</RouteBoundary>
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <span>Cyber Market Pulse — an investor's reading desk for cybersecurity.</span>
          <span>
            {data && <>Data as of {fmtDate(data.meta.dataAsOf)}. </>}Curated from public sources. Not investment advice.
          </span>
        </div>
      </footer>
      <SearchMenu open={searchOpen} onClose={() => setSearchOpen(false)} data={data} />
    </div>
  );
}
