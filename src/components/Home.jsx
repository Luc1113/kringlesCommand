export default function Home({ user, go, signIn, signOut }) {
  return (
    <div className="container">
      <div className="auth-card home">
        <div className="hand" aria-hidden="true"><span /><span /><span /></div>
        <h1>Kringle&rsquo;s Command</h1>
        <p className="subtitle">Secret Santa for your Commander pod. Everyone wishlists three commanders, then you draw names.</p>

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
