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

Les données sont enregistrées dans le navigateur (localStorage) : elles restent sur l'appareil et le navigateur utilisés. Pour changer d'appareil, exporte le JSON puis importe-le de l'autre côté.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt public sur GitHub (par exemple `nuzlocke-unbound`).
2. Envoie les fichiers à la racine du dépôt : `index.html`, `styles.css`, `app.js`, `pokedex-fr.js`, `README.md`.
3. Dans le dépôt : **Settings → Pages → Build and deployment**, choisis *Deploy from a branch*, branche `main`, dossier `/ (root)`, puis **Save**.
4. Après une minute environ, le site est en ligne à l'adresse `https://<ton-pseudo>.github.io/nuzlocke-unbound/`.

## Personnaliser

Dans `app.js`, en haut du fichier :

- `OBTENTIONS` : la liste des modes d'obtention
- `STATUTS` : les statuts possibles (par exemple ajouter `"Boîte"`)
- `DEFAULT_CAPS` : les level caps
- `DEFAULT_ENCOUNTERS` : les données de départ

Les sprites viennent du dépôt [PokeAPI/sprites](https://github.com/PokeAPI/sprites) et les noms français de [PokeAPI](https://pokeapi.co).
