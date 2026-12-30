// Original flat product illustrations, drawn in code so the repo has no binary assets.
const shapes = {
  bag: `<path d="M30 22h60l10 82H20z" fill="#fff"/><path d="M30 22h60l2 16H28z" fill="rgba(0,0,0,.14)"/><circle cx="60" cy="72" r="17" fill="currentColor"/>`,
  tin: `<rect x="24" y="44" width="72" height="52" rx="8" fill="#fff"/><ellipse cx="60" cy="44" rx="36" ry="10" fill="#f3f3f3" stroke="rgba(0,0,0,.15)"/><rect x="24" y="60" width="72" height="22" fill="currentColor"/>`,
  rope: `<path d="M22 84C45 20 75 120 98 40" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/><circle cx="22" cy="84" r="12" fill="#fff"/><circle cx="98" cy="40" r="12" fill="#fff"/>`,
  wand: `<path d="M26 102 82 38" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M82 38c2-22 20-22 26-20-2 14-10 24-26 20zm0 0c20-4 26 12 24 18-14 4-22-4-24-18z" fill="#fff"/>`,
  bed: `<rect x="14" y="52" width="92" height="46" rx="22" fill="#fff"/><ellipse cx="60" cy="70" rx="32" ry="13" fill="currentColor"/>`,
  perch: `<path d="M24 20v44M96 20v44" stroke="#fff" stroke-width="6"/><path d="M18 62q42 46 84 0z" fill="#fff"/><circle cx="24" cy="20" r="9" fill="#fff"/><circle cx="96" cy="20" r="9" fill="#fff"/>`,
  leash: `<circle cx="42" cy="48" r="24" fill="none" stroke="#fff" stroke-width="10"/><path d="M58 66q20 26 42 30" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/>`,
};

export const artFor = (product) =>
  `<svg viewBox="0 0 120 120" style="color:${product.tint}" aria-hidden="true">${shapes[product.art] ?? shapes.bag}</svg>`;
