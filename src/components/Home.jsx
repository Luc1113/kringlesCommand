import { useEffect, useState } from 'react';
import { fetchCardImages } from '../lib/scryfall';

const HERO = ['Atraxa, Praetors\' Voice', 'Edgar Markov', 'The Ur-Dragon'];

export default function Home({ user, go, signIn, signOut }) {
  const [cards, setCards] = useState({});
  useEffect(() => { fetchCardImages(HERO).then(setCards); }, []);
  return (
    <div className="container">
      <div className="auth-card home">
        <div className="hero-fan" aria-hidden="true">
          {HERO.map((n) => <div key={n} className="fan-card">{cards[n]?.url && <img src={cards[n].url} alt="" />}</div>)}
        </div>
        <h1>Kringle&rsquo;s Command</h1>
        <p className="subtitle">Commander Secret Santa</p>

        {!user ? (
          <>
                        <button onClick={signIn} className="btn-google">Sign in with Google</button>
          </>
        ) : (
          <>
            <p className="hint">Signed in as {user.displayName}</p>
            <div className="button-group">
              <button onClick={() => go('/create')} className="btn-primary">Start an exchange</button>
              <button onClick={() => go('/join')} className="btn-secondary">Join with a code</button>
              <button onClick={() => go('/mine')} className="btn-secondary">My exchanges</button>
              <button onClick={signOut} className="btn-logout">Sign out</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
