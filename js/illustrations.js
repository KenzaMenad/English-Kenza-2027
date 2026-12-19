// Illustrations originales en aplats colorés (style « flat »), dessinées pour l'app.
// Exception voulue à la palette de l'interface : seules les images des dialogues sont en couleur.
const O = '#2E2A3B'; // contour
const C = {
  red: '#E85D5D', red2: '#C94545', teal: '#4ECDC4', teal2: '#2FA9A1', yellow: '#FFD166', orange: '#F4A261', brown: '#A0643C',
  brown2: '#7A4A2B', green: '#6BBF59', green2: '#4E9A3E', sky: '#BFE6F7', sky2: '#8FD0EE', navy: '#2F3E55', pink: '#F7A1C4',
  cream: '#FFF4E0', white: '#FFFFFF', grey: '#D9DEE6', night: '#3B3F6B', purple: '#9B8CE0', sand: '#F3D9A4', water: '#5BB8E0',
};
const svg = (vb, inner) => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" stroke="${O}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" role="img" aria-hidden="true">${inner}</svg>`;
const S = inner => svg('0 0 160 110', inner);
const L = inner => svg('0 0 320 180', inner);
const sign = (x, y, w, h, fill, text, color = C.white, size = 13) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2.6}" fill="${fill}"/><text x="${x + w / 2}" y="${y + h / 2 + size * 0.36}" text-anchor="middle" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="${size}" fill="${color}" stroke="none" letter-spacing="1">${text}</text>`;
const person = (x, y, shirt, hair, skin = '#F1C7A5', flip = false) => `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}">
  <path d="M-16 46c0-18 7-26 16-26s16 8 16 26z" fill="${shirt}"/>
  <circle cx="0" cy="8" r="11" fill="${skin}"/>
  <path d="M-11 6c0-9 5-13 11-13s12 4 11 13c-3-4-8-6-12-6s-7 2-10 6z" fill="${hair}"/>
  <circle cx="4" cy="9" r="1.2" fill="${O}" stroke="none"/><path d="M2 14c2 1 4 1 5-1" stroke-width="1.5" fill="none"/></g>`;
const cup = (x, y, fill) => `<path d="M${x} ${y}h12l-2 12h-8z" fill="${fill}"/>`;
const tree = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-2" y="18" width="4" height="10" fill="${C.brown}"/><path d="M0-6l14 26h-28z" fill="${C.green2}"/><path d="M0-16l10 18h-20z" fill="${C.green}"/></g>`;

export const ART = {
  city: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <circle cx="128" cy="24" r="10" fill="${C.yellow}"/>
    <rect x="16" y="44" width="24" height="56" fill="${C.purple}"/><rect x="40" y="26" width="26" height="74" fill="${C.teal}"/><path d="M53 26V12M49 12h8" />
    <rect x="66" y="50" width="22" height="50" fill="${C.orange}"/><rect x="88" y="34" width="26" height="66" fill="${C.red}"/><rect x="114" y="56" width="30" height="44" fill="${C.yellow}"/>
    ${[0, 1, 2, 3, 4].map(r => `<rect x="45" y="${32 + r * 12}" width="6" height="6" fill="${C.cream}" stroke-width="1.5"/><rect x="55" y="${32 + r * 12}" width="6" height="6" fill="${C.cream}" stroke-width="1.5"/><rect x="93" y="${40 + r * 11}" width="6" height="6" fill="${C.cream}" stroke-width="1.5"/><rect x="103" y="${40 + r * 11}" width="6" height="6" fill="${C.cream}" stroke-width="1.5"/>`).join('')}
    <rect x="20" y="52" width="16" height="4" fill="${C.cream}" stroke-width="1.5"/><rect x="20" y="64" width="16" height="4" fill="${C.cream}" stroke-width="1.5"/>
    <rect x="2" y="98" width="156" height="10" fill="${C.green}" stroke="none"/><path d="M2 100h156"/>`),
  party: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.night}"/>
    <path d="M6 16c25 14 50 14 74 4s50-10 74 4" fill="none" stroke="${C.cream}" stroke-width="1.5"/>
    ${[18, 36, 54, 72, 90, 108, 126, 144].map((x, i) => `<circle cx="${x}" cy="${20 + (i % 3) * 2}" r="4" fill="${[C.yellow, C.pink, C.teal, C.orange][i % 4]}" stroke-width="1.5"/>`).join('')}
    ${sign(46, 30, 68, 16, C.pink, 'PARTY', C.white, 11)}
    ${person(54, 60, C.teal, C.brown2)}${person(106, 60, C.red, C.navy, '#C98F6B', true)}
    <rect x="2" y="104" width="156" height="4" fill="${C.brown}" stroke="none"/>`),
  camera: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <rect x="34" y="34" width="92" height="56" rx="10" fill="${C.navy}"/><path d="M58 34l6-12h32l6 12z" fill="${C.grey}"/>
    <rect x="34" y="48" width="92" height="10" fill="${C.brown}" stroke-width="1.5"/>
    <circle cx="80" cy="62" r="20" fill="${C.grey}"/><circle cx="80" cy="62" r="13" fill="${C.sky2}"/><circle cx="75" cy="57" r="4" fill="${C.white}" stroke="none"/>
    <rect x="104" y="40" width="14" height="6" rx="2" fill="${C.yellow}"/><circle cx="44" cy="42" r="3" fill="${C.red}"/>`),
  taco: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <rect x="24" y="30" width="112" height="74" fill="${C.orange}"/>
    <path d="M18 30h124l-6 14H24z" fill="${C.red}"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M${24 + i * 16} 44a8 8 0 0016 0" fill="${i % 2 ? C.white : C.green}"/>`).join('')}
    ${sign(46, 12, 68, 18, C.yellow, 'TACOS', C.red2, 12)}
    <rect x="34" y="58" width="24" height="46" fill="${C.navy}"/><circle cx="53" cy="82" r="2" fill="${C.yellow}"/>
    <rect x="68" y="58" width="58" height="30" fill="${C.sky2}"/>
    <path d="M78 82a14 14 0 0128 0z" fill="${C.yellow}"/><path d="M81 78c4-5 8-1 12-5s8 0 10 3" stroke="${C.green2}" fill="none"/><path d="M84 75l3-2M96 72l3 2" stroke="${C.red}"/>
    <path d="M100 86a12 12 0 0124 0z" fill="${C.yellow}"/>`),
  coffee: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <path d="M52 44h48v24a20 20 0 01-20 20h-8a20 20 0 01-20-20z" fill="${C.red}"/><rect x="52" y="44" width="48" height="8" fill="${C.white}"/>
    <path d="M100 52h6a10 10 0 010 20h-8" fill="none"/><ellipse cx="76" cy="94" rx="38" ry="6" fill="${C.teal}"/>
    <path d="M66 36c-5-7 5-9 0-18M78 36c-5-7 5-9 0-18M90 36c-5-7 5-9 0-18" stroke="${C.brown}" fill="none"/>
    <path d="M118 92c4-10 14-10 18 0z" fill="${C.brown2}"/><path d="M122 86c2-4 8-4 10 0" fill="none"/>`),
  laptop: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <rect x="38" y="22" width="84" height="56" rx="5" fill="${C.navy}"/><rect x="44" y="28" width="72" height="44" fill="${C.white}" stroke-width="1.5"/>
    <rect x="50" y="56" width="8" height="12" fill="${C.teal}" stroke-width="1.5"/><rect x="62" y="48" width="8" height="20" fill="${C.orange}" stroke-width="1.5"/><rect x="74" y="40" width="8" height="28" fill="${C.red}" stroke-width="1.5"/>
    <path d="M90 36h20M90 44h16M90 52h20" stroke="${C.grey}" stroke-width="3"/>
    <path d="M26 80h108l-8 10H34z" fill="${C.grey}"/>
    <path d="M128 66h14v18h-14z" fill="${C.cream}"/><path d="M142 70h4v8h-4" fill="none"/>`),
  clock: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <circle cx="80" cy="56" r="36" fill="${C.red}"/><circle cx="80" cy="56" r="28" fill="${C.white}"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(i => { const a = i * Math.PI / 6; return `<path d="M${80 + Math.sin(a) * 23} ${56 - Math.cos(a) * 23}L${80 + Math.sin(a) * 26} ${56 - Math.cos(a) * 26}" stroke-width="1.5"/>`; }).join('')}
    <path d="M80 56V38M80 56l13 8" stroke-width="3"/><circle cx="80" cy="56" r="3" fill="${O}"/>
    <circle cx="58" cy="22" r="8" fill="${C.yellow}"/><circle cx="102" cy="22" r="8" fill="${C.yellow}"/><path d="M60 90l-6 10M100 90l6 10" stroke-width="3"/>`),
  train: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <path d="M2 84h156" stroke-width="2"/>${[10, 30, 50, 70, 90, 110, 130, 150].map(x => `<path d="M${x} 84v20" stroke-width="2"/>`).join('')}<path d="M2 92h156" />
    <rect x="16" y="34" width="128" height="40" rx="8" fill="${C.grey}"/><rect x="16" y="60" width="128" height="6" fill="${C.red}" stroke-width="1.5"/>
    ${[24, 52, 80, 108].map(x => `<rect x="${x}" y="40" width="22" height="14" rx="2" fill="${C.sky2}" stroke-width="1.5"/>`).join('')}
    <rect x="130" y="40" width="10" height="20" fill="${C.navy}" stroke-width="1.5"/><circle cx="36" cy="78" r="5" fill="${C.navy}"/><circle cx="124" cy="78" r="5" fill="${C.navy}"/>`),
  burger: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <ellipse cx="80" cy="96" rx="58" ry="7" fill="${C.white}"/>
    <path d="M40 58a40 26 0 0180 0z" fill="${C.orange}"/>${[56, 70, 84, 98, 64, 90].map((x, i) => `<ellipse cx="${x}" cy="${i < 4 ? 44 : 38}" rx="2.4" ry="1.4" fill="${C.cream}" stroke="none"/>`).join('')}
    <path d="M36 60c8 6 14-2 22 4s14-2 22 4 14-2 22 4 12-2 18-6v4H36z" fill="${C.green}"/>
    <rect x="38" y="66" width="84" height="6" fill="${C.yellow}" stroke-width="1.5"/>
    <rect x="36" y="72" width="88" height="10" rx="5" fill="${C.brown2}"/>
    <path d="M40 82h80v4a8 8 0 01-8 8H48a8 8 0 01-8-8z" fill="${C.orange}"/>
    <path d="M128 92l4-34M136 92l2-30M144 92l-2-32" stroke="${C.yellow}" stroke-width="5"/><path d="M124 64h24l-4 30h-16z" fill="${C.red}"/>`),
  drink: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <path d="M38 30h34l-5 64H43z" fill="${C.white}"/><path d="M40 46h30l-4 48H44z" fill="${C.brown}"/>
    <rect x="46" y="52" width="9" height="9" rx="2" fill="${C.cream}" stroke-width="1.5" opacity=".9"/><rect x="56" y="64" width="9" height="9" rx="2" fill="${C.cream}" stroke-width="1.5"/>
    <path d="M62 30l8-18" stroke-width="3" stroke="${C.red}"/><circle cx="70" cy="34" r="7" fill="${C.yellow}"/>
    <path d="M88 30h34l-5 64H93z" fill="${C.white}"/><path d="M90 42h30l-4 52H94z" fill="${C.yellow}"/>
    <path d="M110 30l-6-18" stroke-width="3" stroke="${C.teal}"/><circle cx="96" cy="58" r="6" fill="${C.cream}" stroke-width="1.5"/><path d="M118 30a8 8 0 11-12 0" fill="${C.yellow}"/>`),
  check: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <rect x="22" y="20" width="56" height="78" rx="4" fill="${C.navy}"/><path d="M30 34h40M30 46h28M30 58h34" stroke="${C.grey}" stroke-width="3"/>
    <path d="M62 14h52v86l-6-4-7 4-7-4-7 4-7-4-7 4-6-4-5 4z" fill="${C.white}"/>
    <text x="88" y="32" text-anchor="middle" font-family="Arial Black, Arial" font-size="11" fill="${O}" stroke="none">CHECK</text>
    <path d="M72 44h26M72 54h20M72 64h24" stroke="${C.grey}" stroke-width="3"/><path d="M104 44h4M104 54h4M104 64h4" stroke="${C.grey}" stroke-width="3"/>
    <path d="M72 76h36"/><text x="106" y="90" text-anchor="end" font-family="Arial Black, Arial" font-size="12" fill="${C.green2}" stroke="none">$42</text>
    <circle cx="130" cy="80" r="12" fill="${C.yellow}"/><text x="130" y="85" text-anchor="middle" font-family="Arial Black, Arial" font-size="13" fill="${C.brown2}" stroke="none">$</text>`),
  box: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <path d="M44 50h72l-8 48H52z" fill="${C.white}"/><path d="M40 50l14-18h52l14 18z" fill="${C.grey}"/>
    <path d="M80 32v-8" /><path d="M66 24c4-10 24-10 28 0" fill="none" stroke-width="3" stroke="${C.navy}"/>
    ${sign(56, 64, 48, 16, C.red, 'TO GO', C.white, 9)}
    <path d="M128 96c0-14 6-22 12-22s12 8 12 22z" fill="${C.orange}"/>`),
  phone: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <rect x="54" y="10" width="52" height="92" rx="9" fill="${C.navy}"/><rect x="59" y="20" width="42" height="72" rx="3" fill="${C.white}" stroke-width="1.5"/>
    <rect x="62" y="28" width="26" height="10" rx="5" fill="${C.grey}" stroke="none"/><rect x="72" y="44" width="26" height="10" rx="5" fill="${C.teal}" stroke="none"/>
    <rect x="62" y="60" width="20" height="10" rx="5" fill="${C.grey}" stroke="none"/><rect x="70" y="76" width="28" height="10" rx="5" fill="${C.teal}" stroke="none"/>
    <path d="M118 30c8 0 14 6 14 13s-6 13-14 13h-2l-6 6v-7c-4-2-6-7-6-12 0-7 6-13 14-13z" fill="${C.pink}"/><path d="M113 44h10" stroke="${C.white}" stroke-width="3"/>
    <path d="M26 66l6-6 6 6-6 6z" fill="${C.yellow}"/>`),
  lake: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.orange}"/>
    <rect x="2" y="2" width="156" height="40" rx="14" fill="${C.pink}" stroke="none"/>
    <circle cx="80" cy="64" r="20" fill="${C.yellow}"/>
    <rect x="2" y="64" width="156" height="44" fill="${C.water}"/><path d="M2 64h156"/>
    <path d="M62 74h36M68 82h24M74 90h12" stroke="${C.yellow}" stroke-width="3"/>
    <path d="M8 64l20-16 16 16zM124 64l14-12 18 12z" fill="${C.navy}"/>
    <path d="M16 106V70" stroke-width="2"/><rect x="2" y="98" width="156" height="10" rx="0" fill="${C.sand}" stroke="none"/>`),
  hike: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <circle cx="130" cy="24" r="9" fill="${C.yellow}"/>
    <path d="M6 96l44-58 26 32 18-20 58 46z" fill="${C.purple}"/><path d="M50 38l-10 14 6-2 4 6 4-6 6 2z" fill="${C.white}" stroke-width="1.5"/>
    <rect x="2" y="88" width="156" height="20" fill="${C.green}"/><path d="M2 88h156"/>
    <path d="M60 108c10-8 30-10 40-20" stroke="${C.sand}" stroke-width="6" fill="none"/>
    ${tree(22, 70, 0.8)}${tree(138, 68, 0.9)}
    <path d="M94 70v-22" /><path d="M94 48l14 5-14 5" fill="${C.red}"/>`),
  market: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.cream}"/>
    <path d="M18 40h124l-8-20H26z" fill="${C.red}"/>${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${18 + i * 20.6} 40a10.3 8 0 0020.6 0" fill="${i % 2 ? C.white : C.red}"/>`).join('')}
    ${sign(48, 6, 64, 14, C.green2, 'MARKET', C.white, 9)}
    <path d="M24 48v56M136 48v56" stroke-width="3"/>
    <rect x="24" y="76" width="112" height="28" fill="${C.brown}"/><path d="M24 84h112" stroke-width="1.5"/>
    ${[36, 52, 68].map(x => `<circle cx="${x}" cy="70" r="8" fill="${C.red}"/>`).join('')}${[88, 102, 116].map(x => `<circle cx="${x}" cy="70" r="8" fill="${C.orange}"/>`).join('')}
    <path d="M36 62l2-4M52 62l2-4M68 62l2-4" stroke="${C.green2}"/>
    <path d="M126 62c4-10 10-12 12-12-2 6-4 12-12 12z" fill="${C.green}"/>`),
  movie: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.night}"/>
    ${[12, 30, 120, 146].map((x, i) => `<circle cx="${x}" cy="${14 + i % 2 * 8}" r="1.5" fill="${C.yellow}" stroke="none"/>`).join('')}
    <rect x="26" y="40" width="108" height="64" fill="${C.red}"/>
    ${sign(36, 16, 88, 22, C.yellow, 'CINEMA', C.red2, 13)}
    ${[40, 52, 64, 76, 88, 100, 112, 124].map(x => `<circle cx="${x}" cy="44" r="2" fill="${C.yellow}" stroke="none"/>`).join('')}
    <rect x="40" y="54" width="34" height="24" fill="${C.cream}" stroke-width="1.5"/><path d="M46 62h22M46 70h14" stroke="${C.grey}" stroke-width="3"/>
    <rect x="86" y="54" width="34" height="24" fill="${C.cream}" stroke-width="1.5"/><path d="M92 62h22M92 70h14" stroke="${C.grey}" stroke-width="3"/>
    <rect x="64" y="82" width="32" height="22" fill="${C.navy}"/><path d="M80 82v22"/>`),
  home: S(`<rect x="2" y="2" width="156" height="106" rx="14" fill="${C.sky}"/>
    <path d="M42 54l38-30 38 30v46H42z" fill="${C.cream}"/><path d="M34 56l46-38 46 38" fill="none" stroke="${C.red}" stroke-width="6"/>
    <rect x="70" y="72" width="20" height="28" fill="${C.teal}"/><rect x="50" y="62" width="14" height="14" fill="${C.sky2}" stroke-width="1.5"/><rect x="96" y="62" width="14" height="14" fill="${C.sky2}" stroke-width="1.5"/>
    <rect x="2" y="98" width="156" height="10" fill="${C.green}" stroke="none"/>`),
};

// Couvertures : grandes scènes qui posent le décor du dialogue.
export const COVERS = {
  party: L(`<rect width="320" height="180" fill="${C.night}" stroke="none"/>
    <rect x="200" y="22" width="90" height="70" rx="4" fill="#25284A"/><path d="M245 22v70M200 57h90" stroke-width="2"/>
    <circle cx="226" cy="40" r="7" fill="${C.cream}" stroke="none"/>${[[214, 76], [262, 36], [276, 70], [252, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${C.yellow}" stroke="none"/>`).join('')}
    <path d="M0 14c50 22 100 22 160 8s110-12 160 6" fill="none" stroke="${C.cream}" stroke-width="1.5"/>
    ${Array.from({ length: 13 }, (_, i) => `<circle cx="${12 + i * 25}" cy="${20 + Math.sin(i) * 4}" r="5" fill="${[C.yellow, C.pink, C.teal, C.orange][i % 4]}" stroke-width="1.5"/>`).join('')}
    ${sign(40, 38, 120, 26, C.pink, 'WELCOME!', C.white, 15)}
    <rect x="0" y="150" width="320" height="30" fill="${C.brown}" stroke="none"/><path d="M0 150h320" />
    <rect x="128" y="112" width="70" height="40" rx="4" fill="${C.cream}"/><path d="M128 124h70" />
    <path d="M140 112l4-14h8l4 14M170 112v-16h10v16" fill="${C.red}"/><ellipse cx="186" cy="110" rx="9" ry="4" fill="${C.yellow}"/>
    ${person(90, 104, C.teal, C.brown2)}${person(236, 104, C.red, C.navy, '#C98F6B', true)}
    <path d="M106 128l10-8" stroke-width="3"/><path d="M112 112h10l-2 10h-6z" fill="${C.orange}"/>
    <path d="M220 128l-10-8" stroke-width="3"/><path d="M200 112h10l-2 10h-6z" fill="${C.yellow}"/>
    <text x="160" y="102" text-anchor="middle" font-family="Arial" font-size="18" fill="${C.yellow}" stroke="none">♪</text>`),
  coffee: L(`<rect width="320" height="180" fill="${C.sky}" stroke="none"/>
    <circle cx="282" cy="30" r="14" fill="${C.yellow}"/>
    <rect x="50" y="40" width="220" height="130" fill="${C.cream}"/>
    <path d="M40 72h240l-10-22H50z" fill="${C.teal}"/>${Array.from({ length: 10 }, (_, i) => `<path d="M${40 + i * 24} 72a12 9 0 0024 0" fill="${i % 2 ? C.white : C.teal}"/>`).join('')}
    ${sign(100, 14, 120, 30, C.brown2, 'COFFEE', C.cream, 18)}
    <rect x="66" y="96" width="44" height="74" fill="${C.brown}"/><circle cx="102" cy="134" r="3" fill="${C.yellow}"/>${sign(72, 104, 32, 12, C.white, 'OPEN', C.teal2, 7)}
    <rect x="128" y="94" width="126" height="56" rx="4" fill="${C.sky2}"/><path d="M191 94v56" />
    ${[142, 162, 206, 226].map((x, i) => `${cup(x, 128, [C.red, C.white, C.yellow, C.white][i])}`).join('')}
    <path d="M128 140h126" /><path d="M150 118c-3-5 3-6 0-11M214 118c-3-5 3-6 0-11" stroke="${C.white}" fill="none"/>
    <rect x="0" y="168" width="320" height="12" fill="${C.grey}" stroke="none"/><path d="M0 170h320"/>
    <rect x="268" y="132" width="26" height="36" fill="${C.orange}"/><path d="M262 132c4-22 34-22 38 0z" fill="${C.green}"/>
    <rect x="12" y="140" width="26" height="28" fill="${C.red}"/><path d="M8 140c2-18 32-18 34 0z" fill="${C.green2}"/>`),
  burger: L(`<rect width="320" height="180" fill="${C.sky}" stroke="none"/>
    <rect x="30" y="56" width="260" height="114" rx="6" fill="${C.white}"/><rect x="30" y="56" width="260" height="22" fill="${C.red}"/>
    ${Array.from({ length: 13 }, (_, i) => `<rect x="${30 + i * 20}" y="150" width="10" height="10" fill="${C.red}" stroke="none"/>`).join('')}<path d="M30 150h260M30 160h260" stroke-width="1.5"/>
    ${sign(96, 14, 128, 34, C.teal, 'DINER', C.white, 22)}<path d="M120 48v8M200 48v8" />
    <rect x="48" y="88" width="160" height="50" rx="4" fill="${C.sky2}"/><path d="M101 88v50M154 88v50" />
    ${person(74, 94, C.yellow, C.brown2)}${person(128, 94, C.purple, C.orange, '#C98F6B', true)}
    <rect x="48" y="122" width="160" height="16" fill="${C.red2}"/>
    <rect x="222" y="88" width="50" height="82" fill="${C.navy}"/>${sign(228, 100, 38, 14, C.yellow, 'OPEN', C.red2, 8)}
    <path d="M168 118a16 10 0 0132 0z" fill="${C.orange}"/><rect x="167" y="118" width="34" height="5" fill="${C.brown2}" stroke-width="1.5"/><path d="M168 123h32v3a4 4 0 01-4 4h-24a4 4 0 01-4-4z" fill="${C.orange}"/>
    <rect x="0" y="168" width="320" height="12" fill="${C.grey}" stroke="none"/><path d="M0 170h320"/>`),
  lake: L(`<rect width="320" height="180" fill="${C.sky}" stroke="none"/>
    <circle cx="250" cy="36" r="16" fill="${C.yellow}"/><path d="M40 36c6-8 18-8 22 0 8-2 14 4 10 8H34c-4-4 0-10 6-8z" fill="${C.white}" stroke-width="1.5"/>
    <path d="M0 110l60-62 40 40 40-52 70 74 50-40 60 40z" fill="${C.purple}"/><path d="M140 36l-12 16 6-2 6 7 6-7 6 2z" fill="${C.white}" stroke-width="1.5"/><path d="M60 48l-9 10 5-1 4 5 4-5 5 1z" fill="${C.white}" stroke-width="1.5"/>
    <rect x="0" y="106" width="320" height="40" fill="${C.water}"/><path d="M0 106h320"/>
    <path d="M30 118h40M120 126h50M220 116h40M250 134h30" stroke="${C.white}" stroke-width="2.5"/>
    <path d="M150 116h50l-6 8h-38z" fill="${C.red}"/><path d="M175 116v-14M170 102l10 4"/>
    <rect x="0" y="142" width="320" height="38" fill="${C.green}"/><path d="M0 142h320"/>
    ${tree(26, 122)}${tree(54, 128, 0.8)}${tree(292, 120)}${tree(266, 130, 0.75)}
    <path d="M90 164h56l-6-14H100z" fill="${C.red}"/><rect x="86" y="160" width="66" height="12" rx="4" fill="${C.red}"/><circle cx="102" cy="172" r="6" fill="${C.navy}"/><circle cx="138" cy="172" r="6" fill="${C.navy}"/><rect x="104" y="152" width="14" height="8" fill="${C.sky2}" stroke-width="1.5"/><rect x="122" y="152" width="14" height="8" fill="${C.sky2}" stroke-width="1.5"/>
    <path d="M200 176c10-10 40-14 60-30" stroke="${C.sand}" stroke-width="7" fill="none"/>`),
};

// Couverture d'un thème : une scène dédiée si elle existe, sinon la petite image en grand.
export function cover(key) { return COVERS[key] || ART[key] || ART.city; }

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
