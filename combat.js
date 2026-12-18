/* Page Combat : saisie des Pokémon (les miens + l'adversaire) et affichage des meilleures équipes */

const MAIN_KEY = "nuzlocke-unbound-v1";
const COMBAT_KEY = "nuzlocke-unbound-combat-v1";
const C = window.COMBAT;
const E = window.Engine;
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

// Couleurs des types (pour les badges)
const TYPE_COLORS = {
  1: "#9a9a8a", 2: "#c03028", 3: "#8f7fd9", 4: "#a040a0", 5: "#c9a54c", 6: "#b8a038", 7: "#98a820", 8: "#705898", 9: "#9a9ab8",
  10: "#e8702f", 11: "#4f86e8", 12: "#5fb84a", 13: "#e0b81c", 14: "#ef5a85", 15: "#78c8c8", 16: "#6a3cf0", 17: "#705848", 18: "#e38fbd",
};

/* ---------- Utilitaires ---------- */

const $ = (s, root = document) => root.querySelector(s);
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

// Index "nom -> id" avec tolérance d'une faute de frappe
function makeIndex(entries) {
  const map = {};
  for (const [id, ...names] of entries) for (const n of names) if (n) map[norm(n)] = Number(id);
  const cache = {};
  return (name) => {
    const n = norm(name);
    if (!n) return null;
    if (map[n]) return map[n];
    if (n in cache) return cache[n];
    let best = null, bd = 2;
    if (n.length >= 5) for (const k in map) {
      if (Math.abs(k.length - n.length) > 1) continue;
      const d = lev(n, k);
      if (d < bd) { bd = d; best = map[k]; }
    }
    return (cache[n] = best);
  };
}

const findSpecies = makeIndex(Object.entries(window.POKEDEX_FR || {}).map(([n, id]) => [id, n]));
const findMove = makeIndex(Object.entries(C.moves).map(([id, m]) => [id, m[1], m[0]]));
const findAbil = makeIndex(Object.entries(C.abil).map(([id, a]) => [id, a[1], a[0]]));
const findItem = makeIndex(Object.entries(C.items).map(([id, it]) => [id, it[1], it[0]]));
const NOM = {};
for (const [n, id] of Object.entries(window.POKEDEX_FR || {})) NOM[id] = n;

function formesOf(speciesId) {
  if (!speciesId) return [];
  return [...Object.keys(FORMES[speciesId] || {}), ...Object.keys(C.megas[speciesId] || {})];
}

function resolvePokeId(name, forme, sexe) {
  const sid = findSpecies(name);
  if (!sid) return null;
  if (forme && FORMES[sid] && FORMES[sid][forme]) return FORMES[sid][forme];
  if (forme && C.megas[sid] && C.megas[sid][forme]) return C.megas[sid][forme];
  if (sexe === "F" && SEXE_DIFF[sid] > 1) return SEXE_DIFF[sid];
  return sid;
}

function spriteUrl(name, forme, sexe, shiny) {
  const sid = findSpecies(name);
  if (!sid) return "";
  const base = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/" + (shiny ? "shiny/" : "");
  const id = resolvePokeId(name, forme, sexe);
  if (id !== sid) return base + id + ".png";
  if (sexe === "F" && SEXE_DIFF[sid] === 1) return base + "female/" + sid + ".png";
  return base + sid + ".png";
}
window.spriteFallback = (img) => {
  if (img.src.includes("/female/")) img.src = img.src.replace("/female/", "/");
  else img.style.visibility = "hidden";
};

const typeBadges = (pokeId) =>
  (C.poke[pokeId]?.[0] || []).map((t) => `<span class="type" style="background:${TYPE_COLORS[t]}">${esc(C.types[t])}</span>`).join("");

const displayName = (name, forme, sexe) =>
  `${name}${forme && FORME_SUFFIX[forme] ? " " + FORME_SUFFIX[forme] : ""}${sexe === "M" ? " ♂" : sexe === "F" ? " ♀" : ""}`;

/* ---------- Données ---------- */

function loadMain() {
  try { return JSON.parse(localStorage.getItem(MAIN_KEY)) || null; } catch { return null; }
}

function loadCombat() {
  let c = null;
  try { c = JSON.parse(localStorage.getItem(COMBAT_KEY)); } catch {}
  c = c || {};
  return {
    mine: c.mine && typeof c.mine === "object" ? c.mine : {},
    foes: Array.isArray(c.foes) ? c.foes : [],
    currentFoe: c.currentFoe || null,
    teamSize: Number(c.teamSize) || 6,
    ivMine: c.ivMine ?? 20,
    ivFoe: c.ivFoe ?? 31,
    gymMode: c.gymMode,
  };
}

const main = loadMain();
const cs = loadCombat();
const save = () => { try { localStorage.setItem(COMBAT_KEY, JSON.stringify(cs)); } catch (e) { console.warn(e); } };

const levelCap = (() => {
  if (!main || !Array.isArray(main.caps)) return 50;
  return main.caps[Math.min(main.capsDone || 0, main.caps.length - 1)] || 50;
})();

const vivants = () => (main?.encounters || []).filter((e) => e.statut === "Vivant");

const emptyMon = () => ({ id: uid(), pokemon: "", forme: "", niveau: "", talent: "", objet: "", attaques: ["", "", "", ""] });

function ensureFoe() {
  if (!cs.foes.length) cs.foes.push({ id: uid(), nom: "Nouvel adversaire", mons: [emptyMon()] });
  if (!cs.foes.find((f) => f.id === cs.currentFoe)) cs.currentFoe = cs.foes[0].id;
  return cs.foes.find((f) => f.id === cs.currentFoe);
}

/* ---------- Cartes de saisie ---------- */

function abilityDatalist(id, pokeId) {
  const ab = C.poke[pokeId]?.[2] || [];
  return `<datalist id="${id}">${ab.map((a) => `<option value="${esc(C.abil[a]?.[1] || "")}">`).join("")}</datalist>`;
}

function fieldsHtml(m, pokeId, key) {
  const ab = C.poke[pokeId]?.[2] || [];
  const abilPlaceholder = ab.length ? C.abil[ab[0]]?.[1] : "Talent";
  return `
    <div class="fields">
      <label>Niv. <input type="number" min="1" max="100" data-f="niveau" value="${esc(m.niveau)}" placeholder="${levelCap}" /></label>
      <label class="wide">Talent <input data-f="talent" list="abil-${key}" value="${esc(m.talent)}" placeholder="${esc(abilPlaceholder)}" autocomplete="off" /></label>
      <label class="wide">Objet <input data-f="objet" list="dl-items" value="${esc(m.objet)}" placeholder="Aucun" autocomplete="off" /></label>
    </div>
    <div class="moves">
      ${[0, 1, 2, 3].map((i) => `<input data-move="${i}" list="dl-moves" value="${esc(m.attaques?.[i] || "")}" placeholder="Attaque ${i + 1}" autocomplete="off" />`).join("")}
    </div>
    ${abilityDatalist("abil-" + key, pokeId)}
    <p class="mon-info" data-info></p>`;
}

function renderMine() {
  const list = vivants();
  $("#mine-count").textContent = `${list.length} vivant${list.length > 1 ? "s" : ""}`;
  $("#mine-empty").hidden = list.length > 0;
  if (!main) $("#mine-empty").innerHTML = 'Ouvre d\'abord la page <a href="index.html">Suivi</a> sur ce navigateur pour charger tes Pokémon.';
  $("#mine-cards").innerHTML = list
    .map((e) => {
      const m = (cs.mine[e.id] = cs.mine[e.id] || { niveau: "", talent: "", objet: "", attaques: ["", "", "", ""] });
      const pid = resolvePokeId(e.pokemon, e.forme, e.sexe);
      return `
      <article class="mon" data-mine="${e.id}">
        <header>
          <img src="${spriteUrl(e.pokemon, e.forme, e.sexe, e.shiny)}" alt="" onerror="spriteFallback(this)" />
          <div>
            <strong>${esc(displayName(e.pokemon, e.forme, e.sexe))}</strong>
            <div class="types">${typeBadges(pid)}</div>
          </div>
        </header>
        ${fieldsHtml(m, pid, "m" + e.id)}
      </article>`;
    })
    .join("");
  document.querySelectorAll("[data-mine]").forEach(validateCard);
}

function renderFoe() {
  const foe = ensureFoe();
  $("#foe-select").innerHTML = cs.foes.map((f) => `<option value="${f.id}">${esc(f.nom || "Sans nom")}</option>`).join("");
  $("#foe-select").value = foe.id;
  $("#foe-name").value = foe.nom || "";
  $("#foe-cards").innerHTML = foe.mons
    .map((m, idx) => {
      const sid = findSpecies(m.pokemon);
      const pid = resolvePokeId(m.pokemon, m.forme);
      const formes = formesOf(sid);
      return `
      <article class="mon foe" data-foe="${m.id}">
        <header>
          <img src="${spriteUrl(m.pokemon, m.forme)}" alt="" onerror="spriteFallback(this)" ${m.pokemon ? "" : 'style="visibility:hidden"'} />
          <div class="grow">
            <div class="foe-line">
              <span class="slot">${idx + 1}</span>
              <input data-f="pokemon" list="dl-pokemon" value="${esc(m.pokemon)}" placeholder="Pokémon" autocomplete="off" />
              <select data-f="forme" ${formes.length ? "" : "hidden"}>
                <option value="">Normale</option>
                ${formes.map((f) => `<option value="${f}" ${m.forme === f ? "selected" : ""}>${FORME_LABEL[f] || f}</option>`).join("")}
              </select>
              <button class="row-edit" data-remove title="Retirer">✕</button>
            </div>
            <div class="types">${pid ? typeBadges(pid) : ""}</div>
          </div>
        </header>
        ${fieldsHtml(m, pid, "f" + m.id)}
      </article>`;
    })
    .join("");
  $("#foe-add-mon").hidden = foe.mons.length >= 6;
  document.querySelectorAll("[data-foe]").forEach(validateCard);
}

// Marque en rouge ce qui n'est pas reconnu et affiche les stats calculées
function validateCard(card) {
  card.querySelectorAll("[data-move]").forEach((i) => i.classList.toggle("bad", !!i.value.trim() && !parseMove(i.value)));
  const t = card.querySelector('[data-f="talent"]');
  t.classList.toggle("bad", !!t.value.trim() && !findAbil(t.value));
  const o = card.querySelector('[data-f="objet"]');
  o.classList.toggle("bad", !!o.value.trim() && !findItem(o.value));
  const p = card.querySelector('[data-f="pokemon"]');
  if (p) p.classList.toggle("bad", !!p.value.trim() && !findSpecies(p.value));

  const mon = card.dataset.mine ? buildMine(vivants().find((e) => e.id === card.dataset.mine)) : buildFoe(currentFoeMon(card.dataset.foe));
  const info = card.querySelector("[data-info]");
  if (mon) {
    const s = mon.stats;
    info.innerHTML = `PV ${s[0]} · Atq ${s[1]} · Déf ${s[2]} · Atq.Spé ${s[3]} · Déf.Spé ${s[4]} · Vit ${s[5]}`;
  } else info.textContent = "";
}

function currentFoeMon(id) {
  return ensureFoe().mons.find((m) => m.id === id);
}

/* ---------- Construction des combattants ---------- */

// Les types en français (pour « Puissance Cachée (Plante) »)
const findType = makeIndex(Object.entries(C.types).map(([id, n]) => [id, n]));

// Lit une attaque saisie ; accepte un type entre parenthèses : « Puissance Cachée (Feu) »
function parseMove(text) {
  const t = String(text || "").trim();
  if (!t) return null;
  const m = t.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (m && findMove(m[1]) && findType(m[2])) return { id: findMove(m[1]), type: findType(m[2]) };
  const id = findMove(t);
  return id ? { id } : null;
}

function buildFrom(data, pokeId, iv, label) {
  if (!pokeId) return null;
  return E.buildMon({
    pokeId,
    level: Number(data.niveau) || levelCap,
    abilityId: findAbil(data.talent),
    itemId: findItem(data.objet),
    moveSpecs: (data.attaques || []).map(parseMove).filter(Boolean),
    iv,
    label,
  });
}

function buildMine(e) {
  if (!e) return null;
  return buildFrom(cs.mine[e.id] || {}, resolvePokeId(e.pokemon, e.forme, e.sexe), Number(cs.ivMine), {
    name: displayName(e.pokemon, e.forme, e.sexe), sprite: spriteUrl(e.pokemon, e.forme, e.sexe, e.shiny),
  });
}

function buildFoe(m) {
  if (!m) return null;
  return buildFrom(m, resolvePokeId(m.pokemon, m.forme), Number(cs.ivFoe), {
    name: displayName(findSpecies(m.pokemon) ? NOM[findSpecies(m.pokemon)] : m.pokemon, m.forme), sprite: spriteUrl(m.pokemon, m.forme),
  });
}

/* ---------- Résultats ---------- */

const pct = (x) => Math.round(x * 100) + " %";
const coups = (n) => (n === Infinity ? "jamais" : `${n} coup${n > 1 ? "s" : ""}`);

function verdict(d) {
  if (d.win && d.hpLeft >= 0.5) return ["win", "Gagne"];
  if (d.win) return ["close", "Gagne de justesse"];
  return ["lose", "Perd"];
}

function moveLabel(b) {
  if (!b.move) return "—";
  const acc = b.move.acc && b.move.acc < 100 ? ` <span class="muted">(${b.move.acc} %)</span>` : "";
  return `${esc(b.move.fr)}${acc}`;
}

function duelLine(me, foe, d) {
  const [cls, txt] = verdict(d);
  const speed = d.firstMe ? "Tu attaques en premier" : "Il attaque en premier";
  const hp = d.win ? ` · il te reste ~${pct(d.hpLeft)} PV` : "";
  return `
    <td class="foe-cell"><img src="${foe.label.sprite}" alt="" onerror="spriteFallback(this)" />${esc(foe.label.name)} <span class="muted">Niv. ${foe.level}</span></td>
    <td class="foe-cell"><img src="${me.label.sprite}" alt="" onerror="spriteFallback(this)" /><strong>${esc(me.label.name)}</strong></td>
    <td>${moveLabel(d.mine)}<div class="muted small-line">${Math.round(d.mine.pct * 100)} % par coup · K.O. en ${coups(d.mine.rawTurns ?? Infinity)}</div></td>
    <td>${moveLabel(d.theirs)}<div class="muted small-line">${Math.round(d.theirs.pct * 100)} % par coup · K.O. en ${coups(d.theirs.rawTurns ?? Infinity)}</div></td>
    <td><span class="verdict ${cls}">${txt}</span><div class="muted small-line">${speed}${hp}</div></td>`;
}

function renderResults() {
  const foe = ensureFoe();
  const mineList = vivants().map(buildMine).filter(Boolean);
  const foes = foe.mons.map(buildFoe).filter(Boolean);
  const out = $("#results");
  if (!foes.length) { out.innerHTML = '<p class="empty">Ajoute au moins un Pokémon adverse.</p>'; return; }
  if (!mineList.length) { out.innerHTML = '<p class="empty">Aucun Pokémon vivant à utiliser.</p>'; return; }

  const size = Number($("#team-size").value);
  const { teams, M, total } = E.bestTeams(mineList, foes, size, 3);
  const assumedMine = mineList.filter((m) => m.assumed).map((m) => m.label.name);
  const assumedFoe = foes.filter((m) => m.assumed).map((m) => m.label.name);

  let html = "";
  if (assumedMine.length || assumedFoe.length) {
    html += `<p class="note">ℹ Attaques supposées (non saisies) pour : ${esc([...assumedMine, ...assumedFoe].join(", "))}.</p>`;
  }
  if (total === 1 && mineList.length <= size) {
    html += `<p class="note">Tu as ${mineList.length} Pokémon vivant${mineList.length > 1 ? "s" : ""} : une seule équipe possible avec ${size} places. Le plan ci-dessous te dit qui envoyer contre chaque adversaire.</p>`;
  }

  teams.forEach((t, rank) => {
    const team = t.team.map((i) => mineList[i]);
    // Meilleure réponse à chaque adversaire
    const plan = foes.map((f, j) => {
      let bi = t.team[0];
      for (const i of t.team) if (M[i][j].score > M[bi][j].score) bi = i;
      return { foe: f, me: mineList[bi], d: M[bi][j], j };
    });
    const lead = plan[0];
    const unbeaten = plan.filter((p) => !p.d.win).map((p) => p.foe.label.name);
    html += `
      <article class="team">
        <header class="team-head">
          <h3>Équipe ${rank + 1}</h3>
          <span class="team-score">${(Math.max(0, t.score) * 100).toFixed(1).replace(".", ",")} %</span>
          <span class="muted">Gagne ${t.wins} duel${t.wins > 1 ? "s" : ""} sur ${foes.length}</span>
        </header>
        <div class="chips">
          ${team.map((m) => `<span class="chip"><img src="${m.label.sprite}" alt="" onerror="spriteFallback(this)" />${esc(m.label.name)} <span class="muted">${m.level}</span></span>`).join("")}
        </div>
        <p class="lead">▶ Commence avec <strong>${esc(lead.me.label.name)}</strong> (son 1er Pokémon est ${esc(lead.foe.label.name)}).</p>
        ${unbeaten.length ? `<p class="warn-line">⚠ Personne ne gagne le duel contre : ${esc(unbeaten.join(", "))}. Prévois des changements ou des soins.</p>` : ""}
        <div class="table-wrap">
          <table class="plan">
            <thead><tr><th>Adversaire</th><th>Envoie</th><th>Ton attaque</th><th>Son attaque</th><th>Résultat</th></tr></thead>
            <tbody>${plan.map((p) => `<tr>${duelLine(p.me, p.foe, p.d)}</tr>`).join("")}</tbody>
          </table>
        </div>
      </article>`;
  });

  // Tableau de tous les duels
  html += `
    <details class="matrix">
      <summary>Voir tous les duels (chaque Pokémon contre chaque adversaire)</summary>
      <div class="table-wrap">
        <table class="grid">
          <thead><tr><th></th>${foes.map((f) => `<th><img src="${f.label.sprite}" alt="" onerror="spriteFallback(this)" /><br>${esc(f.label.name)}</th>`).join("")}</tr></thead>
          <tbody>
            ${mineList.map((m, i) => `<tr><th class="row-h"><img src="${m.label.sprite}" alt="" onerror="spriteFallback(this)" />${esc(m.label.name)}</th>${foes
              .map((f, j) => {
                const d = M[i][j];
                const [cls] = verdict(d);
                return `<td class="cell ${cls}" title="${esc(d.mine.move ? d.mine.move.fr : "")} : ${Math.round(d.mine.pct * 100)} % · subit ${Math.round(d.theirs.pct * 100)} %">${Math.round(d.mine.pct * 100)} %<br><span>subit ${Math.round(d.theirs.pct * 100)} %</span></td>`;
              })
              .join("")}</tr>`).join("")}
          </tbody>
        </table>
      </div>
      <p class="muted small">En haut : dégâts de ta meilleure attaque. En bas : dégâts de sa meilleure attaque sur toi. Vert = tu gagnes le duel, orange = de justesse, rouge = tu perds.</p>
    </details>`;

  out.innerHTML = html;
}

/* ---------- Champions d'arène ---------- */

const GYMS = window.GYMS || [];
const GYM_MODES = ["Vanilla", "Difficile", "Expert", "Insane"];
cs.gymMode = GYM_MODES.includes(cs.gymMode) ? cs.gymMode : "Difficile";

function renderGyms() {
  $("#gym-mode").innerHTML = GYM_MODES.map((m) => `<option ${m === cs.gymMode ? "selected" : ""}>${m}</option>`).join("");
  $("#gym-list").innerHTML = GYMS.map((g) => {
    const lead = g.modes[cs.gymMode]?.[0];
    const sprite = lead ? spriteUrl(lead.pokemon, lead.forme) : "";
    return `<button type="button" class="gym" data-gym="${g.num}">
      <img src="${sprite}" alt="" onerror="spriteFallback(this)" />
      <span class="gym-num">Arène ${g.num}</span>
      <strong>${esc(g.champion)}</strong>
      <span class="muted">Niv. ${g.cap} · ${(g.modes[cs.gymMode] || []).length} Pokémon</span>
    </button>`;
  }).join("");
}

function loadGym(num) {
  const g = GYMS.find((x) => x.num === num);
  const team = g && g.modes[cs.gymMode];
  if (!team) return;
  const key = `gym-${num}-${cs.gymMode}`;
  let foe = cs.foes.find((f) => f.preset === key);
  if (!foe) {
    foe = {
      id: uid(), preset: key,
      nom: `Arène ${g.num} – ${g.champion} (${cs.gymMode})`,
      mons: team.map((p) => ({ id: uid(), ...p, niveau: String(p.niveau), attaques: [...p.attaques, "", "", "", ""].slice(0, 4) })),
    };
    cs.foes.push(foe);
  }
  cs.currentFoe = foe.id;
  save();
  renderFoe();
  // Calcul direct : un clic suffit
  renderResults();
  $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("#gym-mode").addEventListener("change", (ev) => { cs.gymMode = ev.target.value; save(); renderGyms(); });
$("#gym-list").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-gym]");
  if (b) loadGym(Number(b.dataset.gym));
});

/* ---------- Événements ---------- */

function onCardInput(ev) {
  const card = ev.target.closest(".mon");
  if (!card) return;
  const data = card.dataset.mine ? cs.mine[card.dataset.mine] : currentFoeMon(card.dataset.foe);
  const f = ev.target.dataset.f;
  if (ev.target.dataset.move !== undefined) data.attaques[Number(ev.target.dataset.move)] = ev.target.value;
  else if (f) data[f] = ev.target.value;
  save();
  // Changement de Pokémon adverse : on redessine sa carte (sprite, types, formes, talents)
  if (f === "pokemon" || f === "forme") {
    if (f === "pokemon" && !formesOf(findSpecies(data.pokemon)).includes(data.forme)) data.forme = "";
    if (ev.type === "change" || f === "forme" || findSpecies(data.pokemon)) {
      const sel = document.activeElement === ev.target ? ev.target.selectionStart : null;
      renderFoe();
      if (f === "pokemon") {
        const inp = document.querySelector(`[data-foe="${data.id}"] [data-f="pokemon"]`);
        inp.focus();
        if (sel !== null) inp.setSelectionRange(sel, sel);
      }
      return;
    }
  }
  validateCard(card);
}

document.addEventListener("input", (ev) => { if (ev.target.closest(".mon")) onCardInput(ev); });
document.addEventListener("change", (ev) => { if (ev.target.closest(".mon") && ev.target.tagName === "SELECT") onCardInput(ev); });

$("#foe-cards").addEventListener("click", (ev) => {
  if (!ev.target.closest("[data-remove]")) return;
  const foe = ensureFoe();
  const id = ev.target.closest("[data-foe]").dataset.foe;
  foe.mons = foe.mons.filter((m) => m.id !== id);
  if (!foe.mons.length) foe.mons.push(emptyMon());
  save();
  renderFoe();
});

$("#foe-add-mon").addEventListener("click", () => {
  const foe = ensureFoe();
  if (foe.mons.length >= 6) return;
  foe.mons.push(emptyMon());
  save();
  renderFoe();
  const inputs = document.querySelectorAll('#foe-cards [data-f="pokemon"]');
  inputs[inputs.length - 1].focus();
});

$("#foe-name").addEventListener("input", (ev) => {
  ensureFoe().nom = ev.target.value;
  save();
  const opt = $("#foe-select").selectedOptions[0];
  if (opt) opt.textContent = ev.target.value || "Sans nom";
});

$("#foe-select").addEventListener("change", (ev) => {
  cs.currentFoe = ev.target.value;
  save();
  renderFoe();
  $("#results").innerHTML = "";
});

$("#foe-new").addEventListener("click", () => {
  const f = { id: uid(), nom: "Nouvel adversaire", mons: [emptyMon()] };
  cs.foes.push(f);
  cs.currentFoe = f.id;
  save();
  renderFoe();
  $("#results").innerHTML = "";
  $("#foe-name").select();
});

$("#foe-delete").addEventListener("click", () => {
  const foe = ensureFoe();
  if (!confirm(`Supprimer l'adversaire « ${foe.nom} » ?`)) return;
  cs.foes = cs.foes.filter((f) => f.id !== foe.id);
  cs.currentFoe = null;
  save();
  renderFoe();
  $("#results").innerHTML = "";
});

$("#team-size").value = String(cs.teamSize);
$("#team-size").addEventListener("change", (ev) => { cs.teamSize = Number(ev.target.value); save(); });
$("#iv-mine").value = cs.ivMine;
$("#iv-foe").value = cs.ivFoe;
for (const [sel, key] of [["#iv-mine", "ivMine"], ["#iv-foe", "ivFoe"]]) {
  $(sel).addEventListener("change", (ev) => {
    cs[key] = Math.max(0, Math.min(31, Number(ev.target.value) || 0));
    ev.target.value = cs[key];
    save();
    document.querySelectorAll(".mon").forEach(validateCard);
  });
}

$("#btn-calc").addEventListener("click", () => {
  $("#btn-calc").textContent = "Calcul…";
  setTimeout(() => {
    renderResults();
    $("#btn-calc").textContent = "Calculer";
    $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
  }, 20);
});

/* ---------- Démarrage ---------- */

$("#alert-data").hidden = !!(window.COMBAT && window.Engine && window.POKEDEX_FR);
$("#dl-pokemon").innerHTML = Object.keys(window.POKEDEX_FR || {}).map((n) => `<option value="${esc(n)}">`).join("");
$("#dl-moves").innerHTML = Object.values(C.moves).map((m) => m[1]).sort((a, b) => a.localeCompare(b, "fr")).map((n) => `<option value="${esc(n)}">`).join("");
$("#dl-items").innerHTML = Object.values(C.items).map((it) => it[1]).sort((a, b) => a.localeCompare(b, "fr")).map((n) => `<option value="${esc(n)}">`).join("");

renderGyms();
renderFoe();
renderMine();
save();
