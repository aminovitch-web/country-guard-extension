# Country Guard 0.2.0

Extraire le ZIP du navigateur. Dans chrome://extensions activer le mode développeur puis charger le dossier extrait. Dans about:debugging#/runtime/this-firefox charger temporairement manifest.json. Recharger les onglets. Sur Chatroulette, le menu Platform donne accès aux listes locales uniquement. Voir FEASIBILITY.md.

## Mode historique 0.1.6
Base 0.1.2. Fermer tous les onglets OmeTV, désactiver les autres versions. Charger le dossier prebuilt/chrome-mv3 dans Chrome ou son équivalent Firefox dans about:debugging. Ouvrir OmeTV et cliquer sur Brazil only, Spain only ou Colombia only. Pour les autres pays, Clear puis sélectionner un pays et activer Country filter.
Les raccourcis remplacent la sélection. Le pays choisi sur le site et la liste de l’extension sont indépendants.
Le script clique une fois par nouvelle notification de connexion hors liste dès que Suivant est disponible. Pas de délai entre deux notifications confirmées. Un pays absent ou contradictoire suspend le saut automatique. Le bouton manuel conserve son délai de sécurité.
La caméra et le micro restent sous le contrôle du site. Une connexion commence avant l’annonce du pays. Une personne peut vous voir et vous entendre avant le clic.
Compilation avec Node 24 : npm ci, npm test, npm run check et npm run build.
Test supplémentaire facultatif avec playwright-core 1.53 installé séparément et CHROMIUM_PATH pointant vers Chromium : node scripts/verify-skip.cjs. Interface locale simulée, aucune session réelle.
