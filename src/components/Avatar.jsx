import { useState } from 'react';

/** Google profile photo with an initial as fallback. */
export default function Avatar({ name = '?', src, size = 28 }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, fontSize: size * 0.42 };
  if (src && !broken) {
    return <img className="avatar" style={style} src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  }
  return <span className="avatar avatar-fallback" style={style} aria-hidden="true">{name.trim().charAt(0).toUpperCase() || '?'}</span>;
}
