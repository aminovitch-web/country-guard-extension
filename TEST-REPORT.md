# Rapport de validation 0.2.0

Environnement Windows, Node 26.5.0, npm 11.17.0, WXT 0.20.27. Référence Git 154a9af. Avant intervention, les 15 tests existants réussissaient. Le dossier de travail contenait en plus un prototype d’analyse du visage. Sauvegardé séparément, ce prototype est exclu des trois livrables. Le script de contenu, les types, les adaptateurs et les tests historiques correspondent à la référence Git après normalisation des fins de ligne.

| Vérification | Résultat |
| --- | --- |
| npm ci --no-audit --no-fund | 452 paquets installés, préparation WXT réussie. Avertissements npm sur uuid et les scripts d’installation. |
| npm test | 21 réussites, 0 échec. Les 15 tests historiques couvrent notamment les pays contradictoires, les contrôles désactivés et les sessions successives. Six tests ajoutés couvrent URL, migration, listes ISO, langues, genre et capacités indisponibles. |
| npm run check | TypeScript strict réussi |
| npm run build | Deux bundles MV3 produits |
| npm run verify:prebuilt | Manifestes et références des deux cibles valides |
| node scripts/verify-skip.cjs | Chrome simulé, huit clics attendus dont le dernier après réactivation, trois références multimédia inchangées |
| node scripts/verify-popup.cjs | Popup compilé dans Chrome, détection, sélection multiple, rechargement, effacement, filtres désactivés et isolation des réglages validés |

Pour reproduire les simulations après compilation, rendre playwright-core 1.53.2 accessible à Node séparément et définir CHROMIUM_PATH vers Chrome. Les pages, les onglets et le stockage d’extension sont simulés. Aucune conversation réelle, installation native dans un profil ou exécution interactive Firefox. Le contrôle des références multimédia ne constitue pas un audit complet du navigateur.

## Inventaire par rapport à 154a9af

Créations

- src/platforms.ts, src/settings.ts, src/languages.ts
- entrypoints/popup/ChatPanel.tsx
- tests/platforms.test.mjs, scripts/verify-popup.cjs
- FEASIBILITY.md, TEST-REPORT.md

Modifications

- entrypoints/popup/App.tsx, entrypoints/popup/index.html
- src/preferences.ts, wxt.config.ts
- package.json, package-lock.json
- README.md, ARCHITECTURE.md, DEVELOPMENT.md, CHANGELOG.md, INSTALL.fr.md

Archives locales dans dist/ avec les suffixes source, chrome-mv3 et firefox-mv3 pour la version 0.2.0.
