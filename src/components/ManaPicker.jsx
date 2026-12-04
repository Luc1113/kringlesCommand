export const COLORS = [
  { id: 'W', name: 'White' },
  { id: 'U', name: 'Blue' },
  { id: 'B', name: 'Black' },
  { id: 'R', name: 'Red' },
  { id: 'G', name: 'Green' },
  { id: 'C', name: 'Colorless' },
];

export const manaSrc = (id) => `https://svgs.scryfall.io/card-symbols/${id}.svg`;

/** Toggle mana colors. value = ['W','U',…]; empty means "any colors". */
export default function ManaPicker({ value = [], onChange, small = false }) {
  const toggle = (id) => onChange(value.includes(id) ? value.filter((c) => c !== id) : [...value, id]);
  return (
    <div className={`mana-picker${small ? ' small' : ''}`} role="group" aria-label="Colors you'd like">
      {COLORS.map((c) => (
        <button key={c.id} type="button" className={`mana${value.includes(c.id) ? ' on' : ''}`}
          aria-pressed={value.includes(c.id)} title={c.name} onClick={() => toggle(c.id)}>
          <img src={manaSrc(c.id)} alt={c.name} />
        </button>
      ))}
    </div>
  );
}

/** Read-only row of symbols, in WUBRG order. */
export function ManaRow({ colors = [], size = 22 }) {
  return (
    <span className="mana-row">
      {COLORS.filter((c) => colors.includes(c.id)).map((c) => (
        <img key={c.id} src={manaSrc(c.id)} alt={c.name} title={c.name} width={size} height={size} />
      ))}
    </span>
  );
}

export const colorNames = (colors = []) => COLORS.filter((c) => colors.includes(c.id)).map((c) => c.name);
