# Nanardi Vote

Vote en ligne pour les films du [nanardi](https://zrenard.com/nanardi/) qui n'ont pas encore d'award, en vue du Nanardor 2026.

- Connexion avec Discord, un vote par compte et par film, modifiable jusqu'à la clôture.
- Pour chaque film : un award (Ninja d'Or, Cringe, Un petit truc en plus, CarJaquette, Nanarvet), une note de 1 à 10, ou les deux. Chaque personne peut donner un même award à 3 films au maximum (`Ballot::MAX_PER_AWARD`).
- Le filtre « Seulement les films sans vote » masque un film une fois l'award et la note donnés. Un film qui n'a que l'un des deux reste affiché. Désactivez le filtre pour modifier un vote complet.
- La liste de vote peut être triée par nom, date de visionnage ou note personnelle ; par défaut, les films sont triés du plus ancien au plus récent. Les films sans date ou sans note sont placés en dernier.
- Résultats visibles en direct par les admins, et par tout le monde une fois le vote clos. Les votants peuvent effacer tous leurs votes tant que le scrutin est ouvert; les admins peuvent effacer tous les votes après confirmation.
- Chaque personne connectée retrouve ses films avec award sous le palmarès, regroupés par catégorie ; ils restent visibles même avant la clôture du scrutin.
- Les admins peuvent consulter les participants ayant voté et, pour chaque award, leur film choisi le mieux noté, même après la clôture ; ces détails individuels ne sont pas publics. À note égale ou absente, le film au plus petit identifiant est affiché.
- Palmarès : l'award le plus voté l'emporte. Dans chaque catégorie, les films à égalité de voix sont signalés « ex æquo » et triés par note moyenne décroissante ; les films sans note viennent ensuite. Les films sont aussi classés par note moyenne.

PHP 8.1+ (extensions `pdo_mysql` et `curl`), MySQL ou MariaDB, Apache avec `mod_rewrite`. Aucun framework.

## Développement

```bash
npm install
podman compose up -d --build
```

Le site est sur <http://localhost:8090>. La connexion passe par un faux serveur Discord local qui propose Admin, Alice, Bob, Charlie, Intrus (non-membre du serveur, donc refusé) et vingt comptes fictifs « Votant 01 » à « Votant 20 ».

```bash
npm test                  # tests, dans un environnement à part (ports 8190-8191) : la base locale n'est pas touchée
node --test tests/vote-filter.test.mjs # test du filtre, sans serveur
npm run seed:votes        # ajoute des votes aléatoires aux 20 comptes fictifs locaux
podman compose down -v    # arrête tout et efface la base locale
```

Le script de votes nécessite que le site local soit démarré et que le scrutin soit ouvert. Il crée les comptes fictifs à leur première connexion, conserve leurs votes existants et n'affecte pas les autres comptes. Il ne fonctionne qu'avec le faux Discord local et respecte la limite d'awards.

## Ajouter les nouveaux films

Une fois les films ajoutés dans nanardi :

```bash
npm run import
```

La commande lit `../nanardi/index.html`, ajoute au vote les nouveaux films sans award et affiche leur liste. On peut la relancer à tout moment : les films déjà au vote y restent, même après avoir reçu leur award dans nanardi, et les votes sont conservés.

Pour mettre le site à jour, committer les fichiers générés puis les pousser sur `main` : le déploiement est automatique après validation. La base de données n'est pas concernée.

Pour repartir de zéro l'année suivante, supprimer `web/data/films.json` avant de lancer la commande.

## Mise en production

1. Sur le [portail développeur Discord](https://discord.com/developers/applications), créer une application. Dans **OAuth2**, ajouter l'URL de redirection `{base_url}/callback` et noter le Client ID et le Client Secret.
2. Exécuter `database/schema.sql` une fois dans la base, par exemple avec Adminer. Les tables sont préfixées `nanardvote_` et peuvent cohabiter avec celles du bingo. Les déploiements ne modifient pas la base.
3. Dans GitHub, sous **Settings > Secrets and variables > Actions**, créer les secrets suivants :

   | Secret | Valeur |
   | --- | --- |
   | `SFTP_SERVER` | Nom d'hôte SFTP, sans protocole ni chemin |
   | `SFTP_USERNAME` | Identifiant SFTP |
   | `SFTP_PASSWORD` | Mot de passe SFTP |
   | `SFTP_HOST_FINGERPRINTS` | Empreintes SHA256 vérifiées des clés SSH du serveur, séparées par des virgules |
   | `APP_BASE_URL` | URL HTTPS du site, par exemple `https://example.com/nanardor` |
   | `DB_DSN` | DSN PDO MySQL, par exemple `mysql:host=localhost;dbname=nanardivote;charset=utf8mb4` |
   | `DB_USERNAME` | Utilisateur de la base |
   | `DB_PASSWORD` | Mot de passe de la base |
   | `DISCORD_CLIENT_ID` | Identifiant numérique de l'application Discord |
   | `DISCORD_CLIENT_SECRET` | Secret de l'application Discord |
   | `DISCORD_GUILD_ID` | Facultatif : identifiant numérique du serveur Discord autorisé ; absent, tout compte peut voter |
   | `ADMIN_IDS` | Identifiants Discord numériques des admins, séparés par des virgules |

   Pour copier un identifiant Discord : activer le mode développeur dans Discord, puis clic droit sur le serveur ou la personne.

   Pour les empreintes SFTP, consulter l'hébergeur ou relever les clés avec `ssh-keyscan -p 22 serveur | ssh-keygen -lf - -E sha256`, puis vérifier chaque empreinte auprès de l'hébergeur par un canal fiable avant de l'ajouter au secret.
4. Le workflow valide les pull requests et les pushes sur `main`. Après réussite des tests, il génère `config.php` depuis les secrets et déploie `web/`, `.htaccess` compris, vers `www/nanardor/` dans le répertoire de connexion SFTP (port 22). Il vérifie la clé du serveur et ne supprime pas les fichiers distants obsolètes.
5. Pour redéployer après une modification des secrets, lancer **CI et déploiement** depuis l'onglet **Actions**, sur la branche `main`.

Pour un déploiement manuel, copier `config/config.example.php` vers `web/config.php` (ignoré par git), le compléter, puis envoyer le contenu de `web/` sur le serveur.

Le vote est ouvert dès l'installation. Les admins le closent ou le rouvrent depuis la page **Résultats**.
