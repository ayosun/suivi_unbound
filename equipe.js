/* Page Mon équipe : on choisit jusqu'à 6 Pokémon vivants et on voit les forces et faiblesses de l'équipe */

const MAIN_KEY = "nuzlocke-unbound-v1";
const KEY = "nuzlocke-unbound-equipe-v1";
const MAX = 6;
const T = window.TYPES_DATA;
const FORMES = window.FORMES || {};
const SEXE_DIFF = window.SEXE_DIFF || {};

const FORME_SUFFIX = { alola: "d'Alola", galar: "de Galar", hisui: "de Hisui", paldea: "de Paldea" };

// Couleurs des types (1 Normal … 18 Fée)
const TYPE_COLORS = {
  1: "#9a9a8a", 2: "#c03028", 3: "#8f7fd9", 4: "#a040a0", 5: "#c9a54c", 6: "#b8a038", 7: "#98a820", 8: "#705898", 9: "#9a9ab8",
  10: "#e8702f", 11: "#4f86e8", 12: "#5fb84a", 13: "#e0b81c", 14: "#ef5a85", 15: "#78c8c8", 16: "#6a3cf0", 17: "#705848", 18: "#e38fbd",
};
const ALL_TYPES = Array.from({ length: 18 }, (_, i) => i + 1);

/* ---------- Utilitaires ---------- */

const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const DEX = {};
for (const [n, id] of Object.entries(window.POKEDEX_FR || {})) DEX[norm(n)] = id;

// Nom -> numéro, avec tolérance d'une faute de frappe (comme sur la page Suivi)
function findSpecies(name) {
  const n = norm(name);
  if (!n) return null;
  if (DEX[n]) return DEX[n];
  if (n.length < 4) return null;
  let best = null, bd = 2;
  for (const k in DEX) {
    if (Math.abs(k.length - n.length) > 1) continue;
    const d = lev(n, k);
    if (d < bd) { bd = d; best = DEX[k]; }
  }
  return best;
}

// Numéro de la forme (régionale ou femelle à part) pour les types et le sprite
function formId(sid, forme, sexe) {
  if (forme && FORMES[sid] && FORMES[sid][forme]) return FORMES[sid][forme];
  if (sexe === "F" && SEXE_DIFF[sid] > 1) return SEXE_DIFF[sid];
  return sid;
}

function spriteUrl(sid, forme, sexe, shiny) {
  const base = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/" + (shiny ? "shiny/" : "");
  const id = formId(sid, forme, sexe);
  if (id === sid && sexe === "F" && SEXE_DIFF[sid] === 1) return base + "female/" + sid + ".png";
  return base + id + ".png";
}
window.spriteFallback = (img) => {
  if (img.src.includes("/female/")) img.src = img.src.replace("/female/", "/");
  else img.style.visibility = "hidden";
};

const typeBadge = (t) => `<span class="type" style="background:${TYPE_COLORS[t]}">${esc(T.types[t])}</span>`;

/* ---------- Types ---------- */

const effect = (atk, defTypes) => defTypes.reduce((m, d) => m * T.eff[atk - 1][d - 1], 1);

function defensive(defTypes) {
  const groups = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] };
  for (const t of ALL_TYPES) {
    const e = effect(t, defTypes);
    if (e in groups) groups[e].push(t);
  }
  return groups;
}

/* ---------- Données ---------- */

function loadMain() {
  try { return JSON.parse(localStorage.getItem(MAIN_KEY)); } catch { return null; }
}
function loadSel() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(s?.selection) ? s.selection : [];
  } catch { return []; }
}

const main = loadMain();
let selection = loadSel();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ selection })); } catch (e) { console.warn(e); } };

// Pokémon vivants, avec leurs types
const vivants = (main?.encounters || [])
  .filter((e) => e.statut === "Vivant")
  .map((e) => {
    const sid = findSpecies(e.pokemon);
    const id = sid ? formId(sid, e.forme, e.sexe) : null;
    return {
      ...e,
      sid,
      types: id ? T.poke[id] || [] : [],
      nom: e.pokemon + (e.forme && FORME_SUFFIX[e.forme] ? " " + FORME_SUFFIX[e.forme] : "") + (e.sexe === "M" ? " ♂" : e.sexe === "F" ? " ♀" : ""),
      sprite: sid ? spriteUrl(sid, e.forme, e.sexe, e.shiny) : "",
    };
  });

// On retire de la sélection les Pokémon qui ne sont plus vivants
selection = selection.filter((id) => vivants.some((v) => v.id === id)).slice(0, MAX);

/* ---------- Rendu ---------- */

const ROWS = [
  ["4", "Très faible", "×4", "weak"],
  ["2", "Faible", "×2", "weak"],
  ["0.5", "Résiste", "×½", "res"],
  ["0.25", "Résiste bien", "×¼", "res"],
  ["0", "Immunisé", "×0", "imm"],
];

function render() {
  $("#count").textContent = `${selection.length} / ${MAX} dans l'équipe`;
  const empty = $("#picker-empty");
  empty.hidden = vivants.length > 0;
  if (!main) empty.innerHTML = 'Ouvre d\'abord la page <a href="index.html">Suivi</a> sur ce navigateur pour charger tes Pokémon.';
  else empty.textContent = "Aucun Pokémon vivant dans ton suivi.";

  const full = selection.length >= MAX;
  $("#picker").innerHTML = vivants.map((v) => {
    const on = selection.includes(v.id);
    return `<button type="button" class="pick ${on ? "on" : ""}" data-id="${v.id}" ${!on && full ? "disabled" : ""}>
      ${v.sprite ? `<img src="${v.sprite}" alt="" onerror="spriteFallback(this)" />` : ""}
      <span class="pick-name">${esc(v.nom)}</span>
      <span class="types">${v.types.map(typeBadge).join("")}</span>
      <span class="pick-lieu muted">${esc(v.lieu)}</span>
    </button>`;
  }).join("");

  const team = selection.map((id) => vivants.find((v) => v.id === id)).filter((v) => v && v.types.length);
  $("#summary-panel").hidden = team.length === 0;
  renderSummary(team);
  renderCoverage(team);
  renderCards(team);
}

function renderSummary(team) {
  if (!team.length) return;
  const rows = ALL_TYPES.map((t) => {
    const effs = team.map((v) => effect(t, v.types));
    return {
      t,
      weak: effs.filter((e) => e > 1).length,
      res: effs.filter((e) => e < 1).length,
      who: team.filter((v, i) => effs[i] > 1).map((v) => v.pokemon),
    };
  }).sort((a, b) => b.weak - b.res - (a.weak - a.res) || b.weak - a.weak);
  $("#summary").innerHTML = `<div class="sum-grid">${rows.map((r) => `
    <div class="sum ${r.weak > r.res ? "danger" : r.res > r.weak ? "safe" : ""}" title="${r.who.length ? "Faibles : " + esc(r.who.join(", ")) : ""}">
      ${typeBadge(r.t)}
      <span>${r.weak ? `<b>${r.weak}</b> faible${r.weak > 1 ? "s" : ""}` : ""}${r.weak && r.res ? " · " : ""}${r.res ? `${r.res} résiste${r.res > 1 ? "nt" : ""}` : ""}${!r.weak && !r.res ? '<span class="muted">neutre</span>' : ""}</span>
    </div>`).join("")}</div>`;
}

function renderCoverage(team) {
  if (!team.length) return;
  const myTypes = [...new Set(team.flatMap((v) => v.types))];
  const hit = ALL_TYPES.filter((d) => myTypes.some((a) => T.eff[a - 1][d - 1] === 2));
  const miss = ALL_TYPES.filter((d) => !hit.includes(d));
  $("#coverage").innerHTML = `
    <div class="line good"><span class="lbl">Touché en super efficace <b>${hit.length}/18</b></span><span class="list">${hit.map(typeBadge).join("") || '<span class="muted">aucun</span>'}</span></div>
    ${miss.length ? `<div class="line bad"><span class="lbl">Pas couvert</span><span class="list">${miss.map(typeBadge).join("")}</span></div>` : ""}`;
}

function renderCards(team) {
  $("#cards").innerHTML = team.map((v) => {
    const def = defensive(v.types);
    return `
    <article class="mon">
      <header>
        <img src="${v.sprite}" alt="" onerror="spriteFallback(this)" />
        <div class="grow">
          <strong>${esc(v.nom)}</strong>
          <div class="types">${v.types.map(typeBadge).join("")}</div>
        </div>
      </header>
      <div class="block">
        <h4>Quand on l'attaque</h4>
        ${ROWS.filter(([k]) => def[k].length).map(([k, label, mult, cls]) => `
          <div class="line ${cls}"><span class="lbl">${label} <b>${mult}</b></span><span class="list">${def[k].map(typeBadge).join("")}</span></div>`).join("")}
      </div>
    </article>`;
  }).join("");
}

/* ---------- Événements ---------- */

$("#picker").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-id]");
  if (!b || b.disabled) return;
  const id = b.dataset.id;
  if (selection.includes(id)) selection = selection.filter((x) => x !== id);
  else if (selection.length < MAX) selection.push(id);
  save();
  render();
});

/* ---------- Démarrage ---------- */

$("#alert-data").hidden = !!(window.TYPES_DATA && window.POKEDEX_FR);
render();
save();
