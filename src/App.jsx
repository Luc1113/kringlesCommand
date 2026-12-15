import { useEffect, useState } from 'react';
import { useAuth } from './hooks/useAuth';
import Home from './components/Home';
import CreateExchange from './components/CreateExchange';
import JoinExchange from './components/JoinExchange';
import MyExchanges from './components/MyExchanges';
import ExchangeView from './components/ExchangeView';
import Browse from './components/Browse';
import FindCards from './components/FindCards';
import AdminExchanges from './components/AdminExchanges';

// Tiny URL router: /, /create, /join?code=XXXX, /mine, /x/<exchangeId>
function readRoute() {
  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);
  // Legacy invite links were /?code=XXXXXX
  if (params.get('code') && pathname === '/') return { view: 'join', code: params.get('code') };
  if (pathname.startsWith('/x/')) return { view: 'exchange', id: pathname.slice(3) };
  if (pathname === '/create') return { view: 'create' };
  if (pathname === '/join') return { view: 'join', code: params.get('code') || '' };
  if (pathname === '/mine') return { view: 'mine' };
  if (pathname === '/browse') return { view: 'browse' };
  if (pathname === '/cards') return { view: 'cards' };
  if (pathname === '/admin') return { view: 'admin' };
  return { view: 'home' };
}

export default function App() {
  const { user, loading, signIn, signOut } = useAuth();
  const [route, setRoute] = useState(readRoute);

  useEffect(() => {
    const onPop = () => setRoute(readRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = (path) => {
    window.history.pushState(null, '', path);
    setRoute(readRoute());
    window.scrollTo(0, 0);
  };

  if (loading) return <div className="loading">Loading…</div>;

  // Everything except the landing page needs a signed-in user.
  if (!user && route.view !== 'home') {
    return (
      <div className="container">
        <div className="auth-card">
          <h1>🎁 Sign in</h1>
          <p className="subtitle">
            {route.view === 'join' ? 'Sign in to join this exchange.' : route.view === 'browse' ? 'Sign in to browse commanders.' : route.view === 'cards' ? 'Sign in to find cards.' : 'Sign in to continue.'}
          </p>
          <button onClick={signIn} className="btn-google">Sign in with Google</button>
        </div>
      </div>
    );
  }

  switch (route.view) {
    case 'create': return <CreateExchange user={user} go={go} />;
    case 'join': return <JoinExchange user={user} go={go} initialCode={route.code} />;
    case 'mine': return <MyExchanges user={user} go={go} />;
    case 'browse': return <Browse go={go} />;
    case 'cards': return <FindCards go={go} />;
    case 'admin': return <AdminExchanges user={user} go={go} />;
    case 'exchange': return <ExchangeView user={user} go={go} exchangeId={route.id} />;
    default: return <Home user={user} go={go} signIn={signIn} signOut={signOut} />;
  }
}
