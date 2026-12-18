/* Page Équipes : ton équipe (choisie parmi tes vivants) + une équipe adverse avec ses forces et faiblesses de types */

const MAIN_KEY = "nuzlocke-unbound-v1";
const TEAM_KEY = "nuzlocke-unbound-equipe-v1";
const FOE_KEY = "nuzlocke-unbound-adversaires-v1";
const MAX = 6;
const T = window.TYPES_DATA;
const FORMES = window.FORMES || {};
const SEXE_DIFF = window.SEXE_DIFF || {};

const FORME_LABEL = {
  alola: "Alola", galar: "Galar", hisui: "Hisui", paldea: "Paldea",
  mega: "Méga", "mega-x": "Méga X", "mega-y": "Méga Y", primal: "Primo",
};
const FORME_SUFFIX = {
  alola: "d'Alola", galar: "de Galar", hisui: "de Hisui", paldea: "de Paldea",
  mega: "(Méga)", "mega-x": "(Méga X)", "mega-y": "(Méga Y)", primal: "(Primo)",
};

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
const uid = () => Math.random().toString(36).slice(2, 10);

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const DEX = {};
const NOM = {};
for (const [n, id] of Object.entries(window.POKEDEX_FR || {})) { DEX[norm(n)] = id; NOM[id] = n; }

// Nom -> numéro, avec tolérance d'une faute de frappe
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

const formesOf = (sid) => (sid ? [...Object.keys(FORMES[sid] || {}), ...Object.keys(T.megas[sid] || {})] : []);

// Numéro de la forme (régionale, Méga ou femelle à part) pour les types et le sprite
function formId(sid, forme, sexe) {
  if (forme && FORMES[sid] && FORMES[sid][forme]) return FORMES[sid][forme];
  if (forme && T.megas[sid] && T.megas[sid][forme]) return T.megas[sid][forme];
  if (sexe === "F" && SEXE_DIFF[sid] > 1) return SEXE_DIFF[sid];
  return sid;
}

function spriteUrl(sid, forme, sexe, shiny) {
  if (!sid) return "";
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

// Types que ses attaques de son propre type touchent fort / peu
function offensive(types) {
  return types.map((t) => ({
    type: t,
    strong: ALL_TYPES.filter((d) => T.eff[t - 1][d - 1] === 2),
    weak: ALL_TYPES.filter((d) => T.eff[t - 1][d - 1] === 0.5),
    none: ALL_TYPES.filter((d) => T.eff[t - 1][d - 1] === 0),
  }));
}

/* ---------- Données ---------- */

const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); } };

const main = readJSON(MAIN_KEY);

// Tes Pokémon vivants, avec leurs types
const vivants = (main?.encounters || [])
  .filter((e) => e.statut === "Vivant")
  .map((e) => {
    const sid = findSpecies(e.pokemon);
    const id = sid ? formId(sid, e.forme, e.sexe) : null;
    return {
      ...e,
      types: id ? T.poke[id] || [] : [],
      nom: e.pokemon + (e.forme && FORME_SUFFIX[e.forme] ? " " + FORME_SUFFIX[e.forme] : "") + (e.sexe === "M" ? " ♂" : e.sexe === "F" ? " ♀" : ""),
      sprite: spriteUrl(sid, e.forme, e.sexe, e.shiny),
    };
  });

let selection = (readJSON(TEAM_KEY)?.selection || []).filter((id) => vivants.some((v) => v.id === id)).slice(0, MAX);
const saveTeam = () => writeJSON(TEAM_KEY, { selection });

const foesState = (() => {
  const s = readJSON(FOE_KEY);
  return s && Array.isArray(s.foes) ? s : { foes: [], current: null };
})();
const saveFoes = () => writeJSON(FOE_KEY, foesState);

function currentFoe() {
  if (!foesState.foes.length) foesState.foes.push({ id: uid(), nom: "Nouvel adversaire", mons: [] });
  let f = foesState.foes.find((x) => x.id === foesState.current);
  if (!f) { f = foesState.foes[0]; foesState.current = f.id; }
  return f;
}

/* ---------- Mon équipe ---------- */

function renderTeam() {
  $("#count").textContent = `${selection.length} / ${MAX}`;
  const empty = $("#picker-empty");
  empty.hidden = vivants.length > 0;
  if (!main) empty.innerHTML = 'Ouvre d\'abord la page <a href="index.html">Suivi</a> sur ce navigateur pour charger tes Pokémon.';
  else empty.textContent = "Aucun Pokémon vivant dans ton suivi.";

  const full = selection.length >= MAX;
  // Les Pokémon de l'équipe d'abord, dans l'ordre où tu les as choisis
  const ordered = [...selection.map((id) => vivants.find((v) => v.id === id)), ...vivants.filter((v) => !selection.includes(v.id))];
  $("#picker").innerHTML = ordered.map((v) => {
    const on = selection.includes(v.id);
    return `<button type="button" class="pick ${on ? "on" : ""}" data-id="${v.id}" ${!on && full ? "disabled" : ""}>
      ${v.sprite ? `<img src="${v.sprite}" alt="" onerror="spriteFallback(this)" />` : ""}
      <span class="pick-name">${esc(v.nom)}</span>
      <span class="types">${v.types.map(typeBadge).join("")}</span>
    </button>`;
  }).join("");
}

$("#picker").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-id]");
  if (!b || b.disabled) return;
  const id = b.dataset.id;
  if (selection.includes(id)) selection = selection.filter((x) => x !== id);
  else if (selection.length < MAX) selection.push(id);
  saveTeam();
  renderTeam();
});

/* ---------- Équipe adverse ---------- */

const ROWS = [
  ["4", "Très faible", "×4", "weak"],
  ["2", "Faible", "×2", "weak"],
  ["0.5", "Résiste", "×½", "res"],
  ["0.25", "Résiste bien", "×¼", "res"],
  ["0", "Immunisé", "×0", "imm"],
];

function renderFoe() {
  const foe = currentFoe();
  $("#foe-select").innerHTML = foesState.foes.map((f) => `<option value="${f.id}">${esc(f.nom || "Sans nom")}</option>`).join("");
  $("#foe-select").value = foe.id;
  $("#foe-name").value = foe.nom || "";
  $("#foe-empty").hidden = foe.mons.length > 0;

  $("#cards").innerHTML = foe.mons.map((m) => {
    const sid = findSpecies(m.pokemon);
    const types = sid ? T.poke[formId(sid, m.forme)] || [] : [];
    const formes = formesOf(sid);
    const name = sid ? NOM[sid] + (m.forme ? " " + FORME_SUFFIX[m.forme] : "") : m.pokemon;
    const def = defensive(types);
    const off = offensive(types);
    return `
    <article class="mon" data-foe-mon="${m.id}">
      <header>
        <img src="${spriteUrl(sid, m.forme)}" alt="" onerror="spriteFallback(this)" />
        <div class="grow">
          <strong>${esc(name)}</strong>
          <div class="types">${types.map(typeBadge).join("") || '<span class="muted">Pokémon inconnu</span>'}</div>
        </div>
        ${formes.length ? `<select data-forme>
          <option value="">Normale</option>
          ${formes.map((f) => `<option value="${f}" ${m.forme === f ? "selected" : ""}>${FORME_LABEL[f] || f}</option>`).join("")}
        </select>` : ""}
        <button class="row-edit" data-remove title="Retirer">✕</button>
      </header>
      ${types.length ? `
      <div class="block">
        <h4>Quand tu l'attaques</h4>
        ${ROWS.filter(([k]) => def[k].length).map(([k, label, mult, cls]) => `
          <div class="line ${cls}"><span class="lbl">${label} <b>${mult}</b></span><span class="list">${def[k].map(typeBadge).join("")}</span></div>`).join("")}
      </div>
      <div class="block">
        <h4>Ses attaques de son type</h4>
        ${off.map((o) => `
          <div class="line off"><span class="lbl">${typeBadge(o.type)} fort contre</span><span class="list">${o.strong.map(typeBadge).join("") || '<span class="muted">rien</span>'}</span></div>
          ${o.weak.length || o.none.length ? `<div class="line off-weak"><span class="lbl">peu efficace sur</span><span class="list">${o.weak.map(typeBadge).join("")}${o.none.map((t) => typeBadge(t) + '<span class="zero">×0</span>').join("")}</span></div>` : ""}`).join("")}
      </div>` : ""}
    </article>`;
  }).join("");

  renderSummary(foe);
}

function renderSummary(foe) {
  const typed = foe.mons
    .map((m) => { const sid = findSpecies(m.pokemon); return sid ? T.poke[formId(sid, m.forme)] : null; })
    .filter(Boolean);
  $("#summary-panel").hidden = typed.length < 2;
  if (typed.length < 2) return;
  const rows = ALL_TYPES.map((t) => {
    const effs = typed.map((ty) => effect(t, ty));
    return { t, weak: effs.filter((e) => e > 1).length, res: effs.filter((e) => e < 1).length };
  }).sort((a, b) => b.weak - b.res - (a.weak - a.res) || b.weak - a.weak);
  $("#summary").innerHTML = `<div class="sum-grid">${rows.map((r) => `
    <div class="sum ${r.weak > r.res ? "good" : r.res > r.weak ? "bad" : ""}">
      ${typeBadge(r.t)}
      <span>${r.weak ? `<b>${r.weak}</b> faible${r.weak > 1 ? "s" : ""}` : ""}${r.weak && r.res ? " · " : ""}${r.res ? `${r.res} résiste${r.res > 1 ? "nt" : ""}` : ""}${!r.weak && !r.res ? '<span class="muted">neutre</span>' : ""}</span>
    </div>`).join("")}</div>`;
}

function addPokemon() {
  const input = $("#add-pokemon");
  const v = input.value.trim();
  if (!v) return;
  const sid = findSpecies(v);
  if (!sid) { input.classList.add("bad"); return; }
  currentFoe().mons.push({ id: uid(), pokemon: NOM[sid], forme: "" });
  input.value = "";
  input.classList.remove("bad");
  saveFoes();
  renderFoe();
  input.focus();
}

$("#add-btn").addEventListener("click", addPokemon);
$("#add-pokemon").addEventListener("keydown", (ev) => { if (ev.key === "Enter") addPokemon(); });
$("#add-pokemon").addEventListener("input", (ev) => ev.target.classList.remove("bad"));

$("#cards").addEventListener("click", (ev) => {
  if (!ev.target.closest("[data-remove]")) return;
  const id = ev.target.closest("[data-foe-mon]").dataset.foeMon;
  const foe = currentFoe();
  foe.mons = foe.mons.filter((m) => m.id !== id);
  saveFoes();
  renderFoe();
});

$("#cards").addEventListener("change", (ev) => {
  if (!ev.target.matches("[data-forme]")) return;
  const id = ev.target.closest("[data-foe-mon]").dataset.foeMon;
  currentFoe().mons.find((m) => m.id === id).forme = ev.target.value;
  saveFoes();
  renderFoe();
});

$("#foe-name").addEventListener("input", (ev) => {
  currentFoe().nom = ev.target.value;
  saveFoes();
  const opt = $("#foe-select").selectedOptions[0];
  if (opt) opt.textContent = ev.target.value || "Sans nom";
});

$("#foe-select").addEventListener("change", (ev) => { foesState.current = ev.target.value; saveFoes(); renderFoe(); });

$("#foe-new").addEventListener("click", () => {
  const f = { id: uid(), nom: "Nouvel adversaire", mons: [] };
  foesState.foes.push(f);
  foesState.current = f.id;
  saveFoes();
  renderFoe();
  $("#foe-name").select();
});

$("#foe-delete").addEventListener("click", () => {
  const f = currentFoe();
  if (!confirm(`Supprimer « ${f.nom} » ?`)) return;
  foesState.foes = foesState.foes.filter((x) => x.id !== f.id);
  foesState.current = null;
  saveFoes();
  renderFoe();
});

/* ---------- Démarrage ---------- */

$("#alert-data").hidden = !!(window.TYPES_DATA && window.POKEDEX_FR);
$("#dl-pokemon").innerHTML = Object.keys(window.POKEDEX_FR || {}).map((n) => `<option value="${esc(n)}">`).join("");
renderTeam();
renderFoe();
saveTeam();
saveFoes();
