import Inspire from './Inspire';

export default function Browse({ go }) {
  return (
    <div className="container browse">
      <button className="link back" onClick={() => go('/')}>Back</button>
      <h1>Browse commanders</h1>
      <p className="subtitle">Describe how you like to play.</p>
      <Inspire autoFocus />
    </div>
  );
}
