// Illustrations originales au trait, dans la palette de l'application.
const INK = '#292722', TAUPE = '#A69A8A', SAND = '#DED3C2', BEIGE = '#E8DFD2', WHITE = '#FFFFFF';
const wrap = (inner, vb = '0 0 160 110') => `<svg viewBox="${vb}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" role="img" aria-hidden="true">${inner}</svg>`;
const blob = `<ellipse cx="80" cy="58" rx="62" ry="44" fill="${BEIGE}" stroke="none"/>`;

export const ART = {
  city: wrap(`${blob}
    <path d="M28 92h104" stroke="${TAUPE}"/>
    <rect x="38" y="46" width="16" height="46" fill="${WHITE}"/><rect x="58" y="28" width="18" height="64" fill="${SAND}"/>
    <path d="M67 28V18M64 18h6"/><rect x="80" y="40" width="14" height="52" fill="${WHITE}"/><rect x="98" y="54" width="22" height="38" fill="${SAND}"/>
    <path d="M42 54h8M42 62h8M42 70h8M62 38h10M62 48h10M62 58h10M62 68h10M84 50h6M84 60h6M84 70h6M102 62h14M102 72h14" stroke="${TAUPE}" stroke-width="1.2"/>`),
  party: wrap(`${blob}
    <path d="M22 26c20 10 40 12 58 6s40-6 58 4" stroke="${TAUPE}"/>
    ${[34, 52, 70, 90, 110, 128].map((x, i) => `<circle cx="${x}" cy="${30 + (i % 2 ? 2 : 4)}" r="3" fill="${i % 2 ? SAND : WHITE}"/>`).join('')}
    <path d="M62 50h18l-3 18a6 6 0 01-12 0z" fill="${WHITE}"/><path d="M71 74v14M64 88h14"/>
    <path d="M84 52h18l-3 18a6 6 0 01-12 0z" fill="${SAND}"/><path d="M93 76v12M86 88h14"/>
    <path d="M78 44l2-6M84 44l3-5M74 45l-3-5" stroke="${TAUPE}"/>`),
  camera: wrap(`${blob}
    <rect x="46" y="40" width="68" height="44" rx="8" fill="${WHITE}"/><path d="M62 40l5-8h26l5 8"/>
    <circle cx="80" cy="62" r="14" fill="${SAND}"/><circle cx="80" cy="62" r="7" fill="${WHITE}"/><circle cx="104" cy="48" r="2" fill="${INK}"/>`),
  taco: wrap(`${blob}
    <path d="M40 80a40 40 0 0180 0z" fill="${SAND}"/>
    <path d="M48 70c6-8 12-4 18-10s14-2 18-8 14 0 20 6" stroke="${TAUPE}"/>
    <path d="M52 62c4 2 8 0 10-3M96 60c3 3 7 4 10 2" stroke="${INK}"/>
    <path d="M40 80h80" />`),
  coffee: wrap(`${blob}
    <path d="M52 52h44v18a20 20 0 01-20 20h-4a20 20 0 01-20-20z" fill="${WHITE}"/>
    <path d="M96 58h6a8 8 0 010 16h-8"/><path d="M44 92h60" stroke="${TAUPE}"/>
    <path d="M66 44c-4-6 4-8 0-14M78 44c-4-6 4-8 0-14" stroke="${TAUPE}"/>`),
  laptop: wrap(`${blob}
    <rect x="50" y="34" width="60" height="40" rx="3" fill="${WHITE}"/><path d="M40 80h80l-6 8H46z" fill="${SAND}"/>
    <path d="M58 46h30M58 54h40M58 62h22" stroke="${TAUPE}"/>`),
  clock: wrap(`${blob}
    <circle cx="80" cy="58" r="28" fill="${WHITE}"/><path d="M80 40v18l12 8"/><circle cx="80" cy="58" r="2" fill="${INK}"/>
    <path d="M66 26l-8-6M94 26l8-6" stroke="${TAUPE}"/>`),
  train: wrap(`${blob}
    <rect x="52" y="30" width="56" height="52" rx="10" fill="${WHITE}"/><rect x="60" y="40" width="40" height="18" rx="3" fill="${SAND}"/>
    <circle cx="66" cy="70" r="3"/><circle cx="94" cy="70" r="3"/><path d="M60 82l-8 10M100 82l8 10M40 94h80" stroke="${TAUPE}"/>`),
  burger: wrap(`${blob}
    <path d="M48 56a32 20 0 0164 0z" fill="${SAND}"/><path d="M46 62h68" stroke="${TAUPE}" stroke-width="3"/>
    <rect x="46" y="66" width="68" height="8" rx="4" fill="${INK}" stroke="none"/><path d="M48 78h64a0 0 0 010 0v2a8 8 0 01-8 8H56a8 8 0 01-8-8z" fill="${SAND}"/>
    <path d="M64 46h2M78 42h2M92 46h2" stroke="${WHITE}" stroke-width="2"/>`),
  drink: wrap(`${blob}
    <path d="M60 34h40l-6 54H66z" fill="${WHITE}"/><path d="M62 50h36" stroke="${TAUPE}"/><path d="M88 34l8-14" />
    <rect x="70" y="58" width="8" height="8" rx="1" fill="${BEIGE}"/><rect x="82" y="66" width="8" height="8" rx="1" fill="${BEIGE}"/>`),
  check: wrap(`${blob}
    <path d="M58 26h44v64l-6-4-6 4-6-4-6 4-6-4-6 4-8-4z" fill="${WHITE}"/>
    <path d="M66 40h28M66 50h20M66 60h24" stroke="${TAUPE}"/><path d="M66 74h28"/>`),
  box: wrap(`${blob}
    <path d="M50 50h60l-6 36H56z" fill="${WHITE}"/><path d="M50 50l10-12h40l10 12" fill="${SAND}"/><path d="M80 38v-8M74 30h12" stroke="${TAUPE}"/>`),
  phone: wrap(`${blob}
    <rect x="62" y="24" width="36" height="68" rx="7" fill="${WHITE}"/><path d="M74 30h12" stroke="${TAUPE}"/>
    <rect x="68" y="40" width="22" height="9" rx="4" fill="${SAND}" stroke="none"/><rect x="72" y="54" width="20" height="9" rx="4" fill="${BEIGE}" stroke="none"/><circle cx="80" cy="84" r="2.5"/>`),
  lake: wrap(`${blob}
    <circle cx="112" cy="34" r="9" fill="${WHITE}"/>
    <path d="M24 78l30-36 18 20 16-24 30 40z" fill="${SAND}"/><path d="M80 38l6 8M52 44l6 8" stroke="${WHITE}" stroke-width="2"/>
    <path d="M24 82h112" /><path d="M40 90h30M86 90h40M56 98h28" stroke="${TAUPE}"/>`),
  hike: wrap(`${blob}
    <path d="M30 88l34-44 20 22 14-14 32 36z" fill="${SAND}"/><path d="M64 44v-14l12 5-12 5" fill="${WHITE}"/>
    <path d="M40 94h80" stroke="${TAUPE}"/>`),
  market: wrap(`${blob}
    <path d="M44 44h72l-6-14H50z" fill="${SAND}"/><path d="M44 44v42M116 44v42"/>
    <path d="M54 72h52v14H54z" fill="${WHITE}"/><circle cx="66" cy="66" r="7" fill="${SAND}"/><circle cx="80" cy="64" r="8" fill="${BEIGE}"/><circle cx="94" cy="66" r="7" fill="${SAND}"/>`),
  movie: wrap(`${blob}
    <rect x="46" y="44" width="68" height="42" rx="3" fill="${WHITE}"/><path d="M46 44l6-14 62 4-4 10" fill="${SAND}"/>
    <path d="M60 32l-2 12M76 33l-2 11M92 34l-2 10" stroke="${INK}"/><path d="M56 60h48M56 70h30" stroke="${TAUPE}"/>`),
  home: wrap(`${blob}
    <path d="M50 56l30-24 30 24v34H50z" fill="${WHITE}"/><path d="M72 90V70h16v20" fill="${SAND}"/><path d="M58 60h10v10H58zM92 60h10v10H92z" stroke="${TAUPE}"/>`),
};

// Couvertures de thème (plus larges)
export function cover(key) {
  const art = ART[key] || ART.city;
  return art.replace('viewBox="0 0 160 110"', 'viewBox="-40 0 240 110"');
}

// Images de chaque dialogue : une couverture et des petites images insérées après certaines répliques.
// Un pack de semaines peut fournir discover.cover et discover.pics ({ "3": "city" }).
export const SCENES = {
  1: { cover: 'party', pics: { 3: 'city', 17: 'camera', 18: 'lake', 20: 'taco', 23: 'phone' } },
  2: { cover: 'coffee', pics: { 4: 'laptop', 9: 'phone', 15: 'train', 20: 'lake', 22: 'clock' } },
  3: { cover: 'burger', pics: { 5: 'drink', 22: 'burger', 24: 'check', 27: 'box' } },
  4: { cover: 'lake', pics: { 8: ['hike', 'market'], 11: 'camera', 15: 'movie', 24: 'phone' } },
};
export function sceneFor(week, discover) {
  const base = SCENES[week] || {};
  return { cover: discover.cover || base.cover || 'city', pics: discover.pics || base.pics || {} };
}
