# Bip·Code

Jeu pour apprendre à programmer, en ligne sur https://playbipcode.com : un tutoriel et deux mondes, 24 niveaux.

Reprendre le projet : [CLAUDE.md](CLAUDE.md) (règles et pièges), puis [docs/](docs/) (produit, architecture, décisions, déploiement, état).

| Dossier     | Contenu                                                              |
|-------------|----------------------------------------------------------------------|
| `api/`      | Symfony 7.4 (PHP 8.3), MySQL 8 (Laragon) — API JSON pour le web et Flutter |
| `web/`      | React 19 + TypeScript (Vite), TanStack Query                         |
| `maquette/` | Maquette HTML/CSS/JS validée (référence visuelle)                   |

## Démarrer en local

1. Lancer MySQL depuis Laragon (connexion dans `api/.env` : `root` sans mot de passe, base `bipcode`).
   Pour d'autres identifiants, créer `api/.env.local`.
2. API :
   ```bash
   cd api
   composer install
   php bin/console doctrine:database:create --if-not-exists
   php bin/console doctrine:migrations:migrate -n
   php bin/console app:content:load          # charge les niveaux depuis api/content/*.json
   symfony server:start --no-tls -d          # http://127.0.0.1:8000/api
   ```
3. Front :
   ```bash
   cd web
   npm install
   npm run dev                               # http://localhost:5173 (proxy /api → :8000)
   ```
   Autre port pour l'API : `API_TARGET=http://127.0.0.1:8010 npm run dev`.

Tâche planifiée conseillée en production : `php bin/console app:sessions:purge` une fois par jour.

Compte de test admin (tous les niveaux ouverts, absent du classement) : `php bin/console app:user:admin email@exemple.fr` (crée le compte en demandant pseudo et mot de passe s'il n'existe pas, sinon le promeut ; `--revoke` pour retirer le rôle).

## Comptes (comme dans les jeux mobiles)

- **Jouer** crée un compte **invité** instantanément, sans saisie. La progression est enregistrée sur le serveur,
  liée aux jetons de l'appareil.
- **Sauvegarder ma progression** transforme l'invité en vrai compte (e-mail + mot de passe + pseudo) :
  même identifiant, même progression, la session continue.
- **J'ai déjà un compte** pendant une partie invité : la progression de l'invité est **fusionnée** dans le compte
  (on garde le meilleur résultat de chaque niveau), puis l'invité est supprimé.
- Suppression de compte disponible dans le menu du joueur (exigée par l'App Store et Google Play).

### Authentification

Jetons opaques, pas de cookie : identique pour le web et Flutter.

- `accessToken` : 1 h, à envoyer dans `Authorization: Bearer <accessToken>`.
- `refreshToken` : 30 jours, **à usage unique** : chaque appel à `/api/auth/refresh` renvoie une nouvelle paire,
  l'ancienne ne marche plus. À stocker de façon sécurisée (Flutter : `flutter_secure_storage`).
- Seuls les hachages SHA-256 des jetons sont en base (`auth_session`, une ligne par appareil).
- Limitation de débit : 10 tentatives de connexion / 15 min par IP + e-mail, 30 créations de compte / h par IP.

## Parcours et niveaux

| Parcours | Fichier | Niveaux |
|---|---|---|
| Tutoriel | `api/content/tutorial.json` | 6 |
| Station Orbite | `api/content/world1.json` | 10 (débloqué quand le tutoriel est fini : `definition.requires`) |
| Fonderie Orbitale | `api/content/world2.json` | 8 (débloquée quand la station est finie) |

Fonderie : cases `G` roue dentée, `M` moteur, `F` fusée, `P` aire d'atterrissage, `X` tourelle ; `definition.turrets` (`at`, `dir`, `pattern` : `-` éteinte, `~` charge, `*` tir) et `definition.drones` (`from`, `to`, aller-retour). Chaque action de Bip dure une unité de temps ; `world.phase` décale tourelles et drones selon le tirage. Blocs `activate`, `wait(n)`, `zap` (portée 3 cases) et conditions `laserA`, `droneA` — règles dupliquées dans `engine.ts` et `Simulator.php`.

Format d'un niveau (`definition`) : `map` (`#` mur, ` ` vide, `.` sol, `R` départ, `E` sortie, `c` cristal, `D` porte,
`T` terminal, `S` feu, `u`/`d` ponts), `start`, `palette`, `conds`, `worlds` (tirages : `signal`, `safe`, `traps`,
`trapsAt` [[x, y]], `code`), `doorCode`, `requires`.
Blocs : `move`, `left`, `right`, `jump`, `open`, `setvar`, `read` (code = lire_terminal()), `repeat`, `loopwhile`, `cond`.
Conditions : `sigG`, `sigR`, `trapA`, `clearA`, `wallA` (mur devant), `notArr`.
Les règles existent en double (web/src/game/engine.ts et api/src/Game/Simulator.php) : toujours modifier les deux.
Après un changement de contenu : `php bin/console app:content:load`.

## Menu, badges, certificats, communauté

- Après « Jouer » : menu principal (`web/src/hub/`), écrans `#profile`, `#certificates`, `#community` (navigation par l'adresse).
- Badges et certificats : calculés par `api/src/Service/BadgeService.php` à partir de la progression validée par le serveur
  (rien n'est stocké côté client). `GET /api/me/profile`, `GET /api/community/leaderboard`, `PATCH /api/me {avatar}`
  (couleur de Bip, certaines débloquées par des badges, vérifié côté serveur). Une victoire renvoie `newBadges`.
- Textes des badges et code Python des certificats : `badges.*` et `cert.py.*` dans les traductions du web.
- Invitations : chaque joueur a un code (`User.inviteCode`), le lien `/?invite=CODE` est gardé sur l'appareil puis envoyé
  à la création du compte (`inviteCode` dans `POST /api/auth/guest` et `/register`). Un ami compte quand il a réussi un niveau
  (badges `ambassador`, `recruiter` → costumes `party`, `neon`).
- Apparences de Bip : couleurs + costumes (`BadgeService::AVATARS`), dessinées par `web/src/hub/BipFigure.tsx` (plateau et menu).
- Musique chiptune générée en direct : `web/src/game/music.ts` (bouton note de musique, choix gardé dans `bipcode.music`).
- Écran de chargement avec astuces avant le jeu : `web/src/hub/LoadingScreen.tsx` (textes `loading.*`).
- Deux musiques (`menu` entraînante, `game` calme) : `setMusicTrack` dans `music.ts`, choisie selon l'écran par `Hub.tsx`.
- Décors animés des niveaux, générés en CSS/SVG (labo pour le tutoriel, espace pour la station), teintés par `content.color` :
  `web/src/game/StageBackdrop.tsx` + `styles/scenes.css`.
- Présentation animée des nouveaux blocs : `web/src/game/BlockIntro.tsx` (déjà vus mémorisés dans `bipcode.seenBlocks`).

## Langues (anglais / français)

- **Front** : textes dans `web/src/i18n/locales/{en,fr}.json`, fonction `t('game.run')` via `useTrans()`.
  Au démarrage : choix enregistré, sinon langue du navigateur, sinon **anglais**. Sélecteur FR/EN sur l'accueil,
  dans l'en-tête (ordinateur) et dans le menu du compte (mobile).
  Le moteur de jeu renvoie des messages `{ key, params }`, traduits à l'affichage (pseudo-code compris : `avancer(3)` / `forward(3)`).
- **API** : la langue vient de l'en-tête `Accept-Language` (`en` par défaut). Messages d'erreur dans
  `api/translations/messages.*.json` et `validators.*.json`. Les textes des niveaux sont dans `content/tutorial.json`
  (`content.i18n.en` / `content.i18n.fr`) ; l'API renvoie directement la bonne langue.
- Ajouter une langue : un fichier JSON côté web + `LOCALES` dans `i18n.ts`, `enabled_locales` côté Symfony, et un bloc `i18n.<langue>` par niveau.

## Mobile

Mise en page dédiée sous 820 px (maquette `Mobile.dc.html`) : scène en haut, onglets Code / Mission / Mémoire,
barre d'actions fixe à portée de pouce, plateau mis à l'échelle de l'écran, feuille d'erreur et victoire plein écran,
vibrations légères (Android). La logique est commune aux deux mises en page (`game/useTutorial.ts`).

## API

Toutes les erreurs ont la même forme :

```json
{ "error": { "code": "validation_failed", "message": "…", "violations": [{ "field": "email", "message": "…" }] } }
```

| Méthode | Route | Auth | Corps | Réponse |
|---|---|---|---|---|
| POST | `/api/auth/guest` | — | `{deviceName?}` | 201 `{user, tokens}` |
| POST | `/api/auth/register` | facultative (invité) | `{email, password, displayName, deviceName?}` | 201 `{user, tokens}` · 200 `{user, tokens: null, upgradedFromGuest: true}` si appelé par un invité |
| POST | `/api/auth/login` | facultative (invité → fusion) | `{email, password, deviceName?}` | 200 `{user, tokens, mergedLevels}` |
| POST | `/api/auth/refresh` | — | `{refreshToken}` | 200 `{user, tokens}` · 401 `invalid_refresh_token` |
| POST | `/api/auth/logout` | — | `{refreshToken}` | 204 |
| GET | `/api/me` | oui | — | `{user}` |
| PATCH | `/api/me` | oui | `{displayName?, avatar?}` | `{user}` |
| DELETE | `/api/me` | oui | `{password}` (comptes inscrits) | 204 |
| GET | `/api/me/profile` | oui | — | `{user, stats, badges, invite, avatars}` |
| GET | `/api/community/leaderboard` | oui | — | `{players, me, total}` |
| POST | `/api/track` | facultative | `{visitorId, source, device, …}` | 204 (mesure d'audience) |
| GET | `/api/admin/stats?days=30` | admin | — | `{days, totals, sources, daily, online, oldBots, visitors}` |
| PATCH | `/api/admin/visits/{id}` | admin | `{mark: "me" \| "hidden" \| null}` | `{id, mark}` |
| POST | `/api/admin/visits/bots` | admin | — | `{count}` |
| POST | `/api/ship/purchases` | joueur | `{item}` | le vaisseau, avec `crystals` ; 422 s'il manque des cristaux |
| GET | `/api/family` | joueur | – | enfants suivis, code famille, et qui me suit |
| POST | `/api/family/code` | compte | – | crée ou change le code famille |
| POST | `/api/family/join` | joueur | `{code, alias}` | l'enfant rejoint son parent |
| DELETE | `/api/family/members/{id}` | parent ou enfant | – | arrête le suivi |
| GET | `/api/courses` | joueur | – | parcours « Vrai Python » et saisons, avancement ; missions jouées par `/api/puzzles/{code}` |
| POST | `/api/offers/{id}/checkout` | joueur | – | `{url}` de la page de paiement Stripe |
| POST | `/api/offers/confirm` | joueur | `{session}` | vérifie le paiement au retour |
| GET, PUT | `/api/admin/player-alerts` | admin | `{email, onRegister, onPlay}` | alertes joueurs par e-mail ; `POST …/test` envoie un essai |
| POST | `/api/mail/nudge` | lien signé | `{token}` | demande à un invité de garder sa partie |
| GET, DELETE | `/api/me/save-ask` | joueur | – | message en attente, puis vu |
| POST | `/api/offers/portal` | joueur | – | `{url}` pour gérer ou résilier |
| POST | `/api/stripe/webhook` | public, signé | message de Stripe | 204, ou 400 si la signature est fausse |
| POST | `/api/track/ping` | — | `{visitorId, human}` | 204 |
| GET | `/api/me/progress?track=tutorial` | oui | — | `{progress[], totalStars, tutorialCompletedAt}` |
| GET | `/api/levels?track=tutorial` | — | — | `{track, levels[]}` |
| POST | `/api/levels/{slug}/completions` | oui | `{program}` | `{stars, blockCount, firstCompletion, newBest, trackCompleted, totalStars, newBadges}` |

Codes d'erreur métier : `invalid_credentials`, `email_taken`, `already_registered`, `invalid_token`,
`invalid_refresh_token`, `level_locked`, `invalid_program`, `too_many_blocks`, `simulation_failed`,
`invalid_password`, `too_many_requests`.

### Programme et validation

Un programme est une liste de blocs (format partagé web / Flutter / serveur) :

```json
[
  { "id": "b1", "k": "loopwhile", "c": "notArr", "body": [
    { "id": "b2", "k": "cond", "c": "trapA", "then": [{ "id": "b3", "k": "jump" }], "other": [{ "id": "b4", "k": "move", "n": 1 }] }
  ] }
]
```

`k` ∈ `move` (`n` 1–9), `left`, `right`, `jump`, `wait` (`n` 1–9), `open`, `read`, `activate`, `zap`, `setvar` (`v` 0–999), `repeat` (`n`, `body`),
`loopwhile` (`c: "notArr"`, `body`), `cond` (`c`, `then`, `other`).

Le client anime l'exécution avec son propre simulateur, puis envoie le programme gagnant. **Le serveur le rejoue**
dans tous les tirages du niveau (`api/src/Game/Simulator.php`) et calcule les étoiles lui-même : une progression ne
peut pas être falsifiée. Les règles existent donc en deux exemplaires à garder identiques :
`api/src/Game/Simulator.php` et `web/src/game/engine.ts` (et plus tard la version Dart).

### Contenu des niveaux

Les niveaux sont décrits dans `api/content/tutorial.json` (carte, blocs autorisés, tirages, textes, indices,
objectifs déclaratifs) et servis par `/api/levels`. Modifier le fichier puis relancer `app:content:load`
(sans risque : la progression des joueurs est conservée). L'app Flutter n'aura pas de contenu en dur.

Déblocage : un niveau s'ouvre quand le précédent, ou un niveau plus loin du même parcours, est réussi (vérifié aussi par le serveur).

## Déploiement (hébergement mutualisé o2switch)

Racine web : `~/playbipcode.com/public` ; dépôt cloné dans `~/bip-code`.
`/api/*` est servi par Symfony (point d'entrée `deploy/index.php`), tout le reste par le build React (`deploy/.htaccess`).

Première installation, sur le serveur :
1. Créer une base MySQL et son utilisateur (cPanel → Bases de données MySQL).
2. `git clone https://github.com/NikolozMamyan/bip-code.git ~/bip-code`
3. `cp ~/bip-code/deploy/env.prod.example ~/bip-code/api/.env.local` puis le remplir (secret, base).

À chaque mise en ligne :
1. Sur le poste de dev : `git push`.
2. Sur le serveur : `bash ~/bip-code/deploy/deploy.sh` (git pull, composer, migrations, niveaux, cache, build et copie du front).

Points de vigilance et retour arrière : [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
