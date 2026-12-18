# Nuzlocke · Pokémon Unbound

Petit site statique pour suivre un Nuzlocke sur Pokémon Unbound : lieu, Pokémon, shiny, mode d'obtention et statut (Vivant / KO), avec level caps et tirage aléatoire.

## Fonctionnalités

- Ajouter, modifier ou supprimer une rencontre (avec sprite du Pokémon, normal ou shiny)
- Un clic sur le statut le fait passer de Vivant à KO (et l'inverse)
- Recherche, filtres (statut, obtention, shiny) et tri par colonne
- Alerte si un lieu a déjà une rencontre
- Compteurs : rencontres, vivants, KO, shiny, level cap actuel
- Level caps à cocher au fil des arènes
- Tirage aléatoire de 1 à N
- Export / import JSON (sauvegarde) et export CSV pour Excel

### Page Équipes (`equipe.html`)

- **Mon équipe** : tu choisis jusqu'à 6 de tes Pokémon vivants (repris de la page Suivi), avec leurs types
- **Équipe adverse** : tu ajoutes les Pokémon d'un adversaire (forme régionale ou Méga si besoin) ; tu peux enregistrer plusieurs adversaires
- Pour chaque Pokémon adverse : faiblesses (×4, ×2), résistances (×½, ×¼), immunités, et les types que ses attaques de son type touchent fort
- **Contre toute l'équipe adverse** : pour chaque type d'attaque, combien de Pokémon adverses y sont faibles ou résistants
- Types de Pokémon Unbound (fichiers source du jeu)

### Page Pokédex (`pokedex.html`)

- Recherche par nom (en français) ou numéro, filtre par type
- Fiche : types, talents (dont talent caché), stats de base, évolutions et comment évoluer, formes (régionales, Méga…), attaques apprises par niveau (type, catégorie, puissance, précision)
- Données de Pokémon Unbound (fichiers source du jeu, comme le Pokédex Unbound de ydarissep)

Les données sont enregistrées dans le navigateur (localStorage) : elles restent sur l'appareil et le navigateur utilisés. Pour changer d'appareil, exporte le JSON puis importe-le de l'autre côté.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt public sur GitHub (par exemple `nuzlocke-unbound`).
2. Envoie tous les fichiers à la racine du dépôt : `index.html`, `equipe.html`, `styles.css`, `equipe.css`, `app.js`, `equipe.js`, `pokedex.html`, `pokedex.css`, `pokedex.js`, `pokedex-fr.js`, `pokedex-data.js`, `data-types.js`, `README.md`.
3. Dans le dépôt : **Settings → Pages → Build and deployment**, choisis *Deploy from a branch*, branche `main`, dossier `/ (root)`, puis **Save**.
4. Après une minute environ, le site est en ligne à l'adresse `https://<ton-pseudo>.github.io/nuzlocke-unbound/`.

## Personnaliser

Dans `app.js`, en haut du fichier :

- `OBTENTIONS` : la liste des modes d'obtention
- `STATUTS` : les statuts possibles (par exemple ajouter `"Boîte"`)
- `DEFAULT_CAPS` : les level caps
- `DEFAULT_ENCOUNTERS` : les données de départ

Les données Unbound viennent des dépôts [Dynamic-Pokemon-Expansion](https://github.com/Skeli789/Dynamic-Pokemon-Expansion/tree/Unbound) et [Complete-Fire-Red-Upgrade](https://github.com/Skeli789/Complete-Fire-Red-Upgrade). Les sprites viennent du dépôt [PokeAPI/sprites](https://github.com/PokeAPI/sprites) et les noms français de [PokeAPI](https://pokeapi.co).
