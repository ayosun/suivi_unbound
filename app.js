/* Nuzlocke · Pokémon Unbound — tout tourne dans le navigateur, données en localStorage */

const STORAGE_KEY = "nuzlocke-unbound-v1";

// Codes d'obtention repris de la légende du fichier Excel
const OBTENTIONS = {
  1: "Capturé",
  2: "Raté",
  3: "Pris pour échange",
  4: "Reçu",
  5: "Casino",
  6: "Starter",
  7: "Légendaire",
  8: "Boss",
};

// Couleurs reprises de la mise en forme conditionnelle de l'Excel : [fond, texte]
const OBT_COULEURS = {
  1: ["#00B050", "#ffffff"],
  2: ["#FF0000", "#ffffff"],
  3: ["#0070C0", "#ffffff"],
  4: ["#FFC000", "#1d1d1b"],
  5: ["#9966CC", "#ffffff"],
  6: ["#00B0F0", "#1d1d1b"],
  7: ["#000000", "#ffffff"],
  8: ["#808080", "#ffffff"],
};

const obtBadge = (k) => {
  const [bg, fg] = OBT_COULEURS[k] || ["#ccc", "#000"];
  return `<span class="obt-pill" style="background:${bg};color:${fg}">${k} – ${esc(OBTENTIONS[k])}</span>`;
};

const STATUTS = ["Vivant", "KO"];

// Formes régionales : clé -> suffixe affiché après le nom
const FORMES_LABEL = {
  alola: "d'Alola",
  galar: "de Galar",
  hisui: "de Hisui",
  paldea: "de Paldea",
};

const DEFAULT_CAPS = [20, 26, 32, 36, 40, 45, 52, 57, 61, 75];

// Données importées du fichier Excel
// [lieu, pokémon, shiny, obtention, statut, forme, évolué depuis]
const DEFAULT_ENCOUNTERS = [
  ["Grotte Stalactite", "Lippouti", false, 1, "KO"],
  ["Route 1", "Stalgamin", false, 1, "KO"],
  ["Route 3", "Ptitard", false, 1, "KO"],
  ["Dresco", "Couaneton", false, 4, "KO"],
  ["Route 5", "Chacripan", false, 2, "KO"],
  ["Boissombre", "Grainipiot", false, 1, "Vivant"],
  ["Paradis Floral", "Flabébé", false, 1, "Vivant"],
  ["Route 2", "Riolu", false, 1, "Vivant"],
  ["Route 4", "Hoothoot", false, 1, "Vivant"],
  ["Volcan Cendré", "Gravalanch", false, 1, "Vivant", "", ["Racaillou"]],
  ["Grotte Stalactite", "Sabelette", false, 3, "Vivant", "alola"],
  ["Bélenbourg", "Rapion", false, 4, "Vivant"],
  ["Base Ombre", "Terhal", false, 6, "Vivant"],
  ["Route 5", "Gruikui", false, 4, "Vivant"],
].map(([lieu, pokemon, shiny, obtention, statut, forme = "", historique = []]) => ({
  id: uid(), lieu, pokemon, shiny, obtention, statut, forme, historique, sexe: "",
}));

/* ---------- Utilitaires ---------- */

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

const norm = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const DEX = {}; // nom normalisé -> numéro
const NOM = {}; // numéro -> nom français
for (const [name, id] of Object.entries(window.POKEDEX_FR || {})) {
  DEX[norm(name)] = id;
  NOM[id] = name;
}
const EVOLUTIONS = window.EVOLUTIONS || {};
const FORMES = window.FORMES || {};
const SEXE_DIFF = window.SEXE_DIFF || {};
const SEXE_UNIQUE = window.SEXE_UNIQUE || {};
const SEXE_SYMBOLE = { M: "♂", F: "♀" };

// Distance d'édition pour tolérer une faute de frappe (ex. "Granipiot" -> "Grainipiot")
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const fuzzyCache = {};
function dexId(name) {
  const n = norm(name);
  if (!n) return null;
  if (DEX[n]) return DEX[n];
  if (n in fuzzyCache) return fuzzyCache[n];
  let best = null, bestD = 2;
  if (n.length >= 4)
    for (const k in DEX) {
      if (Math.abs(k.length - n.length) > 1) continue;
      const dd = lev(n, k);
      if (dd < bestD) { bestD = dd; best = DEX[k]; }
    }
  return (fuzzyCache[n] = best);
}

// Formes régionales disponibles pour un nom (ex. Sabelette -> ["alola"])
function formesDispo(name) {
  const id = dexId(name);
  return id && FORMES[id] ? Object.keys(FORMES[id]) : [];
}

function spriteUrl(name, shiny, forme, sexe) {
  const id = dexId(name);
  if (!id) return "";
  const base = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/" + (shiny ? "shiny/" : "");
  if (forme && FORMES[id] && FORMES[id][forme]) return base + FORMES[id][forme] + ".png";
  if (sexe === "F" && SEXE_DIFF[id]) {
    // 1 = la femelle a juste un sprite différent ; sinon c'est une forme à part (ex. Mistigrix ♀)
    return SEXE_DIFF[id] === 1 ? base + "female/" + id + ".png" : base + SEXE_DIFF[id] + ".png";
  }
  return base + id + ".png";
}

// Si le sprite femelle n'existe pas, on retombe sur le sprite normal
window.spriteFallback = (img) => {
  if (img.src.includes("/female/")) img.src = img.src.replace("/female/", "/");
  else img.classList.add("missing");
};

const sexeTag = (sexe) =>
  SEXE_SYMBOLE[sexe] ? ` <span class="sexe sexe-${sexe}">${SEXE_SYMBOLE[sexe]}</span>` : "";

const nomComplet = (name, forme) => (forme && FORMES_LABEL[forme] ? `${name} ${FORMES_LABEL[forme]}` : name);

function evolutionsDe(x) {
  const id = dexId(x.pokemon);
  if (!id) return [];
  const out = [];
  for (const to of EVOLUTIONS[id] || []) {
    // On garde la forme régionale si l'évolution l'a aussi (Sabelette d'Alola -> Sablaireau d'Alola)
    const forme = x.forme && FORMES[to] && FORMES[to][x.forme] ? x.forme : "";
    const unique = SEXE_UNIQUE[to]; // ex. Gallame = mâle seulement, Momartik = femelle seulement
    if (x.sexe && (unique === "M" || unique === "F") && unique !== x.sexe) continue;
    if (SEXE_DIFF[to] && !forme && !unique && !x.sexe) {
      // Le sexe change l'évolution (ex. Hélionceau -> Némélios ♂ ou ♀) : on propose les deux
      out.push({ id: to, nom: NOM[to], forme, sexe: "M" }, { id: to, nom: NOM[to], forme, sexe: "F" });
    } else {
      const sexe = unique === "M" || unique === "F" ? unique : unique === "N" ? "" : x.sexe;
      out.push({ id: to, nom: NOM[to], forme, sexe });
    }
  }
  return out;
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const $ = (sel) => document.querySelector(sel);

/* ---------- État ---------- */

let state = load();
let sort = { key: null, dir: "asc" };
let editingId = null;
let evolvingId = null;

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch (e) {
    console.warn("Lecture impossible, données par défaut", e);
  }
  return { encounters: DEFAULT_ENCOUNTERS, caps: DEFAULT_CAPS, capsDone: 0, drawN: 3 };
}

function sanitize(s) {
  const encounters = Array.isArray(s.encounters) ? s.encounters : [];
  return {
    encounters: encounters.map((e) => ({
      id: e.id || uid(),
      lieu: String(e.lieu || ""),
      pokemon: String(e.pokemon || ""),
      shiny: !!e.shiny,
      obtention: Number(e.obtention) in OBTENTIONS ? Number(e.obtention) : 1,
      statut: STATUTS.includes(e.statut) ? e.statut : "Vivant",
      forme: e.forme in FORMES_LABEL ? e.forme : "",
      historique: Array.isArray(e.historique) ? e.historique.map(String) : [],
      sexe: e.sexe === "M" || e.sexe === "F" ? e.sexe : "",
    })),
    caps: Array.isArray(s.caps) && s.caps.length ? s.caps.map(Number) : DEFAULT_CAPS,
    capsDone: Number(s.capsDone) || 0,
    drawN: Number(s.drawN) || 3,
  };
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn("Sauvegarde impossible", e);
  }
}

/* ---------- Rendu ---------- */

function render() {
  renderStats();
  renderRows();
  renderCaps();
  renderLegend();
  renderDatalists();
}

function renderStats() {
  const e = state.encounters;
  const vivants = e.filter((x) => x.statut === "Vivant").length;
  const ko = e.filter((x) => x.statut === "KO").length;
  const shinies = e.filter((x) => x.shiny).length;
  const cap = state.caps[Math.min(state.capsDone, state.caps.length - 1)];
  $("#stats").innerHTML = `
    <div class="stat"><b>${e.length}</b><span>Rencontres</span></div>
    <div class="stat ok"><b>${vivants}</b><span>Vivants</span></div>
    <div class="stat"><b>${ko}</b><span>KO</span></div>
    <div class="stat shiny"><b>${shinies}</b><span>Shiny</span></div>
    <div class="stat cap"><b>${state.capsDone >= state.caps.length ? "—" : cap}</b><span>Level cap actuel</span></div>`;
}

function filtered() {
  const q = norm($("#f-search").value);
  const st = $("#f-statut").value;
  const ob = $("#f-obt").value;
  const sh = $("#f-shiny").checked;
  let list = state.encounters.filter(
    (x) =>
      (!q ||
        norm(x.lieu).includes(q) ||
        norm(nomComplet(x.pokemon, x.forme)).includes(q) ||
        x.historique.some((h) => norm(h).includes(q))) &&
      (!st || x.statut === st) &&
      (!ob || String(x.obtention) === ob) &&
      (!sh || x.shiny)
  );
  if (sort.key) {
    const k = sort.key;
    const m = sort.dir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      const va = typeof a[k] === "string" ? norm(a[k]) : +a[k];
      const vb = typeof b[k] === "string" ? norm(b[k]) : +b[k];
      return va < vb ? -m : va > vb ? m : 0;
    });
  }
  return list;
}

function renderRows() {
  const list = filtered();
  $("#empty").hidden = list.length > 0;
  $("#rows").innerHTML = list
    .map((x) => {
      const src = spriteUrl(x.pokemon, x.shiny, x.forme, x.sexe);
      const canEvolve = x.statut === "Vivant" && evolutionsDe(x).length > 0;
      const origine = x.historique.length
        ? `<span class="pk-from">évolué de ${esc(x.historique.join(" → "))}</span>`
        : "";
      return `
      <tr class="${x.statut === "KO" ? "is-ko" : ""}" data-id="${x.id}">
        <td>${esc(x.lieu)}</td>
        <td><div class="pk">
          <img ${src ? `src="${src}"` : 'class="missing"'} alt="" loading="lazy" onerror="spriteFallback(this)" />
          <span><span class="pk-name">${esc(nomComplet(x.pokemon, x.forme))}${sexeTag(x.sexe)}</span>${origine}</span>
        </div></td>
        <td>${x.shiny ? '<span class="shiny-yes">✨ Oui</span>' : '<span class="shiny-no">Non</span>'}</td>
        <td>${obtBadge(x.obtention)}</td>
        <td><button class="badge st-${x.statut.toLowerCase()}" data-toggle title="Cliquer pour changer">${x.statut}</button></td>
        <td class="actions">
          ${canEvolve ? '<button class="row-edit evo" data-evolve title="Faire évoluer">⬆</button>' : ""}
          <button class="row-edit" data-edit title="Modifier">✎</button>
        </td>
      </tr>`;
    })
    .join("");

  document.querySelectorAll(".enc th[data-sort]").forEach((th) => {
    th.dataset.dir = th.dataset.sort === sort.key ? sort.dir : "";
  });
}

function renderLegend() {
  const actif = $("#f-obt").value;
  $("#legend").innerHTML = Object.keys(OBTENTIONS)
    .map((k) => {
      const n = state.encounters.filter((x) => String(x.obtention) === k).length;
      return `<li><button type="button" class="legend-item ${actif === k ? "active" : ""}" data-obt="${k}">
        ${obtBadge(k)}<span class="legend-n">${n}</span></button></li>`;
    })
    .join("");
}

$("#legend").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-obt]");
  if (!b) return;
  // Clic = filtrer sur ce mode d'obtention ; re-clic = enlever le filtre
  $("#f-obt").value = $("#f-obt").value === b.dataset.obt ? "" : b.dataset.obt;
  renderRows();
  renderLegend();
});

function renderCaps() {
  $("#caps").innerHTML = state.caps
    .map((lvl, i) => {
      const done = i < state.capsDone;
      const current = i === state.capsDone;
      return `<li class="${done ? "done" : ""} ${current ? "current" : ""}">
        <label><input type="checkbox" data-cap="${i}" ${done ? "checked" : ""} />
        Palier ${i + 1}<span class="lvl">Niv. ${lvl}</span></label></li>`;
    })
    .join("");
}

function renderDatalists() {
  const lieux = [...new Set(state.encounters.map((x) => x.lieu))].sort((a, b) => a.localeCompare(b, "fr"));
  $("#dl-lieux").innerHTML = lieux.map((l) => `<option value="${esc(l)}">`).join("");
}

function fillSelects() {
  const obtOpts = Object.entries(OBTENTIONS).map(([k, v]) => `<option value="${k}">${k} – ${v}</option>`).join("");
  const stOpts = STATUTS.map((s) => `<option value="${s}">${s}</option>`).join("");
  $("#f-obt").insertAdjacentHTML("beforeend", obtOpts);
  $("#f-statut").insertAdjacentHTML("beforeend", stOpts);
  $("#form").obtention.innerHTML = obtOpts;
  $("#form").statut.innerHTML = stOpts;
  $("#dl-pokemon").innerHTML = Object.keys(window.POKEDEX_FR || {})
    .map((n) => `<option value="${esc(n)}">`)
    .join("");
}

/* ---------- Formulaire ---------- */

function updateFormeSelect(keep) {
  const f = $("#form");
  const dispo = formesDispo(f.pokemon.value);
  const current = keep ?? f.forme.value;
  f.forme.innerHTML =
    '<option value="">Normale</option>' +
    dispo.map((k) => `<option value="${k}">${k[0].toUpperCase() + k.slice(1)}</option>`).join("");
  f.forme.value = dispo.includes(current) ? current : "";
  $("#forme-wrap").hidden = dispo.length === 0;
  // Pas de choix de sexe pour les Pokémon asexués (Magnéti, Porygon…)
  const id = dexId(f.pokemon.value);
  $("#sexe-wrap").hidden = !!id && SEXE_UNIQUE[id] === "N";
}

function openForm(id) {
  editingId = id || null;
  const f = $("#form");
  const x = id ? state.encounters.find((e) => e.id === id) : null;
  $("#dlg-title").textContent = x ? "Modifier la rencontre" : "Nouvelle rencontre";
  f.lieu.value = x ? x.lieu : "";
  f.pokemon.value = x ? x.pokemon : "";
  f.shiny.checked = x ? x.shiny : false;
  f.obtention.value = x ? x.obtention : 1;
  f.statut.value = x ? x.statut : "Vivant";
  f.sexe.value = x ? x.sexe : "";
  updateFormeSelect(x ? x.forme : "");
  $("#btn-delete").hidden = !x;
  const prev = x && x.historique.length ? x.historique[x.historique.length - 1] : null;
  $("#btn-devolve").hidden = !prev;
  if (prev) $("#btn-devolve").textContent = `↩ Revenir à ${prev}`;
  updatePreview();
  $("#dlg").showModal();
  (x ? f.pokemon : f.lieu).focus();
}

function updatePreview() {
  const f = $("#form");
  const src = spriteUrl(f.pokemon.value, f.shiny.checked, f.forme.value, f.sexe.value);
  const img = $("#dlg-sprite");
  if (src) img.src = src;
  else img.removeAttribute("src");

  const lieu = norm(f.lieu.value);
  const dup = lieu && state.encounters.some((e) => e.id !== editingId && norm(e.lieu) === lieu);
  const warn = $("#dlg-warn");
  warn.hidden = !dup;
  warn.textContent = dup ? "⚠ Tu as déjà une rencontre sur ce lieu." : "";
}

$("#form").addEventListener("input", (ev) => {
  if (ev.target.name === "pokemon") updateFormeSelect();
  updatePreview();
});

$("#form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const data = {
    lieu: f.lieu.value.trim(),
    pokemon: f.pokemon.value.trim(),
    shiny: f.shiny.checked,
    obtention: Number(f.obtention.value),
    statut: f.statut.value,
    forme: f.forme.value,
    sexe: $("#sexe-wrap").hidden ? "" : f.sexe.value,
  };
  if (!data.lieu || !data.pokemon) return;
  if (editingId) {
    Object.assign(state.encounters.find((e) => e.id === editingId), data);
  } else {
    state.encounters.push({ id: uid(), historique: [], ...data });
  }
  save();
  render();
  $("#dlg").close();
});

$("#btn-cancel").addEventListener("click", () => $("#dlg").close());

$("#btn-delete").addEventListener("click", () => {
  const x = state.encounters.find((e) => e.id === editingId);
  if (!x || !confirm(`Supprimer ${x.pokemon} (${x.lieu}) ?`)) return;
  state.encounters = state.encounters.filter((e) => e.id !== editingId);
  save();
  render();
  $("#dlg").close();
});

// Annuler la dernière évolution (en cas d'erreur)
$("#btn-devolve").addEventListener("click", () => {
  const x = state.encounters.find((e) => e.id === editingId);
  if (!x || !x.historique.length) return;
  x.pokemon = x.historique.pop();
  if (x.forme && !formesDispo(x.pokemon).includes(x.forme)) x.forme = "";
  save();
  render();
  $("#dlg").close();
});

/* ---------- Évolution ---------- */

function openEvolve(id) {
  const x = state.encounters.find((e) => e.id === id);
  const options = evolutionsDe(x);
  if (!options.length) return;
  evolvingId = id;
  $("#evo-title").textContent = `Faire évoluer ${nomComplet(x.pokemon, x.forme)}`;
  $("#evo-list").innerHTML = options
    .map(
      (o, i) => `<button type="button" class="evo-choice" data-i="${i}">
        <img src="${spriteUrl(o.nom, x.shiny, o.forme, o.sexe)}" alt="" onerror="spriteFallback(this)" />
        <span>${esc(nomComplet(o.nom, o.forme))}${sexeTag(o.sexe)}</span>
      </button>`
    )
    .join("");
  $("#evo-list").dataset.options = JSON.stringify(options);
  $("#dlg-evo").showModal();
}

$("#evo-list").addEventListener("click", (ev) => {
  const btn = ev.target.closest(".evo-choice");
  if (!btn) return;
  const o = JSON.parse($("#evo-list").dataset.options)[Number(btn.dataset.i)];
  const x = state.encounters.find((e) => e.id === evolvingId);
  x.historique.push(x.pokemon);
  x.pokemon = o.nom;
  x.forme = o.forme;
  x.sexe = o.sexe;
  save();
  render();
  $("#dlg-evo").close();
});

$("#evo-cancel").addEventListener("click", () => $("#dlg-evo").close());

/* ---------- Événements ---------- */

$("#btn-add").addEventListener("click", () => openForm());

$("#rows").addEventListener("click", (ev) => {
  const tr = ev.target.closest("tr[data-id]");
  if (!tr) return;
  const id = tr.dataset.id;
  if (ev.target.closest("[data-toggle]")) {
    const x = state.encounters.find((e) => e.id === id);
    x.statut = x.statut === "Vivant" ? "KO" : "Vivant";
    save();
    render();
  } else if (ev.target.closest("[data-evolve]")) {
    openEvolve(id);
  } else if (ev.target.closest("[data-edit]")) {
    openForm(id);
  }
});

document.querySelectorAll(".enc th[data-sort]").forEach((th) =>
  th.addEventListener("click", () => {
    const k = th.dataset.sort;
    if (sort.key !== k) sort = { key: k, dir: "asc" };
    else if (sort.dir === "asc") sort.dir = "desc";
    else sort = { key: null, dir: "asc" };
    renderRows();
  })
);

["#f-search", "#f-statut", "#f-obt", "#f-shiny"].forEach((s) =>
  $(s).addEventListener("input", () => { renderRows(); renderLegend(); })
);

$("#caps").addEventListener("change", (ev) => {
  const i = Number(ev.target.dataset.cap);
  // Cocher un palier coche tous les précédents ; décocher revient à ce palier
  state.capsDone = ev.target.checked ? i + 1 : i;
  save();
  render();
});

// Tirage
$("#draw-n").value = state.drawN;
$("#draw-n").addEventListener("change", (ev) => {
  state.drawN = Math.max(1, Number(ev.target.value) || 1);
  ev.target.value = state.drawN;
  save();
});
$("#btn-draw").addEventListener("click", () => {
  const n = Math.max(1, Number($("#draw-n").value) || 1);
  $("#draw-out").textContent = 1 + Math.floor(Math.random() * n);
});

// Export / import
function download(name, content, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$("#btn-export").addEventListener("click", () => {
  const d = new Date().toISOString().slice(0, 10);
  // On joint la page Équipes (ton équipe choisie + les équipes adverses)
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const equipe = read("nuzlocke-unbound-equipe-v1");
  const adversaires = read("nuzlocke-unbound-adversaires-v1");
  download(`nuzlocke-unbound-${d}.json`, JSON.stringify({ ...state, equipe, adversaires }, null, 2), "application/json");
});

$("#file-import").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = "";
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    const data = sanitize(raw);
    if (!confirm(`Remplacer les données actuelles par ${data.encounters.length} rencontres ?`)) return;
    state = data;
    if (raw.equipe) localStorage.setItem("nuzlocke-unbound-equipe-v1", JSON.stringify(raw.equipe));
    if (raw.adversaires) localStorage.setItem("nuzlocke-unbound-adversaires-v1", JSON.stringify(raw.adversaires));
    $("#draw-n").value = state.drawN;
    save();
    render();
  } catch {
    alert("Fichier invalide : il faut un export JSON de cette appli.");
  }
});

$("#btn-csv").addEventListener("click", () => {
  const rows = [["Lieu", "Pokémon", "Sexe", "Shiny", "Obtention", "Statut", "Évolué de"]].concat(
    state.encounters.map((x) => [
      x.lieu,
      nomComplet(x.pokemon, x.forme),
      { M: "Mâle", F: "Femelle" }[x.sexe] || "",
      x.shiny ? "Oui" : "Non",
      x.obtention,
      x.statut,
      x.historique.join(" > "),
    ])
  );
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  download("nuzlocke-unbound.csv", "\ufeff" + csv, "text/csv;charset=utf-8");
});

$("#btn-reset").addEventListener("click", () => {
  if (!confirm("Effacer toutes tes données et revenir aux données de départ ?")) return;
  localStorage.removeItem(STORAGE_KEY);
  state = load();
  $("#draw-n").value = state.drawN;
  render();
});

/* ---------- Démarrage ---------- */
$("#alert-data").hidden = !!(window.EVOLUTIONS && window.FORMES && window.SEXE_DIFF);
fillSelects();
render();
save();
