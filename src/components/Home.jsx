import CommanderMarquee from './CommanderMarquee';

export default function Home({ user, go, signIn, signOut }) {
  return (
    <div className="home-page">
      <CommanderMarquee />
      <div className="container home">
        <h1>Kringle&rsquo;s Command</h1>
        <p className="subtitle">Commander Secret Santa</p>
        {!user ? (
          <div className="actions">
            <button onClick={signIn} className="btn-primary">Sign in with Google</button>
            <button onClick={() => go('/browse')} className="btn-secondary">Browse commanders</button>
          </div>
        ) : (
          <>
            <div className="actions">
              <button onClick={() => go('/create')} className="btn-primary">Start an exchange</button>
              <button onClick={() => go('/join')} className="btn-secondary">Join with a code</button>
              <button onClick={() => go('/mine')} className="btn-secondary">My exchanges</button>
              <button onClick={() => go('/browse')} className="btn-secondary">Browse commanders</button>
            </div>
            <p className="signed-in">
              Signed in as {user.displayName} <button className="link" onClick={signOut}>sign out</button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
