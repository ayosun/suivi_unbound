/* Moteur de combat : calcul de dégâts, duels 1 contre 1 et classement des équipes.
   Formule de dégâts des jeux récents (5e génération et après), sans coups critiques ni météo.
   Hypothèses : EV à 0, nature neutre, IV réglables. */

(function () {
  const C = window.COMBAT;
  const EVOS = window.EVOLUTIONS || {};

  /* ---------- Tables d'effets ---------- */

  // Objets qui boostent un type de 20 %
  const TYPE_ITEMS = {
    "silk-scarf": 1, "black-belt": 2, "sharp-beak": 3, "poison-barb": 4, "soft-sand": 5, "hard-stone": 6,
    "silver-powder": 7, "spell-tag": 8, "metal-coat": 9, "charcoal": 10, "mystic-water": 11, "miracle-seed": 12,
    "magnet": 13, "twisted-spoon": 14, "never-melt-ice": 15, "dragon-fang": 16, "black-glasses": 17, "fairy-feather": 18,
    "fist-plate": 2, "sky-plate": 3, "toxic-plate": 4, "earth-plate": 5, "stone-plate": 6, "insect-plate": 7,
    "spooky-plate": 8, "iron-plate": 9, "flame-plate": 10, "splash-plate": 11, "meadow-plate": 12, "zap-plate": 13,
    "mind-plate": 14, "icicle-plate": 15, "draco-plate": 16, "dread-plate": 17, "pixie-plate": 18,
    "sea-incense": 11, "wave-incense": 11, "rose-incense": 12, "odd-incense": 14, "rock-incense": 6,
  };

  // Baies qui divisent par 2 le premier coup super efficace d'un type
  const RESIST_BERRIES = {
    "occa-berry": 10, "passho-berry": 11, "wacan-berry": 13, "rindo-berry": 12, "yache-berry": 15,
    "chople-berry": 2, "kebia-berry": 4, "shuca-berry": 5, "coba-berry": 3, "payapa-berry": 14,
    "tanga-berry": 7, "charti-berry": 6, "kasib-berry": 8, "haban-berry": 16, "colbur-berry": 17,
    "babiri-berry": 9, "roseli-berry": 18, "chilan-berry": 1,
  };

  // Talents qui rendent immunisé à un type
  const IMMUNE_ABILITIES = {
    levitate: 5, "earth-eater": 5, "flash-fire": 10, "well-baked-body": 10,
    "water-absorb": 11, "storm-drain": 11, "dry-skin": 11,
    "volt-absorb": 13, "lightning-rod": 13, "motor-drive": 13, "sap-sipper": 12,
  };

  // Talents qui changent les attaques Normal en un autre type (+20 %)
  const ATE = { pixilate: 18, aerilate: 3, refrigerate: 15, galvanize: 13 };

  // Talents qui boostent un type
  const TYPE_ABILITIES = { steelworker: [9, 1.5], transistor: [13, 1.3], "dragons-maw": [16, 1.5], "rocky-payload": [6, 1.5] };

  // Talents qui empêchent la baisse d'Attaque par Intimidation
  const NO_INTIMIDATE = new Set(["clear-body", "hyper-cutter", "white-smoke", "inner-focus", "oblivious", "own-tempo", "scrappy", "full-metal-body", "guard-dog"]);

  // Talents qui ignorent les talents défensifs (Lévitation, Fermeté…)
  const MOLD_BREAKER = new Set(["mold-breaker", "teravolt", "turboblaze"]);

  // Attaques tranchantes (talent Coupant)
  const SLICING = new Set(["cut", "razor-leaf", "slash", "fury-cutter", "air-cutter", "aerial-ace", "leaf-blade", "night-slash",
    "air-slash", "x-scissor", "psycho-cut", "cross-poison", "sacred-sword", "razor-shell", "secret-sword", "solar-blade",
    "behemoth-blade", "stone-axe", "ceaseless-edge", "population-bomb", "kowtow-cleave", "psyblade", "bitter-blade",
    "aqua-cutter", "tachyon-cutter", "mighty-cleave"]);

  // Joyaux : +30 % sur la 1re attaque du type (puis le joyau est consommé)
  const GEM_TYPES = ["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel",
    "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "fairy"];
  const GEMS = Object.fromEntries(GEM_TYPES.map((t, i) => [t + "-gem", i + 1]));

  const SELF_KO = new Set(["explosion", "self-destruct", "misty-explosion", "memento", "final-gambit"]);

  const FLAG = { contact: 1, punch: 2, sound: 4, bite: 8, pulse: 16, ballistics: 32, charge: 64, recharge: 128 };

  /* ---------- Fiches ---------- */

  function moveObj(id) {
    const m = C.moves[id];
    if (!m) return null;
    return {
      id: Number(id), key: m[0], fr: m[1], type: m[2], power: m[3], acc: m[4], prio: m[5], cls: m[6],
      minHits: m[7], maxHits: m[8], flags: m[9], drain: m[10], secondary: m[11],
    };
  }

  function statValue(base, level, iv, isHp) {
    const core = Math.floor(((2 * base + iv) * level) / 100);
    return isHp ? core + level + 10 : core + 5;
  }

  /* Construit un combattant.
     opts : { pokeId, level, abilityId, itemId, moveIds, iv, label } */
  function buildMon(opts) {
    const p = C.poke[opts.pokeId];
    if (!p) return null;
    const [types, base, abilities, weight, species] = p;
    const level = Math.max(1, Math.min(100, Number(opts.level) || 50));
    const iv = opts.iv ?? 31;
    const s = base.map((b, i) => statValue(b, level, iv, i === 0));
    if (base[0] === 1) s[0] = 1; // Munja
    const ability = opts.abilityId && C.abil[opts.abilityId] ? C.abil[opts.abilityId][0] : C.abil[abilities[0]]?.[0] || "";
    const item = opts.itemId && C.items[opts.itemId] ? C.items[opts.itemId][0] : "";
    // moveSpecs : [{ id, type }] — type sert pour Puissance Cachée (type choisi)
    const specs = opts.moveSpecs || (opts.moveIds || []).map((id) => ({ id }));
    let moves = specs.map((sp) => {
      const m = moveObj(sp.id);
      if (m && sp.type) m.type = sp.type;
      return m;
    }).filter(Boolean);
    let assumed = false;
    if (!moves.some((m) => m.cls !== 1)) {
      // Pas d'attaque offensive saisie : on suppose une attaque de 80 de puissance par type (STAB)
      assumed = true;
      const cls = base[1] >= base[3] ? 2 : 3;
      moves = types.map((t) => ({
        id: 0, key: "assumed", fr: `Attaque ${C.types[t]} (supposée)`, type: t, power: 80, acc: 100, prio: 0, cls,
        minHits: 0, maxHits: 0, flags: 0, drain: 0, secondary: 0,
      }));
    }
    return {
      ...opts, pokeId: Number(opts.pokeId), species, types, base, level, stats: s, hp: s[0],
      ability, item, moves, weight, assumed,
      canEvolve: !!(EVOS[species] && EVOS[species].length),
    };
  }

  function speedOf(m) {
    let spe = m.stats[5];
    if (m.item === "choice-scarf") spe *= 1.5;
    if (m.item === "iron-ball" || m.item === "macho-brace") spe *= 0.5;
    return spe;
  }

  /* ---------- Dégâts ---------- */

  function typeEffect(moveType, defTypes, att, def, ignoreAbility) {
    let e = 1;
    for (const t of defTypes) {
      let f = C.eff[moveType - 1][t - 1];
      if (f === 0 && t === 8 && (moveType === 1 || moveType === 2) && att.ability === "scrappy") f = 1;
      e *= f;
    }
    if (!ignoreAbility && IMMUNE_ABILITIES[def.ability] === moveType) e = 0;
    return e;
  }

  function variablePower(move, att, def) {
    const k = move.key;
    const w = def.weight;
    if (k === "low-kick" || k === "grass-knot") return w < 10 ? 20 : w < 25 ? 40 : w < 50 ? 60 : w < 100 ? 80 : w < 200 ? 100 : 120;
    if (k === "heavy-slam" || k === "heat-crash") {
      const r = att.weight / w;
      return r >= 5 ? 120 : r >= 4 ? 100 : r >= 3 ? 80 : r >= 2 ? 60 : 40;
    }
    if (k === "gyro-ball") return Math.min(150, Math.floor((25 * speedOf(def)) / speedOf(att)) + 1);
    if (k === "electro-ball") {
      const r = speedOf(att) / speedOf(def);
      return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40;
    }
    if (k === "eruption" || k === "water-spout" || k === "dragon-energy") return 150;
    if (k === "crush-grip" || k === "wring-out" || k === "hard-press") return 120;
    if (k === "return" || k === "frustration") return 102;
    if (k === "triple-axel") return 40; // 20 + 40 + 60 sur 3 coups
    if (k === "triple-kick") return 20; // 10 + 20 + 30
    if (move.power) return move.power;
    if (k === "reversal" || k === "flail" || k === "stored-power" || k === "trump-card") return 20;
    if (move.cls === 1) return 0;
    return 60; // puissance variable inconnue
  }

  function hitCount(move, att) {
    const k = move.key;
    if (k === "triple-axel" || k === "triple-kick" || k === "surging-strikes") return 3;
    if (k === "population-bomb") return 7;
    if (!move.maxHits || move.maxHits <= 1) return 1;
    if (move.minHits === move.maxHits) return move.maxHits;
    if (att.ability === "skill-link") return move.maxHits;
    if (att.item === "loaded-dice") return 4.5;
    return move.minHits === 2 && move.maxHits === 5 ? 3.1 : (move.minHits + move.maxHits) / 2;
  }

  /* Dégâts moyens d'une attaque. Renvoie { first, rest, eff, hits } :
     first = dégâts du 1er tour, rest = dégâts des tours suivants. */
  function damage(att, def, move) {
    if (!move || move.cls === 1) return { first: 0, rest: 0, eff: 1, hits: 1 };
    const ignore = MOLD_BREAKER.has(att.ability);
    const dab = ignore ? "" : def.ability;

    let type = move.type;
    let power = variablePower(move, att, def);
    let ateBoost = 1;
    if (type === 1 && ATE[att.ability]) { type = ATE[att.ability]; ateBoost = 1.2; }

    // Attaques à dégâts fixes
    const k = move.key;
    let fixed = null;
    if (k === "seismic-toss" || k === "night-shade") fixed = att.level;
    else if (k === "dragon-rage") fixed = 40;
    else if (k === "sonic-boom") fixed = 20;
    else if (k === "psywave") fixed = att.level;
    else if (k === "super-fang" || k === "natures-madness" || k === "ruination") fixed = Math.floor(def.hp / 2);

    let eff = typeEffect(type, def.types, att, { ...def, ability: dab }, ignore);
    if (dab === "wonder-guard" && eff <= 1) eff = 0;
    if (dab === "bulletproof" && move.flags & FLAG.ballistics) eff = 0;
    if (dab === "soundproof" && move.flags & FLAG.sound) eff = 0;

    if (fixed !== null) {
      const d = eff === 0 ? 0 : fixed;
      // Croc Fatal & co. ne mettent jamais K.O. seuls
      const halving = k === "super-fang" || k === "natures-madness" || k === "ruination";
      return { first: d, rest: halving ? 0 : d, eff, hits: 1 };
    }
    if (eff === 0 || !power) return { first: 0, rest: 0, eff, hits: 1 };

    // Puissance de base
    let bp = power * ateBoost;
    if (att.ability === "technician" && power <= 60) bp *= 1.5;
    if (att.ability === "iron-fist" && move.flags & FLAG.punch) bp *= 1.2;
    if (att.ability === "strong-jaw" && move.flags & FLAG.bite) bp *= 1.5;
    if (att.ability === "mega-launcher" && move.flags & FLAG.pulse) bp *= 1.5;
    if (att.ability === "tough-claws" && move.flags & FLAG.contact) bp *= 1.3;
    if (att.ability === "sheer-force" && move.secondary) bp *= 1.3;
    if (att.ability === "reckless" && move.drain < 0) bp *= 1.2;
    if (att.ability === "punk-rock" && move.flags & FLAG.sound) bp *= 1.3;
    if (att.ability === "sharpness" && SLICING.has(k)) bp *= 1.5;
    if (TYPE_ABILITIES[att.ability] && TYPE_ABILITIES[att.ability][0] === type) bp *= TYPE_ABILITIES[att.ability][1];
    if (att.ability === "water-bubble" && type === 11) bp *= 2;
    if (TYPE_ITEMS[att.item] === type) bp *= 1.2;
    if (att.item === "muscle-band" && move.cls === 2) bp *= 1.1;
    if (att.item === "wise-glasses" && move.cls === 3) bp *= 1.1;
    if (k === "acrobatics" && !att.item) bp *= 2;
    if (k === "knock-off" && def.item) bp *= 1.5;

    // Attaque et défense utilisées
    const phys = move.cls === 2;
    let A, D;
    if (k === "foul-play") A = def.stats[1];
    else if (k === "body-press") A = att.stats[2];
    else A = phys ? att.stats[1] : att.stats[3];
    const useDef = phys || k === "psyshock" || k === "psystrike" || k === "secret-sword";
    D = useDef ? def.stats[2] : def.stats[4];

    if (phys && k !== "foul-play" && k !== "body-press") {
      if (att.ability === "huge-power" || att.ability === "pure-power") A *= 2;
      if (att.ability === "hustle" || att.ability === "gorilla-tactics") A *= 1.5;
      if (att.item === "choice-band") A *= 1.5;
      if (att.item === "thick-club" && (att.species === 104 || att.species === 105)) A *= 2;
      if (dab === "intimidate" && !NO_INTIMIDATE.has(att.ability)) A *= 2 / 3;
    }
    if (!phys) {
      if (att.item === "choice-specs") A *= 1.5;
    }
    if (att.item === "light-ball" && att.species === 25) A *= 2;

    if (useDef && dab === "fur-coat") D *= 2;
    if (def.item === "eviolite" && def.canEvolve) D *= 1.5;
    if (!useDef && def.item === "assault-vest") D *= 1.5;

    let dmg = Math.floor(Math.floor((Math.floor((2 * att.level) / 5 + 2) * bp * A) / D) / 50) + 2;

    // Modificateurs finaux
    let mod = 0.925; // facteur aléatoire moyen (0,85 à 1)
    if (att.types.includes(type)) mod *= att.ability === "adaptability" ? 2 : 1.5;
    mod *= eff;
    if (eff < 1 && att.ability === "tinted-lens") mod *= 2;
    if (eff > 1 && att.item === "expert-belt") mod *= 1.2;
    if (eff > 1 && att.ability === "neuroforce") mod *= 1.25;
    if (att.item === "life-orb") mod *= 1.3;
    if (eff > 1 && (dab === "filter" || dab === "solid-rock" || def.ability === "prism-armor")) mod *= 0.75;
    if ((type === 10 || type === 15) && dab === "thick-fat") mod *= 0.5;
    if (type === 10 && (dab === "heatproof" || dab === "water-bubble")) mod *= 0.5;
    if (type === 10 && dab === "dry-skin") mod *= 1.25;
    if (dab === "fluffy") { if (move.flags & FLAG.contact) mod *= 0.5; if (type === 10) mod *= 2; }
    if (dab === "ice-scales" && !phys) mod *= 0.5;
    if (dab === "purifying-salt" && type === 8) mod *= 0.5;
    if (dab === "punk-rock" && move.flags & FLAG.sound) mod *= 0.5;

    const hits = hitCount(move, att);
    const perHit = dmg * mod;
    let first = perHit * hits;
    const rest = first;

    // Joyau : bonus sur le 1er coup seulement
    if (GEMS[att.item] === type) first = perHit * 1.3 + perHit * (hits - 1);

    // Réductions au premier coup seulement
    if (dab === "multiscale" || def.ability === "shadow-shield") first = perHit * 0.5 + perHit * (hits - 1);
    const berryType = RESIST_BERRIES[def.item];
    if (berryType && berryType === type && (eff > 1 || berryType === 1)) first = perHit * 0.5 + perHit * (hits - 1);
    if (dab === "disguise" || (dab === "ice-face" && phys)) first = perHit * (hits - 1);
    if (type === 5 && def.item === "air-balloon") first = 0;

    return { first, rest, eff, hits };
  }

  /* Nombre de tours pour mettre K.O. (en tenant compte des tours de charge / recharge) */
  function turnsToKO(att, def, move) {
    const d = damage(att, def, move);
    let hp = def.hp;
    // Baies de soin : des PV en plus si le Pokémon n'est pas mis K.O. d'un coup
    if (d.first < hp) {
      if (def.item === "sitrus-berry") hp += Math.floor(def.hp / 4);
      if (def.item === "oran-berry") hp += 10;
      if (["figy-berry", "wiki-berry", "mago-berry", "aguav-berry", "iapapa-berry"].includes(def.item)) hp += Math.floor(def.hp / 3);
    }
    if (d.first <= 0 && d.rest <= 0) return { turns: Infinity, rawTurns: Infinity, d };
    let hits;
    if (d.first >= hp) {
      const sturdy = (def.ability === "sturdy" && !MOLD_BREAKER.has(att.ability)) || def.item === "focus-sash";
      hits = sturdy && d.hits <= 1 ? (d.rest > 0 ? 2 : Infinity) : 1;
    } else {
      hits = d.rest > 0 ? 1 + Math.ceil((hp - d.first) / d.rest) : Infinity;
    }
    let turns = hits;
    if (move.flags & FLAG.charge && def.item !== "power-herb") turns = hits * 2;
    else if (move.flags & FLAG.recharge && hits > 1) turns = hits * 2 - 1;
    // Précision : un coup raté coûte un tour
    let acc = move.acc ? move.acc / 100 : 1;
    if (att.ability === "compound-eyes") acc = Math.min(1, acc * 1.3);
    if (att.ability === "hustle" && move.cls === 2) acc *= 0.8;
    if (att.ability === "no-guard" || def.ability === "no-guard") acc = 1;
    return { turns: turns / acc, rawTurns: turns, d };
  }

  function bestMove(att, def) {
    let best = null;
    for (const m of att.moves) {
      if (m.cls === 1) continue;
      const r = turnsToKO(att, def, m);
      const cand = { move: m, turns: r.turns, rawTurns: r.rawTurns, pct: Math.min(1, r.d.first / def.hp), selfKO: SELF_KO.has(m.key) };
      if (cand.selfKO && cand.turns > 1) continue; // Explosion seulement si K.O. direct
      if (
        !best ||
        cand.turns < best.turns - 1e-9 ||
        (Math.abs(cand.turns - best.turns) < 1e-9 && (cand.move.prio > best.move.prio || (cand.move.prio === best.move.prio && cand.pct > best.pct)))
      ) best = cand;
    }
    return best || { move: null, turns: Infinity, pct: 0 };
  }

  /* Duel 1 contre 1 : qui gagne, et avec combien de PV restants */
  function duel(me, foe) {
    const mine = bestMove(me, foe);
    const theirs = bestMove(foe, me);
    const myPrio = mine.move ? mine.move.prio : 0;
    const theirPrio = theirs.move ? theirs.move.prio : 0;
    const firstMe = myPrio !== theirPrio ? myPrio > theirPrio : speedOf(me) > speedOf(foe);
    const win = mine.turns < Infinity && (firstMe ? mine.turns <= theirs.turns + 1e-9 : mine.turns < theirs.turns - 1e-9);

    let score, hpLeft = 0;
    if (win) {
      // PV perdus pendant le duel
      const taken = firstMe ? Math.ceil(mine.turns) - 1 : Math.ceil(mine.turns);
      let lost = 0;
      if (taken > 0 && theirs.move) {
        const d = damage(foe, me, theirs.move);
        lost = d.first + d.rest * (taken - 1);
      }
      hpLeft = Math.max(0, 1 - lost / me.hp);
      score = mine.selfKO ? 0.5 : 0.55 + 0.45 * hpLeft;
    } else if (mine.turns === Infinity && theirs.turns === Infinity) {
      score = 0.3; // personne ne peut blesser l'autre
    } else {
      // Défaite : on compte les dégâts infligés avant de tomber
      const myHits = firstMe ? Math.ceil(theirs.turns) : Math.ceil(theirs.turns) - 1;
      const dealt = mine.move ? Math.min(1, (myHits * damage(me, foe, mine.move).rest) / foe.hp) : 0;
      score = 0.45 * dealt;
    }
    return { score, win, firstMe, hpLeft, mine, theirs, ohkoed: theirs.turns <= 1 };
  }

  /* ---------- Équipes ---------- */

  function* combinations(n, k, start = 0, acc = []) {
    if (acc.length === k) { yield acc.slice(); return; }
    for (let i = start; i <= n - (k - acc.length); i++) {
      acc.push(i);
      yield* combinations(n, k, i + 1, acc);
      acc.pop();
    }
  }

  function teamScore(team, M, nFoes) {
    let coverage = 0, depth = 0, safe = 0, wins = 0;
    const load = new Array(team.length).fill(0);
    for (let j = 0; j < nFoes; j++) {
      let b1 = -1, b2 = -1, bi = -1;
      for (let t = 0; t < team.length; t++) {
        const s = M[team[t]][j].score;
        if (s > b1) { b2 = b1; b1 = s; bi = t; } else if (s > b2) b2 = s;
      }
      coverage += b1;
      depth += Math.max(0, b2);
      if (M[team[bi]][j].win) { wins++; load[bi]++; }
    }
    for (const i of team) for (let j = 0; j < nFoes; j++) if (!M[i][j].ohkoed) safe++;
    // Pénalité si un seul Pokémon doit tout porter
    const overload = load.reduce((p, l) => p + Math.max(0, l - 2) * 0.03, 0);
    // Départage : solidité générale de chaque membre contre toute l'équipe adverse
    let all = 0;
    for (const i of team) for (let j = 0; j < nFoes; j++) all += M[i][j].score;
    const score = (0.7 * coverage) / nFoes + (0.15 * depth) / nFoes + (0.15 * safe) / (team.length * nFoes)
      + (0.05 * all) / (team.length * nFoes) - overload;
    return { score, wins };
  }

  function bestTeams(mine, foes, size, top = 3) {
    const M = mine.map((m) => foes.map((f) => duel(m, f)));
    const n = mine.length;
    const k = Math.min(size, n);
    if (!n || !foes.length) return { teams: [], M };

    // Au-delà de 18 Pokémon, on garde les 18 meilleurs individuellement (pour rester rapide)
    let pool = [...Array(n).keys()];
    if (n > 18) {
      const indiv = pool.map((i) => [i, M[i].reduce((s, r) => s + r.score, 0)]).sort((a, b) => b[1] - a[1]);
      pool = indiv.slice(0, 18).map((x) => x[0]);
    }
    const results = [];
    for (const combo of combinations(pool.length, Math.min(k, pool.length))) {
      const team = combo.map((c) => pool[c]);
      const s = teamScore(team, M, foes.length);
      results.push({ team, ...s });
    }
    results.sort((a, b) => b.score - a.score);
    return { teams: results.slice(0, top), M, total: results.length };
  }

  window.Engine = { buildMon, damage, turnsToKO, bestMove, duel, bestTeams, speedOf, teamScore };
})();
