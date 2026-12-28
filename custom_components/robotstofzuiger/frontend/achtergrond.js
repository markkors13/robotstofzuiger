// Achtergrond van het paneel Robotstofzuiger: De witte robot met dock op een houten vloer.
// Een getekende afbeelding (SVG) achter de kop en de tabbladen, die onderaan
// overloopt in de achtergrondkleur. Schuift mee met de inhoud.

const VOORVOEGSEL = "rs";
// Vanaf deze x staat het onderwerp; op een smal scherm is alleen dat deel te zien.
const FOCUS = 530;
const LICHT = {base:'#f2ebe0',sky:['#9dbab9','#b0c8c5','#c0d3cf']};
const DONKER = {base:'#171411',sky:['#1b2627','#243334','#2b3b3b']};

// De tekening is 1180 breed; de grond (y = 300) komt vlak boven de eerste kaart.
const BREEDTE = 1180;
const GROND = 300;
// Hoogte van de tekening die onder de tabbladen zichtbaar blijft.
const ZICHTBAAR = 240;

// -- tekenhulpjes -----------------------------------------------------------

const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const seed=(i,m)=>((i*7919+i*i*131)%m);
const grad=(id,a,b,c)=>`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"></stop>${c?`<stop offset=".6" stop-color="${b}"></stop>`:''}<stop offset="1" stop-color="${c||b}"></stop></linearGradient>`;
const R=(x,y,w,h,f,r=0,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${e}></rect>`;
const P=(d,f,e='')=>`<path d="${d}" fill="${f}" ${e}></path>`;
const L=(d,s,w=2,e='')=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${e}></path>`;
const C=(x,y,r,f,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}></circle>`;
const E=(x,y,a,b,f,e='')=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${e}></ellipse>`;

// -- tekening (d: donker) ---------------------------------------------------

function teken(d) {const vl=d?'#4d3625':'#d9ab76',vn=d?'#3b291c':'#bf8f5c',wit=d?'#d5dadb':'#ffffff';
 return R(-10,176,1200,18,d?'#4a5a59':'#ffffff')+R(-10,193,1200,3,'#000',0,'opacity=".18"')
 +P('M-10 196H1190V540H-10Z',vl)+rep(25,i=>{const x=-200+i*66;return L(`M${590+(x-590)*.62} 196L${590+(x-590)*1.5} 420`,vn,1.6)})+rep(16,i=>{const y=206+seed(i+4,100),x=seed(i+9,1100);return L(`M${x} ${y}h40`,vn,1.4,'opacity=".7"')})
 +P('M1010 226C900 214 520 208 300 222S150 262 330 268S640 258 700 260L700 298C600 300 420 300 280 296S10 262 130 220S800 184 1010 206Z',d?'#8a6747':'#f4d6ab','opacity=".85"')
 +E(975,226,104,9,'#000','opacity=".2"')
 +`<g transform="translate(902 72)">`
 +P('M130 8L156 -4V138L130 152Z',d?'#8b9598':'#c3cacc')+P('M130 70L156 58V61L130 73Z',d?'#6d7679':'#a3abae')
 +P('M4 8L32 -8H156L130 8Z',d?'#c4cbcd':'#f4f6f6')+L('M67 8L94 -8M4 8L32 -8H156',d?'#8b9598':'#bcc4c6',1.4)
 +R(6,100,122,54,d?'#23292c':'#343b3e',3)+R(18,108,98,40,d?'#14181a':'#23292c',4)
 +R(0,96,9,58,d?'#b4bcbe':'#e6eaea',2)+R(121,96,9,58,d?'#a5adb0':'#d9dedf',2)
 +R(0,4,130,62,wit,8)+R(0,4,130,62,'url(#dockglans)',8)+R(50,53,30,2.4,d?'#8b9598':'#b3bbbd',1.2)
 +R(0,65,130,5,d?'#596265':'#8d9699')+R(0,69,130,46,d?'#c6cdcf':'#f6f8f8',8)+R(0,111,130,5,'#000',2,'opacity=".12"')
 +P('M-4 148H134L148 166H-18Z',d?'#9ba4a7':'#dfe4e5')+rep(3,i=>L(`M${-4-i*4} ${152+i*4.5}H${134+i*4}`,d?'#838c8f':'#c2c9cb',1.4))
 +'</g>'+`<defs><linearGradient id="dockglans" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".6"></stop><stop offset="1" stop-color="#8fa0a5" stop-opacity=".28"></stop></linearGradient></defs>`
 +'<g transform="translate(-60 -20)">'+E(806,292,100,16,'#000','opacity=".28"')
 +L('M728 284l-30 8M726 287l-18 18M731 290l-3 17',d?'#d8d2c8':'#454b4e',2.6)
 +P('M718 280C742 306 870 306 894 280L890 290C866 309 746 309 722 290Z','#20282b')
 +P('M712 254V274C712 306 900 306 900 274V254Z',d?'#aab2b4':'#dde2e3')+L('M712 262C716 294 896 294 900 262',d?'#8b9598':'#b9c1c3',1.4)
 +P('M770 282C792 287 820 287 842 282V294C820 299 792 299 770 294Z','#12171a')+C(792,290,3.6,'#3a4a55')+C(806,290.6,4.6,'#46606f')+C(806,290.6,1.8,'#a9d2e6')+C(821,290,3,'#3a4a55')
 +E(806,254,94,30,wit)+E(806,254,94,30,'none',`stroke="${d?'#99a2a5':'#c3cacc'}" stroke-width="1.6"`)+E(806,254.500,84,26,'none',`stroke="${d?'#b5bdbf':'#dfe4e5'}" stroke-width="1.6"`)
 +E(806,244,33,10.500,'#000','opacity=".14"')+P('M777 230V241C777 251 835 251 835 241V230Z',d?'#8d989b':'#b4bdc0')+P('M777 235C782 245 830 245 835 235V239C830 249 782 249 777 239Z','#2b3438')+E(806,230,29,9,d?'#e6eaea':'#fbfcfc')+E(806,230,20,6,'none',`stroke="${d?'#a5adb0':'#cfd6d8'}" stroke-width="1.4"`)
 +R(787,264,38,6.500,d?'#aab2b4':'#d3d9da',3.2)+C(795,267.200,1.6,'#3ddc84')+R(870,262,10,2.4,'#d6382f',1.2)+'</g>'
 +rep(16,i=>C(500+seed(i+2,130),232+seed(i+6,26)*.5+seed(i,9),1.5+i%3,d?'#b0926f':'#8a6a48'))}

function svg(donker) {
  const { base, sky } = donker ? DONKER : LICHT;
  // Randen: een strookje van de buitenkant uitgerekt, voor brede schermen.
  const rand = (id, x, naar) =>
    `<clipPath id="${id}"><rect x="${x}" y="-600" width="2" height="1400"></rect></clipPath>
     <g transform="translate(${naar} 0) scale(600 1)"><g clip-path="url(#${id})"><use href="#scene"></use></g></g>`;
  return `<svg aria-hidden="true" preserveAspectRatio="none">
    <defs>${grad("lucht", ...sky)}<linearGradient id="weg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${base}" stop-opacity="0"></stop><stop offset="1" stop-color="${base}"></stop></linearGradient></defs>
    ${rand("links", 0, -1199)}${rand("rechts", BREEDTE - 2, BREEDTE - 1 - (BREEDTE - 2) * 600)}
    <mask id="midden" maskUnits="userSpaceOnUse" x="-1" y="-600" width="${BREEDTE + 2}" height="1400"><rect x="-0.5" y="-600" width="${BREEDTE + 1}" height="1400" fill="#fff"></rect></mask>
    <g mask="url(#midden)"><g id="scene">${R(-10, -600, 1200, 540, sky[0])}${R(-10, -61, 1200, 371, "url(#lucht)")}${teken(donker)}
      ${R(-10, GROND, 1200, 170, "url(#weg)")}${R(-10, 469, 1200, 331, base)}</g></g>
  </svg>`
    // Eigen voorvoegsel, zodat de id's niet botsen met die van het paneel.
    .replace(/id="/g, 'id="ag-').replace(/url\(#/g, "url(#ag-").replace(/href="#/g, 'href="#ag-');
}

const CSS = `
  :host { position: relative; background: var(--ag-basis); }
  .achtergrond { position: absolute; top: 0; left: 0; right: 0; bottom: 0; overflow: hidden; pointer-events: none; }
  .achtergrond svg { display: block; will-change: transform, opacity; }
  .kop, .tabs, .scroll { position: relative; }
  .kop { background: none; color: var(--primary-text-color); }
  .titel { font-weight: 500; }
  .tabs { background: none; border-bottom: none; }
  .tabs button, .kaart, .tegel { background: color-mix(in srgb, var(--${VOORVOEGSEL}-kaart) 94%, transparent); }
  main { padding-top: var(--ag-ruimte); }
  /* Staat op de tekening in plaats van op een kaart. */
  main > .tussenkop:first-child { color: var(--primary-text-color); }
`;

export class Achtergrond {
  // paneel: het paneel zelf, met kop, tabbladen en .scroll al in de shadow root.
  constructor(paneel) {
    this._paneel = paneel;
    const root = paneel.shadowRoot;
    this._scroll = root.querySelector(".scroll");
    const stijl = document.createElement("style");
    stijl.textContent = CSS;
    this._vak = document.createElement("div");
    this._vak.className = "achtergrond";
    root.querySelector(".kop").before(stijl, this._vak);
    this._scroll.addEventListener("scroll", () => this._schuif(), { passive: true });
    new ResizeObserver(() => this._maat()).observe(this._scroll);
  }

  zetDonker(donker) {
    if (donker === this._donker) return;
    this._donker = donker;
    this._paneel.style.setProperty("--ag-basis", (donker ? DONKER : LICHT).base);
    this._vak.innerHTML = svg(donker);
    this._svg = this._vak.firstElementChild;
    this._maat();
  }

  _maat() {
    const breedte = this._vak.clientWidth;
    const hoogte = this._vak.clientHeight;
    if (!this._svg || !breedte || !hoogte) return;
    // Telefoon: 540 van de 1180 in beeld. Heel breed: iets groter. Laag scherm
    // (telefoon liggend): kleiner, zodat de kaarten in beeld blijven.
    const schaal = Math.min(
      breedte < 540 ? breedte / 540 : Math.min(1.25, Math.max(1, breedte / 1400)),
      Math.max(0.4, hoogte / 750),
    );
    const beeld = breedte / schaal;
    const links = beeld >= BREEDTE
      ? (BREEDTE - beeld) / 2
      : FOCUS * Math.min(1, (BREEDTE - beeld) / (BREEDTE - 540));
    const ruimte = Math.round(ZICHTBAAR * schaal);
    this._ruimte = ruimte;
    const grond = this._scroll.offsetTop + ruimte - 4 * schaal;
    const totaal = grond + 170 * schaal;
    this._svg.setAttribute("width", breedte);
    this._svg.setAttribute("height", totaal);
    this._svg.setAttribute("viewBox", `${links} ${GROND - grond / schaal} ${beeld} ${totaal / schaal}`);
    this._paneel.style.setProperty("--ag-ruimte", `${ruimte}px`);
    this._schuif();
  }

  _schuif() {
    if (!this._svg) return;
    const y = Math.max(0, this._scroll.scrollTop);
    this._svg.style.transform = `translateY(${-y}px)`;
    // Vervaagt onderweg, zodat de titel en losse tekst leesbaar blijven.
    this._svg.style.opacity = Math.max(0, 1 - y / (0.6 * this._ruimte)).toFixed(3);
  }
}
