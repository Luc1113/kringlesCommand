import Inspire from './Inspire';

export default function FindCards({ go }) {
  return (
    <div className="container browse wide">
      <button className="link back" onClick={() => go('/')}>Back</button>
      <h1>Find cards</h1>
      <p className="subtitle">Describe what your deck needs.</p>
      <Inspire kind="cards" pageSize={10} autoFocus />
    </div>
  );
}
