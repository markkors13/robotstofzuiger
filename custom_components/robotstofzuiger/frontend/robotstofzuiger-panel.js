/*
 * Robotstofzuiger – zijbalkpaneel voor Home Assistant.
 *
 * Eén bestand zonder build-stap of externe bibliotheken. Welke entiteiten,
 * routines, kaarten en kamers er zijn komt uit de websocket-API
 * (`robotstofzuiger/data`); live waarden uit `hass.states`. Ontworpen voor de
 * telefoon eerst.
 */

const TABS = [
  ["status", "Status"],
  ["schoonmaken", "Acties"],
  ["onderhoud", "Onderhoud"],
  ["instellingen", "Instellingen"],
];
const VERVERS_MS = 5 * 60_000;
const BEVESTIG_MS = 4000;
const SCROLL_RUST_MS = 400;

// Wat er al geladen is, voor de volgende keer dat het paneel opent: HA maakt
// het paneel bij elk bezoek opnieuw aan. Zo staat alles er meteen en wordt
// alleen ververst wat verouderd is.
const GEHEUGEN = {};
const BEWAARD = ["_data"];

// -- vertalingen --------------------------------------------------------------

const STATUS = {
  starting: "Opstarten",
  charger_disconnected: "Lader los",
  idle: "Klaar voor gebruik",
  remote_control_active: "Op afstand bestuurd",
  cleaning: "Zuigt",
  returning_home: "Terug naar dock",
  manual_mode: "Handmatig",
  charging: "Laadt op",
  charging_problem: "Probleem met laden",
  paused: "Gepauzeerd",
  spot_cleaning: "Plek schoonmaken",
  error: "Fout",
  shutting_down: "Uitschakelen",
  updating: "Bijwerken",
  docking: "Koppelt aan dock",
  going_to_target: "Onderweg naar doel",
  zoned_cleaning: "Zone schoonmaken",
  segment_cleaning: "Kamers schoonmaken",
  emptying_the_bin: "Stofbak legen",
  washing_the_mop: "Dweil wassen",
  going_to_wash_the_mop: "Naar dock om dweil te wassen",
  in_call: "In gesprek",
  mapping: "Kaart maken",
  egg_attack: "Paasei",
  patrol: "Patrouille",
  attaching_the_mop: "Dweil bevestigen",
  detaching_the_mop: "Dweil loskoppelen",
  charging_complete: "Opgeladen",
  device_offline: "Offline",
  locked: "Vergrendeld",
  air_drying_stopping: "Drogen stopt",
  robot_status_mopping: "Dweilt",
  clean_mop_cleaning: "Zuigt en dweilt",
  clean_mop_mopping: "Zuigt en dweilt",
  segment_mopping: "Kamers dweilen",
  segment_clean_mop_cleaning: "Kamers zuigen en dweilen",
  segment_clean_mop_mopping: "Kamers zuigen en dweilen",
  zoned_mopping: "Zone dweilen",
  zoned_clean_mop_cleaning: "Zone zuigen en dweilen",
  zoned_clean_mop_mopping: "Zone zuigen en dweilen",
  back_to_dock_washing_duster: "Terug om dweil te wassen",
  unknown: "Onbekend",
};

const DOCKACTIES = [
  ["dock_stofzak", "Stofzak legen"],
  ["dock_wassen", "Dweil wassen"],
  ["dock_drogen", "Dweil drogen"],
];

// Statussen waarin de robot in het dock staat.
const IN_DOCK = new Set(["charging", "charging_complete", "emptying_the_bin", "washing_the_mop", "air_drying_stopping"]);

const VACUUM_STATUS = {
  docked: "In dock",
  cleaning: "Schoonmaken",
  paused: "Gepauzeerd",
  returning: "Terug naar dock",
  idle: "Inactief",
  error: "Fout",
};

const FOUTEN = {
  lidar_blocked: "Lidar geblokkeerd",
  bumper_stuck: "Bumper klemt",
  wheels_suspended: "Wielen hangen in de lucht",
  cliff_sensor_error: "Valsensor vuil of defect",
  main_brush_jammed: "Hoofdborstel zit vast",
  side_brush_jammed: "Zijborstel zit vast",
  wheels_jammed: "Wielen zitten vast",
  robot_trapped: "Robot zit vast",
  no_dustbin: "Stofbak ontbreekt",
  strainer_error: "Zeef: fout",
  compass_error: "Kompasfout",
  low_battery: "Accu bijna leeg",
  charging_error: "Fout bij laden",
  battery_error: "Accufout",
  wall_sensor_dirty: "Muursensor vuil",
  robot_tilted: "Robot staat scheef",
  side_brush_error: "Zijborstel: fout",
  fan_error: "Ventilator: fout",
  dock: "Dock: fout",
  optical_flow_sensor_dirt: "Optische sensor vuil",
  vertical_bumper_pressed: "Bovenbumper ingedrukt",
  dock_locator_error: "Kan dock niet vinden",
  return_to_dock_fail: "Terugkeren naar dock mislukt",
  nogo_zone_detected: "In verboden zone",
  visual_sensor: "Camera vuil of geblokkeerd",
  light_touch: "Aanraaksensor",
  vibrarise_jammed: "Dweilmodule zit vast",
  robot_on_carpet: "Robot staat op tapijt",
  filter_blocked: "Filter verstopt",
  invisible_wall_detected: "Virtuele muur",
  cannot_cross_carpet: "Kan tapijt niet over",
  internal_error: "Interne fout",
  clear_water_box_hoare: "Schoonwatertank: fout",
  dirty_water_box_hoare: "Vuilwatertank: fout",
  sink_strainer_hoare: "Zeef in dock: fout",
  clear_water_box_exception: "Schoonwatertank leeg of los",
  clear_brush_exception: "Borstel in dock: fout",
  clear_brush_exception_2: "Borstel in dock: fout",
  filter_screen_exception: "Filter in dock: fout",
  up_water_exception: "Water bijvullen mislukt",
  drain_water_exception: "Water afvoeren mislukt",
  temperature_protection: "Temperatuurbeveiliging",
  clean_carousel_exception: "Wasbak: fout",
  clean_carousel_water_full: "Wasbak vol water",
  water_carriage_drop: "Watertank los",
  check_clean_carouse: "Controleer de wasbak",
  audio_error: "Geluid: fout",
  water_box_empty: "Schoonwatertank leeg",
  waste_water_tank_full: "Vuilwatertank vol",
  duct_blockage: "Afvoer verstopt",
  water_empty: "Schoonwatertank leeg",
  waste_water_box_full: "Vuilwatertank vol",
  cleaning_tank_full_or_blocked: "Wasbak vol of verstopt",
};

const STANDEN = {
  // zuigkracht
  quiet: "Stil",
  balanced: "Gebalanceerd",
  turbo: "Turbo",
  max: "Max",
  max_plus: "Max+",
  gentle: "Zacht",
  silent: "Stil",
  standard: "Standaard",
  strong: "Sterk",
  // schoonmaakmodus
  vacuum: "Zuigen",
  vac_and_mop: "Zuigen + dweilen",
  mop: "Dweilen",
  // dweilen (water)
  mild: "Weinig",
  low: "Weinig",
  moderate: "Normaal",
  medium: "Normaal",
  intense: "Veel",
  high: "Veel",
  extreme: "Maximaal",
  // dweilroute
  deep: "Grondig",
  deep_plus: "Grondig+",
  fast: "Snel",
  // stofzak legen
  smart: "Slim",
  light: "Licht",
  // algemeen
  off: "Uit",
  smart_mode: "Slim",
  custom: "Aangepast",
};

const KAMERS = {
  "living room": "Woonkamer",
  hall: "Hal",
  hallway: "Hal",
  toilet: "Toilet",
  kitchen: "Keuken",
  corridor: "Gang",
  study: "Werkkamer",
  office: "Kantoor",
  bedroom: "Slaapkamer",
  "master bedroom": "Grote slaapkamer",
  "kids room": "Kinderkamer",
  "children room": "Kinderkamer",
  "guest room": "Logeerkamer",
  bathroom: "Badkamer",
  "dining room": "Eetkamer",
  laundry: "Washok",
  "laundry room": "Washok",
  balcony: "Balkon",
  storage: "Berging",
  "walk-in closet": "Inloopkast",
  playroom: "Speelkamer",
  entryway: "Entree",
  stairs: "Trap",
};

// Plattegronden per kaart (naam zoals de robot hem noemt), getekend naar de
// bouwtekening. Coördinaten in pixels van de tekening; `namen` koppelt een vlak
// aan een kamer van de robot (eigen naam of de naam van de robot, kleine letters).
const PLATTEGRONDEN = {
  "Begane grond": {
    viewBox: "115 140 1295 1185",
    // Kamer waar het dock staat: in het dock is de robot altijd hier,
    // ook als de kaart van de robot iets anders zegt.
    dock: "Bijkeuken",
    vlakken: [
      { naam: "Garage", robot: false, label: [290, 555],
        punten: [[135, 215], [465, 215], [465, 895], [135, 895]] },
      { naam: "Bijkeuken", namen: ["bijkeuken", "corridor", "gang"], label: [578, 352], klein: true,
        punten: [[472, 228], [683, 228], [683, 445], [472, 445]] },
      { naam: "Toilet", namen: ["toilet", "wc"], label: [534, 505], klein: true,
        punten: [[472, 455], [683, 455], [683, 545], [597, 545], [597, 588], [472, 588]] },
      { naam: "Hal", namen: ["hal", "hall", "entree"], label: [585, 690],
        punten: [[472, 595], [695, 595], [695, 535], [838, 535], [838, 595], [975, 595], [975, 830], [472, 830]] },
      { naam: "Keuken", namen: ["keuken", "kitchen"], label: [1100, 370],
        punten: [[690, 160], [1390, 160], [1390, 588], [838, 588], [838, 535], [690, 535]] },
      { naam: "Woonkamer", namen: ["woonkamer", "living room", "livingroom"], label: [1050, 1040],
        punten: [[975, 588], [1390, 588], [1390, 1240], [1000, 1240], [1000, 1305], [760, 1305], [760, 1240], [690, 1240], [690, 830], [975, 830]] },
    ],
    // Openingen in de muren: [x1, y1, x2, y2].
    deuren: [
      [468, 300, 468, 390], // garage - bijkeuken
      [686.5, 300, 686.5, 380], // bijkeuken - keuken
      [490, 591.5, 575, 591.5], // hal - toilet
      [975, 605, 975, 700], // hal - woonkamer
      [1090, 588, 1255, 588], // keuken - woonkamer
      [500, 830, 610, 830], // voordeur
    ],
    // Vaste blokken (meterkast, kastenwand) en de trap.
    blokken: [[597, 545, 86, 43], [695, 410, 60, 110]],
    trappen: [[695, 712, 220, 118, 8]],
  },
  // Eerste verdieping: de oorspronkelijke slaapkamer middenboven is gesplitst
  // in een werkkamer en een badkamer. De robot kent hier alleen de overloop,
  // de werkkamer en de grote slaapkamer.
  "Eerste verdieping": {
    viewBox: "30 75 950 740",
    vlakken: [
      { naam: "Slaapkamer", namen: ["slaapkamer", "bedroom", "grote slaapkamer"], label: [255, 365],
        punten: [[50, 92], [462, 92], [462, 620], [50, 620]] },
      { naam: "Werkkamer", namen: ["werkkamer", "study"], label: [577, 150], klein: true,
        punten: [[468, 95], [685, 95], [685, 330], [620, 330], [620, 185], [468, 185]] },
      { naam: "Badkamer", robot: false, label: [542, 268], klein: "mini",
        punten: [[468, 188], [617, 188], [617, 327], [468, 327]] },
      { naam: "Overloop", namen: ["overloop", "hall", "gang"], label: [562, 428], klein: true,
        punten: [[468, 332], [690, 332], [735, 352], [735, 535], [688, 578], [640, 535], [468, 535]] },
      { naam: "Slaapkamer", robot: false, label: [828, 235], klein: true,
        punten: [[690, 95], [965, 95], [965, 352], [735, 352], [690, 332]] },
      { naam: "Badkamer", robot: false, label: [824, 455], klein: true,
        punten: [[738, 355], [910, 355], [910, 532], [738, 532]] },
      { naam: "Slaapkamer", robot: false, label: [578, 690], klein: true,
        punten: [[468, 538], [640, 538], [688, 580], [688, 798], [468, 798]] },
      { naam: "Slaapkamer", robot: false, label: [828, 690], klein: true,
        punten: [[690, 580], [735, 538], [965, 538], [965, 798], [690, 798]] },
    ],
    deuren: [
      [465, 195, 465, 245], // badkamer - grote slaapkamer
      [465, 395, 465, 432], // grote slaapkamer - overloop
      [627, 331, 682, 331], // werkkamer - overloop
      [694, 334, 731, 350], // slaapkamer rechtsboven - overloop
      [736.5, 440, 736.5, 482], // badkamer - overloop
      [645, 541, 684, 576], // slaapkamer middenonder - overloop
      [693, 576, 731, 541], // slaapkamer rechtsonder - overloop
    ],
    blokken: [[913, 355, 52, 177], [655, 390, 33, 75]],
    trappen: [[510, 334, 130, 46, 8], [470, 455, 150, 78, 9]],
  },
};

// Verdiepingen in de kiezer: kaartnaam van de robot -> label. Alleen kiesbaar
// als er een plattegrond van is (en de verdieping niet verborgen is).
const VERDIEPINGEN = [
  ["Begane grond", "Begane grond"],
  ["Eerste verdieping", "1e verdieping"],
  ["Zolder", "Zolder"],
];

const ONDERDELEN = [
  ["hoofdborstel", "Hoofdborstel", "Om de 300 uur vervangen"],
  ["zijborstel", "Zijborstel", "Om de 200 uur vervangen"],
  ["filter", "Filter", "Om de 150 uur vervangen"],
  ["sensoren", "Sensoren", "Om de 30 uur schoonmaken"],
  ["dock_borstel", "Borstel in het dock", "Schoonmaken"],
  ["dock_zeef", "Zeef in het dock", "Schoonmaken"],
];

// -- hulpjes ------------------------------------------------------------------

const esc = (tekst) =>
  String(tekst ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const getal = (waarde) => {
  const n = typeof waarde === "number" ? waarde : parseFloat(waarde);
  return Number.isFinite(n) ? n : null;
};

const fmt = (waarde, decimalen = 0) => {
  const n = getal(waarde);
  if (n === null) return "–";
  const tekst = n.toLocaleString("nl-NL", { minimumFractionDigits: decimalen, maximumFractionDigits: decimalen });
  // Afgerond op nul: geen minteken ("-0,0").
  return /^-[0,]+$/.test(tekst) ? tekst.slice(1) : tekst;
};

const zinnetje = (sleutel) => {
  const t = String(sleutel ?? "").replace(/_/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "–";
};
const stand = (sleutel) => STANDEN[sleutel] || zinnetje(sleutel);
const kamerNaam = (naam) => KAMERS[String(naam || "").trim().toLowerCase()] || String(naam || "").trim();

// Fase van een kamerstart -> tekst op de Start-knop en de uitleg eronder.
const STARTFASEN = {
  wisselt: ["Wisselt…", (kaart) => `De robot wisselt naar ${kaart} en start daarna vanzelf. Dit duurt meestal minder dan een minuut; je kunt de app sluiten.`],
  start: ["Start…", () => "De startopdracht gaat naar de robot."],
  gestart: ["Gestart", () => "De robot heeft de opdracht en begint zo."],
};

// callWS weigert met een Error, met {code, message} of bij verbindingsverlies
// met {type: "result", success: false, error: {code, message}}.
const foutTekst = (err) =>
  err?.message || err?.error?.message || (typeof err === "object" ? JSON.stringify(err) : String(err));
const verbindingWeg = (err) => err === 3 || err?.code === 3 || err?.error?.code === 3;

// Werk `oud` bij naar `nieuw` zonder bestaande elementen te vervangen, zodat
// scrollen, focus en de kaartafbeelding niet verspringen.
const morph = (oud, nieuw) => {
  if (oud.nodeType !== nieuw.nodeType || oud.nodeName !== nieuw.nodeName) {
    oud.replaceWith(nieuw);
    return;
  }
  if (oud.nodeType !== Node.ELEMENT_NODE) {
    if (oud.nodeValue !== nieuw.nodeValue) oud.nodeValue = nieuw.nodeValue;
    return;
  }
  for (const { name } of [...oud.attributes]) {
    if (!nieuw.hasAttribute(name)) oud.removeAttribute(name);
  }
  for (const { name, value } of nieuw.attributes) {
    if (oud.getAttribute(name) !== value) oud.setAttribute(name, value);
  }
  if (oud.nodeName === "INPUT" || oud.nodeName === "SELECT") {
    if (oud !== oud.getRootNode().activeElement && oud.value !== nieuw.value) oud.value = nieuw.value;
    if (oud.checked !== nieuw.checked) oud.checked = nieuw.checked;
  }
  morphKinderen(oud, nieuw);
};

const morphKinderen = (oud, nieuw) => {
  const oudeKinderen = [...oud.childNodes];
  const nieuweKinderen = [...nieuw.childNodes];
  nieuweKinderen.forEach((kind, i) => {
    if (i < oudeKinderen.length) morph(oudeKinderen[i], kind);
    else oud.appendChild(kind);
  });
  for (const kind of oudeKinderen.slice(nieuweKinderen.length)) kind.remove();
};

const vervang = (doel, html) => {
  if (doel._html === html) return;
  doel._html = html;
  const sjabloon = document.createElement("template");
  sjabloon.innerHTML = html;
  morphKinderen(doel, sjabloon.content);
};

// Kleine inline iconen (Material Design Icons, paden).
const ICONEN = {
  play: "M8,5.14V19.14L19,12.14L8,5.14Z",
  pause: "M14,19H18V5H14M6,19H10V5H6V19Z",
  stop: "M18,18H6V6H18V18Z",
  pijl: "M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z",
  dock: "M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z",
  zoek: "M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M3.05,13H1V11H3.05C3.5,6.83 6.83,3.5 11,3.05V1H13V3.05C17.17,3.5 20.5,6.83 20.95,11H23V13H20.95C20.5,17.17 17.17,20.5 13,20.95V23H11V20.95C6.83,20.5 3.5,17.17 3.05,13M12,5A7,7 0 0,0 5,12A7,7 0 0,0 12,19A7,7 0 0,0 19,12A7,7 0 0,0 12,5Z",
  let: "M13,14H11V10H13M13,18H11V16H13M1,21H23L12,2L1,21Z",
  routine: "M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M16.2,16.2L11,13V7H12.5V12.2L17,14.9L16.2,16.2Z",
};
const icoon = (naam, grootte = 24) =>
  `<svg class="ic" viewBox="0 0 24 24" width="${grootte}" height="${grootte}" aria-hidden="true"><path d="${ICONEN[naam]}"/></svg>`;

class RobotstofzuigerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._tab = (location.hash || "").replace("#", "") || "status";
    if (!TABS.some(([id]) => id === this._tab)) this._tab = "status";
    this._data = null;
    this._fout = null;
    this._sleutel = "";
    this._bezig = new Set();
    this._keuze = { kaart: null, ids: [] };
    this._herhalen = 1;
    this._verdieping = "Begane grond";
    this._kaartSoort = "plattegrond";
    this._geavanceerd = false;
    // Wat de Start-knop start: kamers (this._keuze), een routine of een dockactie.
    this._routineKeuze = null;
    this._dockKeuze = null;
    this._bevestig = null;
    // Voortgang van een kamerstart; Home Assistant voert die uit.
    this._start = null;
  }

  // -- levenscyclus -----------------------------------------------------------

  set hass(hass) {
    const eerste = !this._hass;
    this._hass = hass;
    if (this._menu) this._menu.hass = hass;
    if (eerste) {
      this._bouw();
      this._laad();
      this._volgStart();
      return;
    }
    if (this._herladen && hass.connected !== false) {
      this._herladen = false;
      this._laad();
    }
    const sleutel = this._stateSleutel();
    if (sleutel !== this._sleutel) {
      this._sleutel = sleutel;
      this._achtergrondRender();
    }
  }

  get hass() {
    return this._hass;
  }

  set narrow(narrow) {
    this._narrow = narrow;
    if (this._menu) {
      this._menu.narrow = narrow;
      this._menu.style.display = narrow ? "" : "none";
    }
  }

  set panel(panel) {
    this._panel = panel;
  }

  connectedCallback() {
    this._timer = setInterval(() => this._laad(), VERVERS_MS);
    if (this._hass && this._main) {
      this._laad();
      this._volgStart();
    }
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    clearTimeout(this._scrollWacht);
    clearTimeout(this._bevestigTimer);
    this._scrollWacht = null;
    this._volgt?.then((stop) => stop?.()).catch(() => {});
    this._volgt = null;
  }

  // De verbinding meldt zich na een onderbreking zelf weer aan.
  _volgStart() {
    if (!this.isConnected || this._volgt) return;
    const volgt = this._hass.connection
      .subscribeMessage(
        (stand) => {
          this._start = stand;
          this._render();
        },
        { type: "robotstofzuiger/start_volgen" },
      )
      .catch(() => {
        // Later opnieuw proberen, bij het volgende verversen.
        if (this._volgt === volgt) this._volgt = null;
      });
    this._volgt = volgt;
  }

  _bouw() {
    for (const veld of BEWAARD) if (GEHEUGEN[veld] !== undefined) this[veld] = GEHEUGEN[veld];
    const root = this.shadowRoot;
    root.innerHTML = `<style>${CSS}</style>
      <div class="kop">
        <span class="menu"></span>
        <div class="titel">Robotstofzuiger</div>
      </div>
      <nav class="tabs" role="tablist"></nav>
      <div class="scroll"><main></main></div>`;
    this._main = root.querySelector("main");
    this._scroll = root.querySelector(".scroll");
    this._tabs = root.querySelector(".tabs");
    if (customElements.get("ha-menu-button")) {
      this._menu = document.createElement("ha-menu-button");
      this._menu.hass = this._hass;
      this._menu.narrow = this._narrow;
      this._menu.style.display = this._narrow ? "" : "none";
      root.querySelector(".menu").appendChild(this._menu);
    }
    root.addEventListener("click", (ev) => this._klik(ev));
    // Zonder luisteraar op touchstart toont Safari (iOS) geen :active.
    root.addEventListener("touchstart", () => {}, { passive: true });
    root.addEventListener("change", (ev) => this._wijziging(ev));
    root.addEventListener("input", (ev) => this._invoer(ev));
    this._scroll.addEventListener("scroll", () => (this._gescrold = Date.now()), { passive: true });
    this._render();
  }

  _laad(vernieuwen = false) {
    if (vernieuwen) return this._laadNu(true);
    this._laadt ??= this._laadNu().finally(() => (this._laadt = null));
    return this._laadt;
  }

  async _laadNu(vernieuwen = false) {
    if (!this._hass) return;
    if (this._hass.connected === false) {
      this._herladen = true;
      return;
    }
    try {
      this._data = await this._hass.callWS({ type: "robotstofzuiger/data", vernieuwen });
      this._fout = null;
      this._herladen = false;
      this._ids = null;
      this._sleutel = this._stateSleutel();
      this._volgStart();
    } catch (err) {
      if (verbindingWeg(err)) {
        this._herladen = true;
        return;
      }
      this._fout = foutTekst(err);
    }
    this._render();
  }

  _achtergrondRender() {
    const rust = SCROLL_RUST_MS - (Date.now() - (this._gescrold || 0));
    if (rust <= 0) {
      this._render();
      return;
    }
    if (!this._scrollWacht) {
      this._scrollWacht = setTimeout(() => {
        this._scrollWacht = null;
        this._achtergrondRender();
      }, rust);
    }
  }

  _stateSleutel() {
    const states = this._hass?.states || {};
    if (!this._ids) {
      const d = this._data || {};
      this._ids = [
        ...Object.values(d.entiteiten || {}),
        ...(d.routines || []).map((r) => r.entity_id),
        ...(d.kaarten || []).map((k) => k.afbeelding).filter(Boolean),
      ];
    }
    return this._ids.map((id) => states[id]?.last_updated || "").join("|");
  }

  // -- toegang tot entiteiten -------------------------------------------------

  _id(rol) {
    return this._data?.entiteiten?.[rol];
  }

  _st(rol) {
    const id = this._id(rol);
    return id ? this._hass?.states?.[id] : undefined;
  }

  _waarde(rol) {
    const s = this._st(rol);
    if (!s || s.state === "unavailable" || s.state === "unknown") return null;
    return s.state;
  }

  _aan(rol) {
    return this._waarde(rol) === "on";
  }

  _opties(rol) {
    return (this._st(rol)?.attributes?.options || []).filter((o) => o !== "unknown");
  }

  get _tz() {
    return this._hass?.config?.time_zone;
  }

  _moment(iso) {
    if (!iso) return "–";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "–";
    const tz = this._tz;
    const dag = (x) => x.toLocaleDateString("nl-NL", { timeZone: tz });
    const tijd = d.toLocaleTimeString("nl-NL", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
    const nu = new Date();
    const gisteren = new Date(nu.getTime() - 86_400_000);
    if (dag(d) === dag(nu)) return `vandaag ${tijd}`;
    if (dag(d) === dag(gisteren)) return `gisteren ${tijd}`;
    return `${d.toLocaleDateString("nl-NL", { timeZone: tz, weekday: "short", day: "numeric", month: "short" })} ${tijd}`;
  }

  _minuten(min) {
    const n = getal(min);
    if (n === null) return "–";
    if (n < 60) return `${fmt(n)} min`;
    return `${Math.floor(n / 60)} u ${String(Math.round(n % 60)).padStart(2, "0")} min`;
  }

  // -- acties -----------------------------------------------------------------

  async _dienst(domein, dienst, data, sleutel) {
    if (sleutel) {
      this._bezig.add(sleutel);
      this._render();
    }
    try {
      await this._hass.callService(domein, dienst, data);
    } catch (err) {
      this._melding(foutTekst(err));
      this._main._html = null;
      this._main.replaceChildren();
    } finally {
      if (sleutel) this._bezig.delete(sleutel);
      this._render();
    }
  }

  _melding(tekst) {
    this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message: tekst }, bubbles: true, composed: true }));
  }

  // Tik één keer: knop vraagt om bevestiging; nog een keer binnen 4 s: uitvoeren.
  _bevestigd(sleutel) {
    if (this._bevestig === sleutel) {
      this._bevestig = null;
      clearTimeout(this._bevestigTimer);
      return true;
    }
    this._bevestig = sleutel;
    clearTimeout(this._bevestigTimer);
    this._bevestigTimer = setTimeout(() => {
      this._bevestig = null;
      this._render();
    }, BEVESTIG_MS);
    this._render();
    return false;
  }

  _klik(ev) {
    const doel = ev.composedPath().find((el) => el instanceof Element && el.dataset?.actie);
    if (!doel || doel.disabled) return;
    const { actie, waarde, rol } = doel.dataset;
    const vacuum = this._id("vacuum");
    switch (actie) {
      case "tab":
        this._tab = waarde;
        history.replaceState(null, "", `#${waarde}`);
        this._scroll.scrollTop = 0;
        this._render();
        break;
      case "vacuum":
        // Tijdens het wisselen van verdieping breekt Stop de start af.
        if (waarde === "stop" && this._start?.fase === "wisselt") {
          this._annuleerStart();
          break;
        }
        // Start = verder na pauze, anders wat er gekozen is.
        if (waarde === "start" && this._st("vacuum").state !== "paused") {
          this._startKeuze();
          break;
        }
        this._dienst("vacuum", waarde, { entity_id: vacuum }, `vacuum:${waarde}`);
        break;
      case "zuigkracht":
        this._dienst("vacuum", "set_fan_speed", { entity_id: vacuum, fan_speed: waarde }, `zuigkracht:${waarde}`);
        break;
      case "kies":
        this._dienst("select", "select_option", { entity_id: this._id(rol), option: waarde }, `${rol}:${waarde}`);
        break;
      case "schakel":
        this._dienst("switch", this._aan(rol) ? "turn_off" : "turn_on", { entity_id: this._id(rol) }, `schakel:${rol}`);
        break;
      case "knop":
        this._dienst("button", "press", { entity_id: this._id(rol) }, `knop:${rol}`);
        break;
      case "routine": {
        const al = this._routineKeuze === waarde;
        this._wisKeuze();
        if (!al) this._routineKeuze = waarde;
        this._render();
        break;
      }
      case "dock-keuze": {
        // Een lopende dockactie stopt meteen; anders kiezen voor Start.
        if (this._aan(rol)) {
          this._dienst("switch", "turn_off", { entity_id: this._id(rol) }, `schakel:${rol}`);
          break;
        }
        const al = this._dockKeuze === rol;
        this._wisKeuze();
        if (!al) this._dockKeuze = rol;
        this._render();
        break;
      }
      case "kamer": {
        const id = Number(waarde);
        const kaart = doel.dataset.kaart;
        const ids = this._keuze.kaart === kaart ? this._keuze.ids : [];
        this._routineKeuze = null;
        this._dockKeuze = null;
        this._keuze = { kaart, ids: ids.includes(id) ? ids.filter((k) => k !== id) : [...ids, id] };
        this._render();
        break;
      }
      case "verdieping":
        this._verdieping = waarde;
        this._render();
        break;
      case "geavanceerd":
        this._geavanceerd = waarde === "open";
        this._render();
        break;
      case "kaart-soort":
        this._kaartSoort = waarde;
        this._render();
        break;
      case "kaart-tonen":
        this._bewaarKamers(waarde, (inst) => ({ ...inst, tonen: inst.tonen === false }));
        break;
      case "herhalen":
        this._herhalen = Number(waarde);
        this._render();
        break;
      case "start-opnieuw":
        this._startKamers(this._start);
        break;
      case "kamers-wis":
        this._wisKeuze();
        this._render();
        break;
      case "vernieuwen":
        this._laad(true);
        break;
      default:
        break;
    }
  }

  _wijziging(ev) {
    const el = ev.composedPath()[0];
    if (el?.dataset?.kamer) {
      const { kaart, kamer } = el.dataset;
      const naam = el.value.trim();
      this._bewaarKamers(kaart, (inst) => {
        const namen = { ...(inst.namen || {}) };
        if (naam) namen[kamer] = naam;
        else delete namen[kamer];
        return { ...inst, namen };
      });
      return;
    }
    const rol = el?.dataset?.rol;
    if (!rol) return;
    if (el.type === "time" && el.value) {
      const tijd = el.value.length === 5 ? `${el.value}:00` : el.value;
      this._dienst("time", "set_value", { entity_id: this._id(rol), time: tijd });
    } else if (el.type === "range") {
      this._dienst("number", "set_value", { entity_id: this._id(rol), value: Number(el.value) });
    }
  }

  _invoer(ev) {
    const el = ev.composedPath()[0];
    if (el?.type === "range") {
      const uit = el.parentElement?.querySelector("output");
      if (uit) uit.textContent = `${el.value} %`;
    }
  }

  // -- kamers en verdiepingen --------------------------------------------------

  _kamerInst(kaartNaam) {
    return this._data?.kamerinstellingen?.[String(kaartNaam || "").trim()] || {};
  }

  _zichtbaar(kaart) {
    return this._kamerInst(kaart.naam).tonen !== false;
  }

  _zichtbareKaarten() {
    return (this._data?.kaarten || []).filter((k) => this._zichtbaar(k));
  }

  _kamerLabel(kaart, kamer) {
    return this._kamerInst(kaart.naam).namen?.[String(kamer.id)] || kamerNaam(kamer.naam);
  }

  // Naam zoals de plattegrond hem toont; zonder tekening de eigen of robotnaam.
  _naamVan(kaart, kamer) {
    const vlak = this._plattegrond(kaart)?.vlakken.find((v) => this._vlakKamer(kaart, v)?.id === kamer.id);
    return vlak ? vlak.naam : this._kamerLabel(kaart, kamer);
  }

  // De robot meldt de kamer met zijn eigen naam; toon de eigen naam als die er is.
  _huidigeKamer(robotNaam) {
    const robotKaart = (this._waarde("kaart") || "").trim();
    const kaart = (this._data?.kaarten || []).find((k) => k.naam.trim() === robotKaart);
    const kamer = kaart?.kamers?.find((k) => k.naam === robotNaam);
    return kamer ? this._naamVan(kaart, kamer) : kamerNaam(robotNaam);
  }

  // -- plattegrond -------------------------------------------------------------

  _plattegrond(kaart) {
    return kaart ? PLATTEGRONDEN[kaart.naam.trim()] : undefined;
  }

  _vlakKamer(kaart, vlak) {
    if (vlak.robot === false) return undefined;
    const namen = vlak.namen || [vlak.naam.toLowerCase()];
    return (kaart.kamers || []).find(
      (k) => namen.includes(this._kamerLabel(kaart, k).toLowerCase()) || namen.includes(String(k.naam).toLowerCase()),
    );
  }

  // Kamers die niet op de plattegrond staan (blijven als knop kiesbaar).
  _losseKamers(kaart) {
    const p = this._plattegrond(kaart);
    if (!p) return kaart.kamers || [];
    const getekend = new Set(p.vlakken.map((v) => this._vlakKamer(kaart, v)?.id).filter((id) => id !== undefined));
    return (kaart.kamers || []).filter((k) => !getekend.has(k.id));
  }

  _plattegrondSvg(kaart, { kiesbaar = false, ids = [], huidig = null } = {}) {
    const p = this._plattegrond(kaart);
    const punten = (lijst) => lijst.map(([x, y]) => `${x},${y}`).join(" ");
    const vlakken = p.vlakken.map((v) => ({ v, kamer: this._vlakKamer(kaart, v) }));
    const vulling = vlakken
      .map(({ v, kamer }) => {
        const nr = kamer ? ids.indexOf(kamer.id) : -1;
        const klasse = ["vlak", kamer ? "" : "niet", nr >= 0 ? "gekozen" : "", kamer && kamer.id === huidig ? "nu" : "", kiesbaar && kamer ? "kies" : ""]
          .filter(Boolean)
          .join(" ");
        const actie =
          kiesbaar && kamer
            ? ` data-actie="kamer" data-kaart="${esc(kaart.naam)}" data-waarde="${kamer.id}" role="button" aria-pressed="${nr >= 0}"`
            : "";
        return `<polygon class="${klasse}" points="${punten(v.punten)}"${actie}><title>${esc(v.naam)}</title></polygon>`;
      })
      .join("");
    const muren = p.vlakken.map((v) => `<polygon points="${punten(v.punten)}"/>`).join("");
    const deuren = p.deuren.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`).join("");
    const blokken = p.blokken.map(([x, y, b, h]) => `<rect x="${x}" y="${y}" width="${b}" height="${h}"/>`).join("");
    const trap = (p.trappen || [])
      .map(([x, y, b, h, n]) => {
        const treden = Array.from({ length: n - 1 }, (_, i) => {
          const tx = x + ((i + 1) * b) / n;
          return `<line x1="${tx}" y1="${y}" x2="${tx}" y2="${y + h}"/>`;
        }).join("");
        return `<g class="trap"><rect x="${x}" y="${y}" width="${b}" height="${h}"/>${treden}</g>`;
      })
      .join("");
    const labels = vlakken
      .map(({ v, kamer }) => {
        const [x, y] = v.label;
        const nr = kamer ? ids.indexOf(kamer.id) : -1;
        const badge =
          nr >= 0
            ? `<circle class="badge" cx="${x}" cy="${y - 78}" r="30"/><text class="badge-nr" x="${x}" y="${y - 66}">${nr + 1}</text>`
            : "";
        return `${badge}<text class="${v.klein === "mini" ? "mini" : v.klein ? "klein" : ""} ${kamer ? "" : "niet"}" x="${x}" y="${y}">${esc(v.naam)}</text>`;
      })
      .join("");
    return `<svg class="plattegrond-svg ${kiesbaar ? "kiesbaar" : ""}" viewBox="${p.viewBox}" role="img" aria-label="Plattegrond ${esc(kaart.naam.trim())}">
      <g class="vlakken">${vulling}</g><g class="blokken">${blokken}</g>${trap}
      <g class="muren">${muren}</g><g class="deuren">${deuren}</g><g class="labels">${labels}</g></svg>`;
  }

  async _bewaarKamers(kaartNaam, wijzig) {
    const sleutel = String(kaartNaam || "").trim();
    const alles = { ...(this._data.kamerinstellingen || {}) };
    alles[sleutel] = wijzig({ tonen: true, namen: {}, ...(alles[sleutel] || {}) });
    try {
      this._data.kamerinstellingen = await this._hass.callWS({ type: "robotstofzuiger/kamers_bewaren", kamers: alles });
    } catch (err) {
      this._melding(foutTekst(err));
    }
    this._render();
  }

  _wisKeuze() {
    this._keuze = { kaart: null, ids: [] };
    this._routineKeuze = null;
    this._dockKeuze = null;
  }

  // Titel en toelichting van de Start-knop voor wat er gekozen is.
  _keuzeLabel() {
    const { kaart: kaartNaam, ids } = this._keuze;
    if (kaartNaam && ids.length) {
      const kaart = (this._data?.kaarten || []).find((k) => k.naam === kaartNaam);
      const namen = ids.map((id) => {
        const kamer = kaart?.kamers?.find((k) => k.id === id);
        return kamer ? this._naamVan(kaart, kamer) : String(id);
      });
      return { titel: `Start ${ids.length} ${ids.length === 1 ? "kamer" : "kamers"}`, sub: namen.join(", ") };
    }
    if (this._routineKeuze) {
      const routine = (this._data?.routines || []).find((r) => r.entity_id === this._routineKeuze);
      return { titel: "Start routine", sub: routine?.naam || "" };
    }
    if (this._dockKeuze) {
      return { titel: "Start dockactie", sub: DOCKACTIES.find(([rol]) => rol === this._dockKeuze)?.[1] || "" };
    }
    return null;
  }

  async _startKeuze() {
    if (this._keuze.ids.length) {
      await this._startKamers();
    } else if (this._routineKeuze) {
      const id = this._routineKeuze;
      this._routineKeuze = null;
      await this._dienst("button", "press", { entity_id: id }, "vacuum:start");
    } else if (this._dockKeuze) {
      const rol = this._dockKeuze;
      this._dockKeuze = null;
      await this._dienst("switch", "turn_on", { entity_id: this._id(rol) }, "vacuum:start");
    }
  }

  // Home Assistant wisselt zo nodig van verdieping en start daarna, ook als de
  // app intussen sluit; de voortgang komt binnen via _volgStart.
  async _startKamers({ kaart, kamers, herhalen } = { ...this._keuze, kamers: this._keuze.ids, herhalen: this._herhalen }) {
    if (!kaart || !kamers.length || this._bezig.has("vacuum:start")) return;
    this._bezig.add("vacuum:start");
    this._render();
    try {
      await this._hass.callWS({ type: "robotstofzuiger/kamers_starten", kaart, kamers, herhalen });
      this._keuze = { kaart: null, ids: [] };
    } catch (err) {
      this._melding(foutTekst(err));
    } finally {
      this._bezig.delete("vacuum:start");
      this._render();
    }
  }

  async _annuleerStart() {
    try {
      const gelukt = await this._hass.callWS({ type: "robotstofzuiger/start_annuleren" });
      if (!gelukt) this._melding("De robot heeft de startopdracht al");
    } catch (err) {
      this._melding(foutTekst(err));
    }
  }

  // -- tekenen ----------------------------------------------------------------

  _bewaar() {
    for (const veld of BEWAARD) GEHEUGEN[veld] = this[veld];
  }

  _render() {
    this._bewaar();
    if (!this._main) return;
    vervang(
      this._tabs,
      TABS.map(
        ([id, label]) =>
          `<button role="tab" data-actie="tab" data-waarde="${id}" class="${id === this._tab ? "actief" : ""}" aria-selected="${id === this._tab}">${label}</button>`,
      ).join(""),
    );
    let html;
    if (this._fout && !this._data) {
      html = `<div class="kaart waarschuwing"><h2>Kan de gegevens niet laden</h2><p class="sub">${esc(this._fout)}</p>
        <div class="knoppen"><button class="knop" data-actie="vernieuwen">Opnieuw</button></div></div>`;
    } else if (!this._data) {
      html = `<div class="kaart"><p class="sub">Laden…</p></div>`;
    } else if (!this._st("vacuum")) {
      html = `<div class="kaart waarschuwing"><h2>Stofzuiger niet gevonden</h2>
        <p class="sub">${esc(this._id("vacuum"))} bestaat niet (meer). Kies een andere in de instellingen van de integratie.</p></div>`;
    } else {
      html = {
        status: () => this._status(),
        schoonmaken: () => this._schoonmaken(),
        onderhoud: () => this._onderhoud(),
        instellingen: () => this._instellingen(),
      }[this._tab]();
    }
    vervang(this._main, html);
  }

  // -- status -----------------------------------------------------------------

  _startFout() {
    if (this._start?.fase !== "fout") return null;
    return [
      `Niet gestart: ${this._start.tekst}`,
      `<button class="knop klein" data-actie="start-opnieuw" ${this._bezig.has("vacuum:start") ? "disabled" : ""}>Opnieuw</button>`,
    ];
  }

  _meldingHtml([tekst, knop]) {
    return `<div class="melding">${icoon("let", 20)}<span>${esc(tekst)}</span>${knop}</div>`;
  }

  // Onder de bedienknoppen: wat er met de laatste start gebeurt.
  _startVoortgang() {
    const fout = this._startFout();
    if (fout) return `<div class="kaart waarschuwing" role="alert">${this._meldingHtml(fout)}</div>`;
    const fase = STARTFASEN[this._start?.fase];
    if (!fase || this._st("vacuum").state === "cleaning") return "";
    return `<div class="kaart startregel" role="status">${esc(fase[1](this._start.kaart.trim()))}</div>`;
  }

  _meldingen() {
    const uit = [];
    const nietGestart = this._startFout();
    if (nietGestart) uit.push(nietGestart);
    const fout = this._waarde("fout");
    if (fout && fout !== "none") uit.push([`Stofzuiger: ${FOUTEN[fout] || zinnetje(fout)}`, ""]);
    const dockFout = this._waarde("dock_fout");
    if (dockFout && dockFout !== "ok") {
      const knop = this._id("dock_fout_oplossen")
        ? `<button class="knop klein" data-actie="knop" data-rol="dock_fout_oplossen" ${this._bezig.has("knop:dock_fout_oplossen") ? "disabled" : ""}>Fout oplossen</button>`
        : "";
      uit.push([`Dock: ${FOUTEN[dockFout] || zinnetje(dockFout)}`, knop]);
    }
    if (this._aan("watertekort")) uit.push(["Water bijna op: vul de schoonwatertank", ""]);
    if (this._aan("dock_schoon_water")) uit.push(["Schoonwatertank in het dock is leeg", ""]);
    if (this._aan("dock_vuil_water")) uit.push(["Vuilwatertank in het dock is vol", ""]);
    if (this._aan("dock_middel")) uit.push(["Reinigingsmiddel in het dock is op", ""]);
    return uit;
  }

  _teLaat() {
    return ONDERDELEN.filter(([rol]) => {
      const n = getal(this._waarde(rol));
      return n !== null && n <= 0;
    }).length;
  }

  _statusKleur(vacuumState, status) {
    if (vacuumState === "error" || status === "error") return "var(--rs-rood)";
    if (vacuumState === "cleaning" || vacuumState === "returning") return "var(--rs-blauw)";
    if (vacuumState === "paused") return "var(--rs-oranje)";
    return "var(--rs-groen)";
  }

  _held() {
    const vac = this._st("vacuum");
    const accu = getal(this._waarde("accu") ?? vac?.attributes?.battery_level);
    const status = this._waarde("status");
    const statusTekst = status ? STATUS[status] || zinnetje(status) : VACUUM_STATUS[vac.state] || zinnetje(vac.state);
    const kleur = this._statusKleur(vac.state, status);
    const bezig = this._aan("bezig") || vac.state === "cleaning";
    const voortgang = getal(this._waarde("voortgang"));
    const kamer = this._waarde("kamer");
    const r = 52;
    const omtrek = 2 * Math.PI * r;
    const vulling = accu === null ? 0 : (Math.max(0, Math.min(100, accu)) / 100) * omtrek;
    const accuKleur = accu !== null && accu <= 20 ? "var(--rs-rood)" : "var(--rs-groen)";

    let sub = "";
    if (bezig) {
      sub = [kamer ? `Kamer: ${esc(this._huidigeKamer(kamer))}` : "", voortgang !== null ? `${fmt(voortgang)} % klaar` : ""]
        .filter(Boolean)
        .join(" · ");
    } else {
      const eind = this._waarde("eind");
      if (eind) sub = `Laatst schoongemaakt ${this._moment(eind)}`;
    }

    return `<div class="kaart held">
      <svg class="meter" viewBox="0 0 120 120" role="img" aria-label="Accu ${fmt(accu)} %">
        <circle class="meter-bak" cx="60" cy="60" r="${r}"/>
        ${accu ? `<circle class="meter-vulling" cx="60" cy="60" r="${r}" style="stroke:${accuKleur}" stroke-dasharray="${vulling.toFixed(1)} ${omtrek.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ""}
        <text class="meter-getal" x="60" y="64">${fmt(accu)}<tspan class="meter-pct">%</tspan></text>
        <text class="meter-label" x="60" y="82">accu</text>
      </svg>
      <div class="held-info">
        <div class="naam">${esc(this._data.naam || vac.attributes.friendly_name || "")}</div>
        <span class="pil" style="--kleur:${kleur}">${esc(statusTekst)}</span>
        ${sub ? `<p class="sub">${sub}</p>` : ""}
        ${bezig && voortgang !== null ? `<div class="balk"><span style="width:${Math.max(0, Math.min(100, voortgang))}%"></span></div>` : ""}
        ${this._standSamenvatting()}
      </div>
    </div>`;
  }

  _bediening() {
    const vac = this._st("vacuum");
    const staat = vac.state;
    const bezig = (s) => this._bezig.has(`vacuum:${s}`);
    // Start doet alleen wat er gekozen is: kamers, een routine of een dockactie.
    const keuze = this._keuzeLabel();
    let hoofd;
    if (staat === "cleaning") {
      hoofd = ["pause", "Pauzeer", "pause", "aan"];
    } else if (staat === "paused") {
      hoofd = ["start", "Ga verder", "play", "aan"];
    } else if (STARTFASEN[this._start?.fase]) {
      hoofd = ["start", STARTFASEN[this._start.fase][0], "play", "klaar loopt", true, esc(this._start.kaart.trim())];
    } else if (keuze) {
      hoofd = ["start", esc(keuze.titel), "play", "klaar", false, esc(keuze.sub)];
    } else {
      hoofd = ["start", "Start", "play", "", true, "Kies hieronder wat"];
    }
    const knop = (dienst, label, ic, klasse = "", uit = false, sub = "") =>
      `<button class="bedien ${klasse}" data-actie="vacuum" data-waarde="${dienst}" ${uit || bezig(dienst) ? "disabled" : ""}>
        ${icoon(ic)}<span>${label}</span>${sub ? `<small>${sub}</small>` : ""}</button>`;
    const thuis = staat === "docked";
    const wisselt = this._start?.fase === "wisselt";
    return `<div class="bedienrij">
      ${knop(hoofd[0], hoofd[1], hoofd[2], `hoofd ${hoofd[3]}`, hoofd[4], hoofd[5])}
      ${knop("stop", "Stop", "stop", "", !wisselt && (thuis || staat === "idle"))}
      ${knop("return_to_base", "Naar dock", "dock", "", thuis || staat === "returning")}
      ${knop("locate", "Zoek", "zoek")}
    </div>`;
  }

  _standSamenvatting() {
    const vac = this._st("vacuum");
    const modus = this._waarde("modus");
    const delen = [];
    if (modus) delen.push(modus === "smart_mode" ? "Slim (robot kiest zelf)" : stand(modus));
    if (modus !== "smart_mode") {
      const zuigt = modus !== "mop";
      const dweilt = modus !== "vacuum";
      if (zuigt && vac.attributes.fan_speed) delen.push(`zuigkracht ${stand(vac.attributes.fan_speed).toLowerCase()}`);
      if (dweilt && this._waarde("dweilen")) delen.push(`water ${stand(this._waarde("dweilen")).toLowerCase()}`);
      if (dweilt && this._waarde("route")) delen.push(`route ${stand(this._waarde("route")).toLowerCase()}`);
    }
    if (!delen.length) return "";
    return `<button class="stand-regel" data-actie="tab" data-waarde="schoonmaken" aria-label="Stand wijzigen op het tabblad Acties">
      <span class="label-inline">Stand</span><span>${esc(delen.join(" · "))}</span></button>`;
  }

  _keuzes(rol, opties, huidig, actie = "kies") {
    if (!opties.length) return "";
    // Slim is de logische standaard: altijd vooraan.
    const slim = (o) => (o === "smart" || o === "smart_mode" ? 1 : 0);
    return `<div class="keuzes">${[...opties]
      .sort((a, b) => slim(b) - slim(a))
      .map((o) => {
        const sleutel = actie === "zuigkracht" ? `zuigkracht:${o}` : `${rol}:${o}`;
        return `<button class="keuze ${o === huidig ? "actief" : ""}" data-actie="${actie}" data-rol="${rol}" data-waarde="${esc(o)}" ${this._bezig.has(sleutel) ? "disabled" : ""}>${esc(stand(o))}</button>`;
      })
      .join("")}</div>`;
  }

  _standen() {
    const vac = this._st("vacuum");
    const modus = this._waarde("modus");
    // Vaak gekozen: alleen "Wat". Zuigkracht, water en route in het venster Geavanceerd.
    const wat = this._id("modus")
      ? this._keuzes("modus", this._opties("modus").filter((o) => o !== "custom" || o === modus), modus)
      : "";
    const fijn = [];
    const snelheden = (vac.attributes.fan_speed_list || []).filter((o) => o !== "custom" || o === vac.attributes.fan_speed);
    if (snelheden.length) fijn.push(["Zuigkracht", this._keuzes("zuigkracht", snelheden, vac.attributes.fan_speed, "zuigkracht"), vac.attributes.fan_speed, "zuigkracht"]);
    for (const [rol, label, kort] of [
      ["dweilen", "Dweilen (water)", "water"],
      ["route", "Dweilroute", "route"],
    ]) {
      if (!this._id(rol)) continue;
      const opties = this._opties(rol).filter((o) => o !== "custom" || o === this._waarde(rol));
      fijn.push([label, this._keuzes(rol, opties, this._waarde(rol)), this._waarde(rol), kort]);
    }
    if (!wat && !fijn.length) return "";
    // Altijd een uitlegregel, zodat de knoppen niet verspringen als je van stand wisselt.
    const uitleg = !wat ? ""
      : modus === "smart_mode" ? "Slim: de robot kiest zelf zuigkracht en dweilstand per kamer."
      : modus === "vacuum" ? "Zuigen: alleen stofzuigen, zonder dweilen."
      : modus === "mop" ? "Dweilen: alleen dweilen, zonder stofzuigen."
      : modus === "custom" ? "Aangepast: de robot volgt de instellingen per kamer."
      : modus ? `${stand(modus)}: stofzuigen en dweilen in één beurt.`
      : "Kies hoe de robot de volgende beurt schoonmaakt.";
    const slim = uitleg ? `<p class="sub">${esc(uitleg)}</p>` : "";
    const samenvatting = fijn
      .filter(([, , waarde]) => waarde)
      .map(([, , waarde, kort]) => `${kort} ${stand(waarde).toLowerCase()}`)
      .join(" · ");
    const knop = fijn.length
      ? `<button class="regel-knop geavanceerd-knop" data-actie="geavanceerd" data-waarde="open">
          <span><span class="rij-titel">Geavanceerd</span><span class="sub">${esc(samenvatting)}</span></span>${icoon("pijl", 20)}</button>`
      : "";
    const venster = this._geavanceerd && fijn.length
      ? `<div class="venster-achter" data-actie="geavanceerd" data-waarde="dicht">
          <div class="venster" role="dialog" aria-modal="true" aria-label="Geavanceerd" data-actie="niets">
            <div class="rij"><h2>Geavanceerd</h2><button class="knop licht" data-actie="geavanceerd" data-waarde="dicht">Klaar</button></div>
            <div class="standen">${fijn.map(([label, html]) => `<div class="stand"><div class="label">${label}</div>${html}</div>`).join("")}</div>
          </div></div>`
      : "";
    return `<div class="kaart"><h2>Stand voor de volgende beurt</h2>${slim}${wat}${knop}${venster}</div>`;
  }

  _verdiepingen() {
    const kaarten = this._data?.kaarten || [];
    return VERDIEPINGEN.map(([naam, label]) => {
      const kaart = kaarten.find((k) => k.naam.trim() === naam);
      return { naam, label, kaart, kan: Boolean(kaart && this._zichtbaar(kaart) && PLATTEGRONDEN[naam]) };
    });
  }

  // De gekozen verdieping (standaard de begane grond).
  _getoondeKaart() {
    const kiesbaar = this._verdiepingen().filter((v) => v.kan);
    if (!kiesbaar.length) return this._zichtbareKaarten()[0];
    return (kiesbaar.find((v) => v.naam === this._verdieping) || kiesbaar[0]).kaart;
  }

  _verdiepingKiezer() {
    const lijst = this._verdiepingen();
    if (!lijst.some((v) => v.kan)) return "";
    const gekozen = this._getoondeKaart()?.naam.trim();
    return `<div class="segment drie verdiepingen" role="tablist" aria-label="Verdieping">${lijst
      .map(
        (v) =>
          `<button role="tab" aria-selected="${v.naam === gekozen}" class="${v.naam === gekozen ? "actief" : ""}" data-actie="verdieping" data-waarde="${esc(v.naam)}" ${v.kan ? "" : "disabled"}>${esc(v.label)}</button>`,
      )
      .join("")}</div>`;
  }

  _inDock() {
    return this._st("vacuum").state === "docked" || IN_DOCK.has(this._waarde("status"));
  }

  // De kaart met het dock erop (en de kamer van het dock), als die bekend is.
  _dockPlek() {
    for (const kaart of this._data?.kaarten || []) {
      const p = this._plattegrond(kaart);
      const vlak = p?.dock && p.vlakken.find((v) => v.naam === p.dock);
      if (vlak) return { kaart, vlak, kamer: this._vlakKamer(kaart, vlak) };
    }
    return null;
  }

  // Status: altijd de verdieping waar de robot is (de kaart die hij gebruikt;
  // in het dock de verdieping van het dock).
  _robotKaart() {
    const dock = this._inDock() ? this._dockPlek() : null;
    if (dock) return dock.kaart;
    const robot = (this._waarde("kaart") || "").trim();
    return (this._data?.kaarten || []).find((k) => k.naam.trim() === robot) || this._getoondeKaart();
  }

  _kaart() {
    const kaart = this._robotKaart();
    if (!kaart) return "";
    const img = kaart.afbeelding ? this._hass.states[kaart.afbeelding] : undefined;
    const bron = img?.attributes?.entity_picture;
    const tekening = this._plattegrond(kaart);
    const soort = tekening && (this._kaartSoort !== "robot" || !bron) ? "plattegrond" : "robot";
    let plaatje;
    if (soort === "plattegrond") {
      // Huidige kamer alleen op de kaart waar de robot nu is.
      const robotKaart = (this._waarde("kaart") || "").trim();
      const robotKamer = this._waarde("kamer");
      const dock = this._inDock() ? this._dockPlek() : null;
      const inDock = Boolean(dock && dock.kaart === kaart && dock.kamer);
      let huidig = null;
      if (inDock) huidig = dock.kamer.id;
      else if (kaart.naam.trim() === robotKaart) huidig = kaart.kamers?.find((k) => k.naam === robotKamer)?.id ?? null;
      const kamerNu = huidig !== null ? tekening.vlakken.find((v) => this._vlakKamer(kaart, v)?.id === huidig) : undefined;
      const naam = esc(this._data?.naam || "De robot");
      let legenda = "";
      if (inDock) legenda = `<p class="sub legenda"><span class="stip"></span>${naam} staat in het dock in de ${esc(dock.vlak.naam.toLowerCase())}</p>`;
      else if (kamerNu) legenda = `<p class="sub legenda"><span class="stip"></span>${naam} is in de ${esc(kamerNu.naam.toLowerCase())}</p>`;
      plaatje = `${this._plattegrondSvg(kaart, { huidig })}${legenda}`;
    } else {
      plaatje = bron
        ? `<img class="plattegrond" src="${esc(bron)}" alt="Kaart ${esc(kaart.naam.trim())}" loading="lazy">`
        : `<p class="sub">Geen kaartafbeelding beschikbaar.</p>`;
    }
    const wissel =
      tekening && bron
        ? `<div class="tabjes rechts">${[
            ["plattegrond", "Plattegrond"],
            ["robot", "Robotkaart"],
          ]
            .map(([w, t]) => `<button class="${w === soort ? "actief" : ""}" data-actie="kaart-soort" data-waarde="${w}">${t}</button>`)
            .join("")}</div>`
        : "";
    const tijd = soort === "robot" && img?.state ? `<span class="chip">${esc(this._moment(img.state))}</span>` : "";
    const verdieping = VERDIEPINGEN.find(([n]) => n === kaart.naam.trim())?.[1] || kaart.naam.trim();
    return `<div class="kaart"><div class="rij"><h2>Kaart · ${esc(verdieping)}</h2>${tijd}</div>
      <div class="rij kaartkeuze">${wissel}</div>${plaatje}</div>`;
  }

  _dock() {
    const acties = DOCKACTIES.filter(([rol]) => this._id(rol));
    if (!acties.length) return "";
    const drogen = getal(this._waarde("dock_drogen_resterend"));
    const droogTekst = drogen ? `<p class="sub">Dweil droogt nog ${this._minuten(drogen * 60)}.</p>` : "";
    return `<div class="kaart"><h2>Dock</h2><p class="sub">Kies een actie en druk op Start. Een lopende actie stop je hier.</p>${droogTekst}<div class="dockrij">${acties
      .map(([rol, label]) => {
        const loopt = this._aan(rol);
        const klasse = loopt ? "loopt" : this._dockKeuze === rol ? "actief" : "";
        return `<button class="keuze groot ${klasse}" data-actie="dock-keuze" data-rol="${rol}" aria-pressed="${this._dockKeuze === rol}" ${this._bezig.has(`schakel:${rol}`) ? "disabled" : ""}>${loopt ? `Stop: ${label.toLowerCase()}` : label}</button>`;
      })
      .join("")}</div></div>`;
  }

  _laatste() {
    const rijen = [
      ["Begonnen", this._moment(this._waarde("start"))],
      ["Klaar", this._moment(this._waarde("eind"))],
      ["Duur", this._minuten(this._waarde("duur"))],
      ["Oppervlakte", this._waarde("oppervlakte") !== null ? `${fmt(this._waarde("oppervlakte"), 1)} m²` : "–"],
    ];
    return `<div class="kaart"><h2>Laatste schoonmaak</h2><dl class="gegevens">${rijen
      .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
      .join("")}</dl></div>`;
  }

  _status() {
    const meldingen = this._meldingen();
    const teLaat = this._teLaat();
    const meldHtml = meldingen.length
      ? `<div class="kaart waarschuwing">${meldingen
          .map((melding) => this._meldingHtml(melding))
          .join("")}</div>`
      : "";
    const onderhoud = teLaat
      ? `<button class="kaart regel-knop" data-actie="tab" data-waarde="onderhoud"><span>${teLaat} ${teLaat === 1 ? "onderdeel is" : "onderdelen zijn"} toe aan onderhoud</span><span class="chip waarschuwing">Bekijk</span></button>`
      : "";
    return `${meldHtml}${this._held()}${onderhoud}
      <div class="twee">${this._kaart()}${this._laatste()}</div>`;
  }

  // -- schoonmaken ------------------------------------------------------------

  _schoonmaken() {
    const routines = this._data.routines || [];
    const routineHtml = routines.length
      ? `<div class="kaart"><h2>Routines</h2><p class="sub">Ingesteld in de Roborock-app. Kies er een en druk op Start.</p>
        <div class="routines">${routines
          .map((r) => {
            const st = this._hass.states[r.entity_id];
            const weg = !st || st.state === "unavailable";
            const gekozen = this._routineKeuze === r.entity_id;
            return `<button class="routine ${gekozen ? "gekozen" : ""}" data-actie="routine" data-waarde="${esc(r.entity_id)}" aria-pressed="${gekozen}" ${weg ? "disabled" : ""}>
              ${icoon("routine")}<span>${esc(r.naam)}</span>${weg ? `<span class="chip">niet beschikbaar</span>` : ""}</button>`;
          })
          .join("")}</div></div>`
      : "";

    const staat = this._st("vacuum").state;
    const robotKaart = (this._waarde("kaart") || "").trim();
    // Met verdiepingkiezer alleen de gekozen verdieping, anders alle zichtbare.
    const kiezer = this._verdiepingKiezer();
    const kaarten = (kiezer ? [this._getoondeKaart()] : this._zichtbareKaarten()).filter((k) => k?.kamers?.length);
    if (this._keuze.kaart && !kaarten.some((k) => k.naam === this._keuze.kaart)) this._keuze = { kaart: null, ids: [] };
    const verdieping = (kaart) => {
      const ids = this._keuze.kaart === kaart.naam ? this._keuze.ids : [];
      const anders = robotKaart && kaart.naam.trim() !== robotKaart;
      const tekening = this._plattegrond(kaart)
        ? `<p class="sub">Tik de kamers aan in de volgorde waarin ze schoongemaakt moeten worden.</p>${this._plattegrondSvg(kaart, { kiesbaar: true, ids })}`
        : "";
      const los = this._losseKamers(kaart);
      const titel = VERDIEPINGEN.find(([n]) => n === kaart.naam.trim())?.[1] || kaart.naam.trim();
      return `<div class="kaart"><h2>${esc(titel)}</h2>${tekening}
        <div class="keuzes kamers">${los
          .map((k) => {
            const nr = ids.indexOf(k.id);
            return `<button class="keuze ${nr >= 0 ? "actief" : ""}" data-actie="kamer" data-kaart="${esc(kaart.naam)}" data-waarde="${k.id}">${nr >= 0 ? `<b>${nr + 1}</b>` : ""}${esc(this._kamerLabel(kaart, k))}</button>`;
          })
          .join("")}</div>
        ${
          ids.length
            ? `<div class="label boven">Hoe vaak</div>
        <div class="segment drie">${[1, 2, 3]
          .map((n) => `<button class="${n === this._herhalen ? "actief" : ""}" data-actie="herhalen" data-waarde="${n}">${n}×</button>`)
          .join("")}</div>`
            : ""
        }
        ${ids.length ? `<div class="knoppen"><button class="knop licht" data-actie="kamers-wis">Wissen</button></div>` : ""}
        ${ids.length && anders ? `<p class="sub">${esc(this._data?.naam || "De robot")} wisselt bij Start eerst naar ${esc(titel.toLowerCase())}.</p>` : ""}
        ${ids.length && staat === "cleaning" ? `<p class="sub">De robot is bezig; pauzeer of stop hem eerst.</p>` : ""}
      </div>`;
    };
    const kamerHtml = kaarten.length
      ? kaarten.map(verdieping).join("")
      : (this._data.kaarten || []).some((k) => k.kamers?.length)
        ? `<div class="kaart"><h2>Kamers</h2><p class="sub">Geen verdieping zichtbaar. Zet er een aan onder Instellingen.</p></div>`
        : `<div class="kaart"><h2>Kamers</h2><p class="sub">Geen kamerinformatie van de robot ontvangen.</p>
        <div class="knoppen"><button class="knop licht" data-actie="vernieuwen">Opnieuw ophalen</button></div></div>`;

    return `${this._bediening()}${this._startVoortgang()}${kiezer}<div class="twee"><div class="stapel">${kamerHtml}</div><div class="stapel">${this._standen()}${this._dock()}</div></div>${routineHtml}`;
  }

  // -- onderhoud --------------------------------------------------------------

  _onderhoud() {
    const onderdelen = ONDERDELEN.filter(([rol]) => this._id(rol))
      .map(([rol, naam, uitleg]) => ({ rol, naam, uitleg, uren: getal(this._waarde(rol)) }))
      .sort((a, b) => (a.uren ?? 1e9) - (b.uren ?? 1e9));
    const lijst = onderdelen
      .map(({ naam, uitleg, uren }) => {
        let chip;
        if (uren === null) chip = `<span class="chip">–</span>`;
        else if (uren <= 0) chip = `<span class="chip fout">${fmt(-uren)} u te laat</span>`;
        else if (uren < 10) chip = `<span class="chip waarschuwing">nog ${fmt(uren, 1)} u</span>`;
        else chip = `<span class="chip goed">nog ${fmt(uren)} u</span>`;
        return `<li><div><div class="rij-titel">${naam}</div><div class="sub">${uitleg}</div></div>${chip}</li>`;
      })
      .join("");

    const tanks = [
      ["dock_schoon_water", "Schoonwatertank", "Leeg", "Gevuld"],
      ["dock_vuil_water", "Vuilwatertank", "Vol", "In orde"],
      ["dock_middel", "Reinigingsmiddel", "Op", "In orde"],
      ["watertank", "Watertank robot", null, null],
      ["dweil_bevestigd", "Dweil", null, null],
    ].filter(([rol]) => this._id(rol));
    const tankLijst = tanks
      .map(([rol, naam, slecht, goed]) => {
        const aan = this._aan(rol);
        let chip;
        if (this._waarde(rol) === null) chip = `<span class="chip">–</span>`;
        else if (slecht) chip = aan ? `<span class="chip fout">${slecht}</span>` : `<span class="chip goed">${goed}</span>`;
        else chip = aan ? `<span class="chip goed">Bevestigd</span>` : `<span class="chip">Niet bevestigd</span>`;
        return `<li><span>${naam}</span>${chip}</li>`;
      })
      .join("");

    const totalen = [
      ["Schoonmaakbeurten", fmt(this._waarde("totaal_aantal"))],
      ["Totale tijd", this._waarde("totaal_tijd") !== null ? `${fmt(this._waarde("totaal_tijd"))} uur` : "–"],
      ["Totale oppervlakte", this._waarde("totaal_oppervlakte") !== null ? `${fmt(this._waarde("totaal_oppervlakte"))} m²` : "–"],
    ];

    return `<div class="kaart"><h2>Onderdelen</h2>
        <p class="sub">Uren tot het volgende onderhoud. Na vervangen of schoonmaken zet je de teller terug in de Roborock-app.</p>
        <ul class="lijst">${lijst}</ul></div>
      <div class="twee">
        ${tankLijst ? `<div class="kaart"><h2>Water en dweil</h2><ul class="lijst">${tankLijst}</ul></div>` : ""}
        <div class="kaart"><h2>Totalen</h2><dl class="gegevens">${totalen.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl></div>
      </div>`;
  }

  // -- instellingen -----------------------------------------------------------

  _schakelrij(rol, titel, sub = "") {
    if (!this._id(rol)) return "";
    const aan = this._aan(rol);
    return `<div class="schakelrij"><div><div class="rij-titel">${titel}</div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>
      <button class="schakelaar ${aan ? "aan" : ""}" role="switch" aria-checked="${aan}" aria-label="${esc(titel)}" data-actie="schakel" data-rol="${rol}" ${this._bezig.has(`schakel:${rol}`) ? "disabled" : ""}><span></span></button></div>`;
  }

  _tijdveld(rol, label) {
    if (!this._id(rol)) return "";
    const waarde = (this._waarde(rol) || "").slice(0, 5);
    return `<label>${label}<input type="time" data-rol="${rol}" value="${esc(waarde)}"></label>`;
  }

  _instellingen() {
    const nietStoren = this._id("niet_storen")
      ? `<div class="kaart">${this._schakelrij("niet_storen", "Niet storen", "Geen automatische starts, zachter geluid en geen lampjes.")}
        <div class="formulier twee-kol ${this._aan("niet_storen") ? "" : "gedimd"}">${this._tijdveld("niet_storen_van", "Vanaf")}${this._tijdveld("niet_storen_tot", "Tot")}</div></div>`
      : "";
    const vol = this._st("volume");
    const volume = vol
      ? `<div class="kaart"><h2>Volume</h2><label class="schuif"><input type="range" min="${vol.attributes.min ?? 0}" max="${vol.attributes.max ?? 100}" step="${vol.attributes.step ?? 1}" value="${esc(getal(vol.state) ?? 0)}" data-rol="volume"><output>${fmt(vol.state)} %</output></label></div>`
      : "";
    const leeg = this._id("dock_leegmodus")
      ? `<div class="kaart"><h2>Stofzak legen</h2><p class="sub">Hoe krachtig het dock de stofbak van de robot leegzuigt.</p>${this._keuzes("dock_leegmodus", this._opties("dock_leegmodus"), this._waarde("dock_leegmodus"))}</div>`
      : "";
    const overig = this._id("kinderslot") ? `<div class="kaart">${this._schakelrij("kinderslot", "Kinderslot", "Knoppen op de robot uitschakelen.")}</div>` : "";
    const kaarten = (this._data.kaarten || []).filter((k) => k.kamers?.length);
    const verdiepingen = kaarten.length
      ? `<div class="kaart"><h2>Verdiepingen en kamers</h2>
        <p class="sub">Welke verdiepingen het paneel toont en hoe de kamers heten. Een leeg veld gebruikt de naam uit de Roborock-app.</p>
        ${kaarten
          .map((kaart) => {
            const aan = this._zichtbaar(kaart);
            const namen = this._kamerInst(kaart.naam).namen || {};
            return `<div class="verdieping">
              <div class="schakelrij"><div class="rij-titel">${esc(kaart.naam.trim())}</div>
                <button class="schakelaar ${aan ? "aan" : ""}" role="switch" aria-checked="${aan}" aria-label="${esc(kaart.naam.trim())} tonen" data-actie="kaart-tonen" data-waarde="${esc(kaart.naam)}"><span></span></button></div>
              ${
                aan
                  ? `<div class="kamernamen">${kaart.kamers
                      .map(
                        (k) =>
                          `<label>${esc(k.naam)}<input type="text" maxlength="40" data-kaart="${esc(kaart.naam)}" data-kamer="${k.id}" value="${esc(namen[String(k.id)] || "")}" placeholder="${esc(kamerNaam(k.naam))}"></label>`,
                      )
                      .join("")}</div>`
                  : ""
              }</div>`;
          })
          .join("")}</div>`
      : "";
    return `<div class="twee">${nietStoren}${volume}</div>${verdiepingen}<div class="twee">${leeg}${overig}</div>
      <div class="kaart"><h2>Gegevens</h2><p class="sub">Routines, kaarten en kamers komen uit de Roborock-integratie. Nieuwe routines of kamers in de app?</p>
        <div class="knoppen"><button class="knop licht" data-actie="vernieuwen">Kaarten en kamers vernieuwen</button></div></div>`;
  }
}

const CSS = `
  :host {
    --rs-groen: var(--success-color, #2fb46e);
    /* Donkerder groen: witte tekst erop haalt een contrast van 4,5:1. */
    --rs-groen-vol: var(--paneel-knop-kleur, color-mix(in srgb, var(--rs-groen) 78%, #000));
    --rs-op-groen: var(--paneel-knop-tekst, #fff);
    --rs-blauw: #4a90e2;
    --rs-oranje: #f57c00;
    --rs-rood: var(--error-color, #db4437);
    --rs-rand: var(--divider-color, rgba(127,127,127,.25));
    --rs-kaart: var(--card-background-color, var(--ha-card-background, #fff));
    display: flex;
    flex-direction: column;
    height: 100%;
    padding-left: var(--safe-area-content-inset-left, 0px);
    padding-right: var(--safe-area-content-inset-right, 0px);
    box-sizing: border-box;
    background: var(--primary-background-color);
    color: var(--primary-text-color);
    font-family: var(--paper-font-body1_-_font-family, Roboto, system-ui, sans-serif);
    -webkit-font-smoothing: antialiased;
    font-variant-numeric: tabular-nums;
  }
  * { box-sizing: border-box; }
  button:active:not(:disabled) { opacity: .6; }
  button { -webkit-tap-highlight-color: transparent; font: inherit; }
  .kop {
    flex: none;
    display: flex; align-items: center; gap: 4px;
    --rs-veilig-boven: var(--safe-area-inset-top, env(safe-area-inset-top, 0px));
    height: calc(var(--header-height, 56px) + var(--rs-veilig-boven));
    padding: var(--rs-veilig-boven) 12px 0;
    background: var(--app-header-background-color, var(--primary-color));
    color: var(--app-header-text-color, #fff);
  }
  .titel { font-size: 20px; font-weight: 400; margin-left: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tabs {
    flex: none;
    /* Flex: een lange tabnaam (Schoonmaken) krijgt meer ruimte. */
    display: flex; gap: 4px;
    padding: 8px max(8px, calc((100% - 944px) / 2));
    background: var(--primary-background-color);
    border-bottom: 1px solid var(--rs-rand);
  }
  .tabs button {
    min-height: 40px; border-radius: 20px; border: 1px solid var(--rs-rand);
    background: var(--rs-kaart); color: var(--primary-text-color);
    font-size: 14px; cursor: pointer; padding: 0 6px; flex: 1 1 auto;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .tabs button.actief { background: var(--rs-groen-vol); border-color: var(--rs-groen-vol); color: var(--rs-op-groen); font-weight: 500; }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; }
  main {
    max-width: 960px; margin: 0 auto;
    padding: 12px 12px calc(24px + env(safe-area-inset-bottom));
    display: grid; gap: 12px;
    grid-template-columns: minmax(0, 1fr);
  }
  .twee { display: grid; gap: 12px; grid-template-columns: 1fr; align-items: start; }
  .twee:empty { display: none; }
  h2 { font-size: 16px; font-weight: 500; margin: 0 0 8px; }
  .kaart {
    background: var(--rs-kaart); border-radius: var(--ha-card-border-radius, 12px);
    border: 1px solid var(--rs-rand); padding: 14px 16px;
    box-shadow: var(--ha-card-box-shadow, none);
  }
  .kaart.waarschuwing { border-color: var(--rs-rood); }
  .label { font-size: 12px; color: var(--secondary-text-color); margin-bottom: 6px; }
  .label.boven { margin-top: 14px; }
  .sub { font-size: 13px; color: var(--secondary-text-color); margin: 4px 0 8px; line-height: 1.4; }
  .rij { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .rij h2 { margin: 0; }
  .rij-titel { font-size: 15px; font-weight: 500; }
  .ic { fill: currentColor; flex: none; }

  .melding { display: flex; align-items: center; gap: 10px; padding: 4px 0; color: color-mix(in srgb, var(--rs-rood) 60%, var(--primary-text-color)); font-weight: 500; flex-wrap: wrap; }
  .melding span { flex: 1; min-width: 160px; }
  .regel-knop {
    display: flex; justify-content: space-between; align-items: center; gap: 12px; width: 100%;
    color: var(--primary-text-color); text-align: left; cursor: pointer; font-size: 15px;
  }

  .held { display: grid; grid-template-columns: 110px 1fr; gap: 16px; align-items: center; }
  .naam { font-size: 22px; font-weight: 500; margin-bottom: 6px; }
  .meter { width: 100%; height: auto; }
  .meter-bak { fill: none; stroke: var(--rs-rand); stroke-width: 10; }
  .meter-vulling { fill: none; stroke-width: 10; stroke-linecap: round; transition: stroke-dasharray .6s; }
  .meter-getal { text-anchor: middle; font-size: 28px; font-weight: 500; fill: var(--primary-text-color); }
  .meter-pct { font-size: 14px; }
  .meter-label { text-anchor: middle; font-size: 11px; fill: var(--secondary-text-color); }
  .pil {
    display: inline-block; padding: 4px 14px; border-radius: 16px; font-weight: 500;
    background: color-mix(in srgb, var(--kleur) 18%, transparent); color: var(--primary-text-color);
    border: 1px solid var(--kleur);
  }
  .held .sub { margin: 8px 0 0; }
  .balk { height: 8px; border-radius: 4px; background: var(--rs-rand); overflow: hidden; margin-top: 10px; }
  .balk span { display: block; height: 100%; background: var(--rs-blauw); transition: width .6s; }

  .bedienrij { display: grid; grid-template-columns: 1.6fr 1fr 1fr 1fr; gap: 8px; }
  .bedien {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    min-height: 72px; padding: 8px 4px; border-radius: var(--ha-card-border-radius, 12px);
    border: 1px solid var(--rs-rand); background: var(--rs-kaart); color: var(--primary-text-color);
    font-size: 13px; cursor: pointer; text-align: center;
  }
  .bedien.hoofd { border: 2px solid var(--rs-groen); color: color-mix(in srgb, var(--rs-groen) 60%, var(--primary-text-color)); font-weight: 500; font-size: 15px; }
  .bedien.hoofd.aan { background: color-mix(in srgb, var(--rs-blauw) 78%, #000); border-color: color-mix(in srgb, var(--rs-blauw) 78%, #000); color: #fff; }
  .bedien.hoofd.klaar { background: var(--rs-groen-vol); border-color: var(--rs-groen-vol); color: var(--rs-op-groen); }
  .bedien small {
    font-size: 11px; font-weight: 400; line-height: 1.2; opacity: .9;
    max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .keuze.loopt { background: color-mix(in srgb, var(--rs-oranje) 66%, #000); border-color: color-mix(in srgb, var(--rs-oranje) 66%, #000); color: #fff; font-weight: 500; }
  .bedien.hoofd.bevestig { background: color-mix(in srgb, var(--rs-oranje) 66%, #000); border-color: color-mix(in srgb, var(--rs-oranje) 66%, #000); color: #fff; }
  .bedien:disabled, .keuze:disabled, .routine:disabled, .knop:disabled, .schakelaar:disabled { opacity: .45; cursor: default; }
  .bedien.loopt:disabled { opacity: 1; }
  .startregel { font-size: 14px; line-height: 1.4; }

  .standen { display: grid; gap: 12px; }
  .geavanceerd-knop {
    margin-top: 12px; padding: 10px 0 0; border: none; border-top: 1px solid var(--rs-rand);
    background: none; border-radius: 0;
  }
  .geavanceerd-knop > span { display: grid; gap: 2px; }
  .geavanceerd-knop .sub { margin: 0; }
  .venster-achter {
    position: fixed; inset: 0; z-index: 10; background: rgba(0, 0, 0, .45);
    display: flex; align-items: flex-end; justify-content: center;
  }
  .venster {
    width: 100%; max-width: 560px; max-height: 85vh; overflow-y: auto;
    background: var(--rs-kaart); color: var(--primary-text-color);
    border-radius: 16px 16px 0 0; padding: 16px 16px calc(20px + env(safe-area-inset-bottom));
  }
  .venster .rij { margin-bottom: 12px; }
  .venster .knop { min-height: 36px; }
  @media (min-width: 760px) {
    .venster-achter { align-items: center; }
    .venster { border-radius: var(--ha-card-border-radius, 12px); }
  }
  .stapel { display: grid; gap: 12px; align-content: start; }
  .stand-regel {
    display: block; width: 100%;
    margin-top: 10px; padding: 0; border: none; background: none; text-align: left; cursor: pointer;
    font-size: 13px; color: var(--secondary-text-color); line-height: 1.4;
  }
  .label-inline {
    font-size: 11px; text-transform: uppercase; letter-spacing: .05em;
    padding: 1px 6px; border-radius: 6px; border: 1px solid var(--rs-rand); margin-right: 6px;
  }
  .tabjes { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 4px; }
  .tabjes button {
    min-height: 30px; padding: 0 10px; border-radius: 15px; border: none; background: transparent;
    color: var(--secondary-text-color); font-size: 13px; cursor: pointer;
  }
  .tabjes button.actief { background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); color: var(--primary-text-color); font-weight: 500; }
  .verdieping { padding: 10px 0; border-top: 1px solid var(--rs-rand); }
  .verdieping:first-of-type { border-top: none; }
  .kamernamen { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; margin-top: 10px; }
  input[type="text"] {
    height: 40px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--rs-rand);
    background: var(--primary-background-color); color: var(--primary-text-color); font: inherit; font-size: 16px;
    width: 100%; min-width: 0;
  }
  .keuzes { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
  .keuzes:empty { display: none; }
  .keuzes.kamers .keuze { min-height: 44px; padding: 0 16px; font-size: 15px; }
  .keuze {
    min-height: 36px; padding: 0 12px; border-radius: 18px; border: 1px solid var(--rs-rand);
    background: transparent; color: var(--primary-text-color); font-size: 14px; cursor: pointer;
    display: inline-flex; align-items: center; gap: 6px;
  }
  .keuze.actief { background: var(--rs-groen-vol); border-color: var(--rs-groen-vol); color: var(--rs-op-groen); font-weight: 500; }
  .keuze b {
    display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px;
    border-radius: 50%; background: rgba(255,255,255,.3); font-size: 12px;
  }
  .keuze.groot { min-height: 48px; justify-content: center; }
  .dockrij { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .dockrij .keuze { padding: 0 6px; font-size: 13px; }
  .kaartkeuze { justify-content: space-between; margin-top: 4px; }
  .kaartkeuze:empty { display: none; }
  .tabjes.rechts { margin-left: auto; }
  .plattegrond-svg { display: block; width: 100%; height: auto; max-height: 65vh; margin-top: 8px; }
  .plattegrond-svg .vlakken polygon { fill: color-mix(in srgb, var(--primary-text-color) 4%, var(--rs-kaart)); transition: fill .2s; }
  .plattegrond-svg .vlakken polygon.niet { fill: color-mix(in srgb, var(--primary-text-color) 12%, var(--rs-kaart)); }
  .plattegrond-svg .vlakken polygon.nu { fill: color-mix(in srgb, var(--rs-oranje) 60%, var(--rs-kaart)); }
  .plattegrond-svg .vlakken polygon.kies { cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .plattegrond-svg .vlakken polygon.gekozen { fill: color-mix(in srgb, var(--rs-groen) 35%, var(--rs-kaart)); }
  @media (hover: hover) {
    .plattegrond-svg .vlakken polygon.kies:not(.gekozen):hover { fill: color-mix(in srgb, var(--rs-groen) 12%, var(--rs-kaart)); }
  }
  .plattegrond-svg .blokken rect { fill: color-mix(in srgb, var(--primary-text-color) 18%, var(--rs-kaart)); }
  .plattegrond-svg .trap { fill: none; stroke: var(--secondary-text-color); stroke-width: 3; opacity: .6; }
  .plattegrond-svg .muren, .plattegrond-svg .deuren, .plattegrond-svg .labels, .plattegrond-svg .blokken, .plattegrond-svg .trap { pointer-events: none; }
  .plattegrond-svg .muren polygon { fill: none; stroke: var(--primary-text-color); stroke-width: 9; stroke-linejoin: miter; opacity: .75; }
  .plattegrond-svg .deuren line { stroke: var(--rs-kaart); stroke-width: 18; }
  .plattegrond-svg text { text-anchor: middle; font-size: 46px; font-weight: 500; fill: var(--primary-text-color); }
  .plattegrond-svg text.klein { font-size: 36px; }
  .plattegrond-svg text.mini { font-size: 29px; }
  .plattegrond-svg text.niet { fill: var(--secondary-text-color); font-weight: 400; }
  .legenda { display: flex; align-items: center; gap: 8px; margin: 6px 0 0; }
  .stip { width: 12px; height: 12px; border-radius: 3px; flex: none; background: color-mix(in srgb, var(--rs-oranje) 60%, var(--rs-kaart)); border: 1px solid var(--rs-oranje); }
  .plattegrond-svg .badge { fill: var(--rs-groen); }
  .plattegrond-svg text.badge-nr { font-size: 36px; font-weight: 700; fill: #fff; }
  .plattegrond { display: block; width: 100%; max-height: 70vh; object-fit: contain; margin-top: 8px; border-radius: 8px; }

  .routines { display: grid; gap: 8px; }
  .routine {
    display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 8px 14px;
    border-radius: var(--ha-card-border-radius, 12px); border: 1px solid var(--rs-rand);
    background: transparent; color: var(--primary-text-color); font-size: 15px; text-align: left; cursor: pointer;
  }
  .routine span:first-of-type { flex: 1; }
  .routine .ic { color: var(--rs-groen); }
  .routine.bevestig, .routine.gekozen { background: var(--rs-groen-vol); border-color: var(--rs-groen-vol); color: var(--rs-op-groen); }
  .routine.bevestig .ic, .routine.gekozen .ic { color: var(--rs-op-groen); }

  .knoppen { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
  .knop {
    min-height: 44px; padding: 0 18px; border-radius: 22px; border: none;
    background: var(--rs-groen-vol); color: var(--rs-op-groen); font-weight: 500; cursor: pointer;
  }
  .knop.klein { min-height: 36px; padding: 0 14px; font-size: 14px; }
  .knop.licht { background: transparent; color: color-mix(in srgb, var(--rs-groen) 60%, var(--primary-text-color)); border: 1px solid var(--rs-groen); }
  .segment { display: grid; border: 1px solid var(--rs-rand); border-radius: 22px; overflow: hidden; }
  .segment.drie { grid-template-columns: repeat(3, 1fr); max-width: 280px; }
  .segment.verdiepingen { max-width: 480px; width: 100%; background: var(--rs-kaart); }
  .segment.verdiepingen button { font-size: 14px; padding: 0 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kaart .segment.verdiepingen { margin: 10px 0 4px; }
  .segment button:disabled { opacity: .4; cursor: default; }
  .segment button + button { border-left: 1px solid var(--rs-rand); }
  .segment button { min-height: 40px; border: none; background: transparent; color: var(--primary-text-color); cursor: pointer; }
  .segment button.actief { background: var(--rs-groen-vol); color: var(--rs-op-groen); }

  .chip {
    display: inline-block; font-size: 12px; padding: 3px 9px; border-radius: 10px; white-space: nowrap;
    background: color-mix(in srgb, var(--secondary-text-color) 15%, transparent); color: var(--secondary-text-color);
  }
  .chip.goed { background: color-mix(in srgb, var(--rs-groen) 18%, transparent); color: color-mix(in srgb, var(--rs-groen) 60%, var(--primary-text-color)); }
  .chip.waarschuwing { background: color-mix(in srgb, var(--rs-oranje) 20%, transparent); color: color-mix(in srgb, var(--rs-oranje) 60%, var(--primary-text-color)); }
  .chip.fout { background: color-mix(in srgb, var(--rs-rood) 18%, transparent); color: color-mix(in srgb, var(--rs-rood) 60%, var(--primary-text-color)); }

  .lijst { list-style: none; margin: 0; padding: 0; }
  .lijst li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--rs-rand); }
  .lijst li:last-child { border-bottom: none; }
  .lijst .sub { margin: 2px 0 0; }
  .gegevens { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0; font-size: 14px; }
  .gegevens dt { color: var(--secondary-text-color); }
  .gegevens dd { margin: 0; text-align: right; }

  .schakelrij { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .schakelrij .sub { margin: 2px 0 0; }
  .schakelaar {
    flex: none; width: 52px; height: 32px; border-radius: 16px; border: none; padding: 0;
    background: var(--rs-rand); position: relative; cursor: pointer; transition: background .2s;
  }
  .schakelaar span {
    position: absolute; top: 4px; left: 4px; width: 24px; height: 24px; border-radius: 50%;
    background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.3); transition: transform .2s;
  }
  .schakelaar.aan { background: var(--rs-groen); }
  .schakelaar.aan span { transform: translateX(20px); }
  .formulier { display: grid; gap: 12px; margin-top: 12px; }
  .formulier.twee-kol { grid-template-columns: 1fr 1fr; }
  .formulier.gedimd { opacity: .55; }
  label { display: grid; gap: 6px; font-size: 13px; color: var(--secondary-text-color); }
  input[type="time"] {
    -webkit-appearance: none; appearance: none;
    height: 44px; line-height: 42px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--rs-rand);
    background: var(--primary-background-color); color: var(--primary-text-color); font: inherit; font-size: 16px;
    width: 100%; min-width: 0; display: block; text-align: left;
  }
  input[type="time"]::-webkit-date-and-time-value { text-align: left; margin: 0; line-height: 42px; }
  input[type="time"]::-webkit-datetime-edit { padding: 0; line-height: 42px; }
  .schuif { display: flex; align-items: center; gap: 12px; }
  input[type="range"] { flex: 1; min-height: 32px; accent-color: var(--rs-groen); }
  output { color: var(--primary-text-color); font-weight: 500; min-width: 48px; text-align: right; }

  @media (min-width: 760px) {
    main { padding: 12px 24px 32px; gap: 16px; }
    .twee { grid-template-columns: 1fr 1fr; gap: 16px; }
    .held { grid-template-columns: 140px 1fr; }
  }
  @media (max-width: 400px) {
    .tabs button { font-size: 12px; }
  }
  @media (max-width: 340px) {
    .bedienrij { grid-template-columns: 1fr 1fr; }
    .bedien.hoofd { grid-column: 1 / -1; }
    .dockrij { grid-template-columns: 1fr; }
  }
`;

// Bij een nieuwe versie terwijl de app open staat is de naam al bezet.
if (!customElements.get("robotstofzuiger-panel")) {
  customElements.define("robotstofzuiger-panel", RobotstofzuigerPanel);
}
