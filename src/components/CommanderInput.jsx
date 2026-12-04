import { useEffect, useRef, useState } from 'react';
import { searchCommanders } from '../lib/scryfall';

/** Debounced, keyboard-navigable commander autocomplete (legal commanders only). */
export default function CommanderInput({ value, onChange, placeholder }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const skipNext = useRef(false);

  useEffect(() => {
    if (skipNext.current) { skipNext.current = false; return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchCommanders(value, ctrl.signal)
        .then((s) => { setSuggestions(s); setHighlight(-1); })
        .catch((e) => e.name !== 'AbortError' && console.error(e));
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [value]);

  const pick = (name) => {
    skipNext.current = true;
    onChange(name);
    setSuggestions([]);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setHighlight((h) => (h + 1) % suggestions.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1)); }
    else if (e.key === 'Enter' && highlight >= 0) { e.preventDefault(); pick(suggestions[highlight]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="autocomplete-wrapper">
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={open && suggestions.length > 0}
        aria-autocomplete="list"
        autoComplete="off"
      />
      {open && suggestions.length > 0 && (
        <ul className="autocomplete-suggestions" role="listbox">
          {suggestions.map((s, i) => (
            <li key={s} role="option" aria-selected={i === highlight}
              className={i === highlight ? 'active' : ''}
              onMouseDown={(e) => { e.preventDefault(); pick(s); }}
              onMouseEnter={() => setHighlight(i)}>
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
