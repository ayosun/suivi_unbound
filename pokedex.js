/* Page Pokédex : recherche, fiche, évolutions, formes et attaques apprises par niveau (données de Pokémon Unbound) */

const D = window.POKEDEX_DATA;
const E = D.entries;   // clé Unbound (ex. "SANDSHREW_A") -> fiche
const MOVES = D.moves; // clé -> [nom, type, classe, puissance, précision]

const TYPE_COLORS = {
  1: "#9a9a8a", 2: "#c03028", 3: "#8f7fd9", 4: "#a040a0", 5: "#c9a54c", 6: "#b8a038", 7: "#98a820", 8: "#705898", 9: "#9a9ab8",
  10: "#e8702f", 11: "#4f86e8", 12: "#5fb84a", 13: "#e0b81c", 14: "#ef5a85", 15: "#78c8c8", 16: "#6a3cf0", 17: "#705848", 18: "#e38fbd",
};
const FORME_LABEL = {
  alola: "d'Alola", galar: "de Galar", hisui: "de Hisui", paldea: "de Paldea", female: "♀",
  mega: "Méga", "mega-x": "Méga X", "mega-y": "Méga Y", primal: "Primo",
};
const CLASSES = { 1: "Statut", 2: "Physique", 3: "Spéciale" };
const ALL_TYPES = Array.from({ length: 18 }, (_, i) => i + 1);

// Multiplicateur d'une attaque de type « atk » sur des types « def »
const effect = (atk, def) => def.reduce((m, d) => m * D.eff[atk - 1][d - 1], 1);

function typeChart(types) {
  const groups = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] };
  for (const t of ALL_TYPES) {
    const e = effect(t, types);
    if (e in groups) groups[e].push(t);
  }
  return groups;
}

const DEF_ROWS = [
  ["4", "Très faible", "×4", "weak"],
  ["2", "Faible", "×2", "weak"],
  ["0.5", "Résiste", "×½", "res"],
  ["0.25", "Résiste bien", "×¼", "res"],
  ["0", "Immunisé", "×0", "imm"],
];

const STATS = ["PV", "Attaque", "Défense", "Atq. Spé.", "Déf. Spé.", "Vitesse"];

/* ---------- Utilitaires ---------- */

const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const typeBadge = (t) => `<span class="type" style="background:${TYPE_COLORS[t]}">${esc(D.types[t])}</span>`;
const sprite = (e, shiny) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${shiny ? "shiny/" : ""}${e.id}.png`;

function displayName(key) {
  const e = E[key];
  const base = D.names[e.sp] || key;
  const f = FORME_LABEL[e.f];
  if (!f) return base;
  if (e.f === "mega-x" || e.f === "mega-y") return `Méga-${base} ${e.f.slice(-1).toUpperCase()}`;
  if (e.f === "mega") return `Méga-${base}`;
  if (e.f === "primal") return `Primo-${base}`;
  return `${base} ${f}`;
}

// Liste triée par numéro, la forme normale avant les autres
const KEYS = Object.keys(E).sort((a, b) => E[a].sp - E[b].sp || (E[a].f ? 1 : 0) - (E[b].f ? 1 : 0) || E[a].id - E[b].id);
const SEARCH = Object.fromEntries(KEYS.map((k) => [k, norm(displayName(k)) + " " + String(E[k].sp)]));

// Qui évolue en qui (hors Méga-Évolution, qui est une forme)
const PREV = {};
for (const [k, e] of Object.entries(E))
  for (const [to, how] of e.e) if (!how.startsWith("Méga")) PREV[to] = PREV[to] || [k, how];

/* ---------- Liste ---------- */

function renderList() {
  const q = norm($("#q").value);
  const t = Number($("#type-filter").value);
  const keys = KEYS.filter((k) => (!q || SEARCH[k].includes(q)) && (!t || E[k].t.includes(t)));
  $("#list-count").textContent = `${keys.length} Pokémon`;
  const current = decodeURIComponent(location.hash.slice(1));
  $("#list").innerHTML = keys.slice(0, 400).map((k) => `
    <li><a href="#${k}" class="${k === current ? "active" : ""}">
      <img src="${sprite(E[k])}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
      <span class="num">#${String(E[k].sp).padStart(3, "0")}</span>
      <span class="nm">${esc(displayName(k))}</span>
    </a></li>`).join("") + (keys.length > 400 ? '<li class="muted small more">Affine la recherche pour voir la suite…</li>' : "");
}

/* ---------- Fiche ---------- */

function evoTree(key, seen = new Set()) {
  if (seen.has(key)) return "";
  seen.add(key);
  const e = E[key];
  const kids = e.e.filter(([, how]) => !how.startsWith("Méga"));
  const current = decodeURIComponent(location.hash.slice(1));
  const node = `<a class="evo-node ${key === current ? "current" : ""}" href="#${key}">
      <img src="${sprite(e)}" alt="" onerror="this.style.visibility='hidden'" />
      <span>${esc(displayName(key))}</span>
    </a>`;
  if (!kids.length) return `<div class="evo-stage">${node}</div>`;
  // On regroupe les méthodes qui mènent au même Pokémon (ex. Pierre Link ou Échange)
  const byTarget = {};
  for (const [to, how] of kids) (byTarget[to] = byTarget[to] || []).push(how);
  return `<div class="evo-stage">${node}
    <div class="evo-branches ${Object.keys(byTarget).length > 3 ? "many" : ""}">
      ${Object.entries(byTarget).map(([to, hows]) => `
        <div class="evo-branch">
          <div class="evo-arrow"><span>${hows.map(esc).join("<br><em>ou</em> ")}</span></div>
          ${evoTree(to, seen)}
        </div>`).join("")}
    </div>
  </div>`;
}

function rootOf(key) {
  let k = key, guard = 0;
  // Une Méga part de sa forme de base
  for (const [b, e] of Object.entries(E)) if (e.e.some(([to, how]) => to === key && how.startsWith("Méga"))) k = b;
  while (PREV[k] && guard++ < 5) k = PREV[k][0];
  return k;
}

function renderDetail() {
  const key = decodeURIComponent(location.hash.slice(1));
  const e = E[key];
  if (!e) {
    $("#detail").innerHTML = '<div class="panel empty-detail">Cherche un Pokémon à gauche pour voir sa fiche.</div>';
    return;
  }
  document.title = `${displayName(key)} · Pokédex Unbound`;
  const total = e.s.reduce((a, b) => a + b, 0);

  // Formes : même numéro national
  const forms = KEYS.filter((k) => E[k].sp === e.sp && k !== key);
  const megaHow = {};
  for (const [b, be] of Object.entries(E)) for (const [to, how] of be.e) if (how.startsWith("Méga")) megaHow[to] = how;

  const root = rootOf(key);
  const hasEvo = E[root].e.some(([, how]) => !how.startsWith("Méga"));
  const prev = PREV[key];

  $("#detail").innerHTML = `
    <div class="panel head">
      <div class="sprites">
        <img id="main-sprite" src="${sprite(e)}" alt="" onerror="this.style.visibility='hidden'" />
        <label class="check small-check"><input type="checkbox" id="shiny" /> Shiny ✨</label>
      </div>
      <div class="head-info">
        <span class="num">#${String(e.sp).padStart(3, "0")}</span>
        <h2 class="name">${esc(displayName(key))}</h2>
        <div class="types">${e.t.map(typeBadge).join("")}</div>
        <div class="abilities">
          ${e.a.map(([n, hidden]) => `<span class="ab ${hidden ? "hidden-ab" : ""}">${esc(n)}${hidden ? " <em>(caché)</em>" : ""}</span>`).join("")}
        </div>
        ${prev ? `<p class="muted small">Évolue de <a href="#${prev[0]}">${esc(displayName(prev[0]))}</a> : ${esc(prev[1])}</p>` : ""}
      </div>
      <div class="bstats">
        ${e.s.map((v, i) => `
          <div class="stat-row"><span class="st-n">${STATS[i]}</span><b>${v}</b>
            <span class="bar"><span style="width:${Math.min(100, (v / 180) * 100)}%;background:var(--ink)"></span></span></div>`).join("")}
        <div class="stat-row total"><span class="st-n">Total</span><b>${total}</b></div>
      </div>
    </div>

    <div class="panel">
      <h3>Faiblesses et forces</h3>
      <div class="chart">
        <div>
          <h4>Quand on l'attaque</h4>
          ${(() => {
            const g = typeChart(e.t);
            return DEF_ROWS.filter(([k]) => g[k].length).map(([k, label, mult, cls]) => `
              <div class="line ${cls}"><span class="lbl">${label} <b>${mult}</b></span><span class="list">${g[k].map(typeBadge).join("")}</span></div>`).join("");
          })()}
        </div>
        <div>
          <h4>Ses attaques de son type</h4>
          ${e.t.map((t) => {
            const strong = ALL_TYPES.filter((d) => D.eff[t - 1][d - 1] === 2);
            const weak = ALL_TYPES.filter((d) => D.eff[t - 1][d - 1] === 0.5);
            const none = ALL_TYPES.filter((d) => D.eff[t - 1][d - 1] === 0);
            return `
              <div class="line off"><span class="lbl">${typeBadge(t)} fort contre</span><span class="list">${strong.map(typeBadge).join("") || '<span class="muted">rien</span>'}</span></div>
              ${weak.length || none.length ? `<div class="line off-weak"><span class="lbl">peu efficace sur</span><span class="list">${weak.map(typeBadge).join("")}${none.map((x) => typeBadge(x) + '<span class="zero">×0</span>').join("")}</span></div>` : ""}`;
          }).join("")}
        </div>
      </div>
      <p class="muted small chart-note">Types seulement : un talent peut changer les choses (ex. Lévitation rend immunisé au Sol).</p>
    </div>

    <div class="panel">
      <h3>Évolutions</h3>
      ${hasEvo ? `<div class="evo-wrap">${evoTree(root)}</div>` : '<p class="muted">Ce Pokémon n\'évolue pas.</p>'}
    </div>

    ${forms.length ? `
    <div class="panel">
      <h3>Formes</h3>
      <div class="forms">
        ${forms.map((k) => `
          <a class="form" href="#${k}">
            <img src="${sprite(E[k])}" alt="" onerror="this.style.visibility='hidden'" />
            <span class="nm">${esc(displayName(k))}</span>
            <span class="types">${E[k].t.map(typeBadge).join("")}</span>
            ${megaHow[k] ? `<span class="muted how">${esc(megaHow[k])}</span>` : ""}
          </a>`).join("")}
      </div>
    </div>` : ""}

    <div class="panel">
      <h3>Attaques apprises par niveau</h3>
      ${e.l.length ? `
      <div class="table-wrap">
        <table class="moves">
          <thead><tr><th>Niv.</th><th>Attaque</th><th>Type</th><th>Catégorie</th><th>Puiss.</th><th>Préc.</th></tr></thead>
          <tbody>
            ${e.l.map(([lv, mk]) => {
              const m = MOVES[mk];
              return `<tr>
                <td class="lv">${lv === 0 ? '<span title="Apprise au moment de l\'évolution">Évol.</span>' : lv}</td>
                <td class="mv">${esc(m[0])}</td>
                <td>${typeBadge(m[1])}</td>
                <td><span class="cls cls-${m[2]}">${CLASSES[m[2]] || ""}</span></td>
                <td class="nb">${m[3] || "—"}</td>
                <td class="nb">${m[4] ? m[4] + " %" : "—"}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>` : '<p class="muted">Pas de liste d\'attaques pour cette forme.</p>'}
    </div>`;

  $("#shiny").addEventListener("change", (ev) => { $("#main-sprite").src = sprite(e, ev.target.checked); });
}

/* ---------- Événements ---------- */

$("#q").addEventListener("input", renderList);
$("#q").addEventListener("keydown", (ev) => {
  // Entrée : ouvre le premier résultat
  if (ev.key === "Enter") {
    const first = $("#list a");
    if (first) location.hash = first.getAttribute("href");
  }
});
$("#type-filter").addEventListener("change", renderList);
window.addEventListener("hashchange", () => {
  renderDetail();
  renderList();
  if (window.innerWidth < 900) $("#detail").scrollIntoView({ behavior: "smooth", block: "start" });
  else window.scrollTo({ top: 0, behavior: "smooth" });
});

/* ---------- Démarrage ---------- */

$("#alert-data").hidden = !!window.POKEDEX_DATA;
$("#type-filter").insertAdjacentHTML("beforeend",
  Object.entries(D.types).filter(([id]) => id <= 18).map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join(""));
renderList();
renderDetail();
