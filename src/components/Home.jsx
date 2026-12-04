export default function Home({ user, go, signIn, signOut }) {
  return (
    <div className="container">
      <div className="auth-card">
        <h1>🎄 MTG Secret Santa 🎁</h1>
        <p className="subtitle">Create or join a Commander exchange!</p>

        {!user ? (
          <>
            <p className="hint">Sign in to get started</p>
            <button onClick={signIn} className="btn-google">Sign in with Google</button>
          </>
        ) : (
          <>
            <p className="hint">Welcome, {user.displayName}!</p>
            <div className="button-group">
              <button onClick={() => go('/create')} className="btn-primary">Create New Exchange</button>
              <button onClick={() => go('/join')} className="btn-secondary">Join an Exchange</button>
              <button onClick={() => go('/mine')} className="btn-secondary">View My Exchanges</button>
              <button onClick={signOut} className="btn-logout">Sign Out</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
