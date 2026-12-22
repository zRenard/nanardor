// Parcours complet, lancé par tests/run.sh dans un environnement jetable.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const BASE = process.env.BASE_URL;
if (!BASE) {
    // Jamais par défaut sur le site de développement : ces tests modifient la base.
    console.error('Lancez les tests avec npm test, qui crée un environnement à part.');
    process.exit(1);
}
const FILM = 'tt0105643'; // Troll 2
const films = JSON.parse(fs.readFileSync(new URL('../web/data/films.json', import.meta.url)));
const execFileAsync = promisify(execFile);

class Client {
    cookie = '';
    csrf = '';

    async request(path, options = {}) {
        const response = await fetch(BASE + path, {
            redirect: 'manual', ...options, headers: { ...options.headers, Cookie: this.cookie },
        });
        const cookie = response.headers.getSetCookie().at(-1);
        if (cookie) this.cookie = cookie.split(';')[0];
        return response;
    }

    async page(path) {
        const html = await (await this.request(path)).text();
        this.csrf = html.match(/name="csrf" content="(\w+)"/)[1];
        return html;
    }

    async login(discordId) {
        const authorize = new URL((await this.request('/login')).headers.get('location'));
        const state = authorize.searchParams.get('state');
        await this.request(`/callback?code=${discordId}&state=${state}`);
        return this.page('/');
    }

    vote(body, csrf = this.csrf) {
        return this.request('/api/vote', { method: 'POST', body: JSON.stringify(body), headers: { 'X-CSRF-Token': csrf } });
    }

    setOpen(open) {
        return this.request('/admin/statut', { method: 'POST', body: new URLSearchParams({ csrf: this.csrf, open }) });
    }

    clearVotes(csrf = this.csrf) {
        return this.request('/admin/effacer-votes', { method: 'POST', body: new URLSearchParams({ csrf }) });
    }

    clearMyVotes(csrf = this.csrf) {
        return this.request('/vote/effacer', { method: 'POST', body: new URLSearchParams({ csrf }) });
    }

    async film() {
        const { films } = await (await this.request('/api/resultats')).json();
        return films.find(({ id }) => id === FILM);
    }
}

const login = async (id) => {
    const client = new Client();
    client.home = await client.login(id);
    return client;
};

const admin = await login('100');
const alice = await login('101');
const bob = await login('102');
await admin.setOpen('1');
for (const client of [admin, alice, bob]) await client.vote({ film: FILM, award: null, rating: null });

test('la page de vote propose tous les films', () => {
    assert.equal(alice.home.match(/data-film=/g).length, films.length);
    assert.match(alice.home, /id="sort-films"/);
    assert.match(alice.home, /value="date-asc" selected/);
    assert.match(alice.home, /value="rating-desc">Ma note/);
    assert.match(alice.home, /data-title="[^"]+" data-date="/);
});

test('les compteurs d\'awards sont calculés par le serveur', async () => {
    const [a, b] = films.filter(({ id }) => id !== FILM).map(({ id }) => id);
    const fresh = await login('104');
    await fresh.vote({ film: a, award: 'kong' });
    await fresh.vote({ film: b, award: 'kong', rating: 4 });
    const html = await fresh.page('/');
    assert.match(html, /data-award="kong"[^>]*>.*?<strong>2<\/strong>\/3/);
    assert.match(html, /data-award="or"[^>]*>.*?<strong>0<\/strong>\/3/);
    assert.match(html, /assets\/vote\.js\?v=\d+/);
});

test('un non-membre du serveur Discord est refusé', async () => {
    const intrus = new Client();
    const html = await intrus.login('103');
    assert.match(html, /réservé aux membres/);
    assert.equal((await intrus.vote({ film: FILM, award: 'or', rating: 5 })).status, 401);
});

test('un retour OAuth avec un mauvais état est refusé', async () => {
    const client = new Client();
    await client.request('/login');
    await client.request('/callback?code=100&state=faux');
    assert.match(await client.page('/'), /La connexion a expiré/);
});

test('un code Discord invalide est signalé', async () => {
    const client = new Client();
    assert.match(await client.login('999'), /connexion à Discord a échoué/);
});

test('les votes invalides ou sans jeton CSRF sont rejetés', async () => {
    assert.equal((await alice.vote({ film: FILM, award: 'or', rating: 5 }, 'faux')).status, 403);
    for (const body of [{ film: 'tt0', award: 'or' }, { film: FILM, award: 'oscar' }, { film: FILM, rating: 11 },
        { film: FILM, rating: 0 }, { film: FILM, rating: 7.5 }, { film: FILM, rating: '7' }, { film: [FILM] }, null]) {
        assert.equal((await alice.vote(body)).status, 422, JSON.stringify(body));
    }
});

test('votes, modification, égalité et effacement', async () => {
    await alice.vote({ film: FILM, award: 'cringe', rating: 3 });
    await alice.vote({ film: FILM, award: 'or', rating: 9 });
    await bob.vote({ film: FILM, award: 'cringe', rating: 6 });
    let film = await admin.film();
    assert.deepEqual(film.awards, { or: 1, cringe: 1 });
    assert.deepEqual(film.winners.sort(), ['cringe', 'or']);
    assert.equal(film.average, 7.5);

    await admin.vote({ film: FILM, award: 'or', rating: null });
    film = await admin.film();
    assert.deepEqual(film.winners, ['or']);
    assert.equal(film.ratings, 2);

    await bob.vote({ film: FILM, award: null, rating: null });
    film = await admin.film();
    assert.deepEqual(film.awards, { or: 2 });
    assert.equal(film.average, 9);
});

test('chaque personne voit ses propres votes sur la page des résultats même pendant le vote', async () => {
    const [awardOnly, ratingOnly, bobFilm] = films.filter(({ id }) => id !== FILM).map(({ id }) => id);
    await alice.vote({ film: awardOnly, award: 'kong' });
    await alice.vote({ film: ratingOnly, rating: 7 });
    await bob.vote({ film: bobFilm, award: 'cringe', rating: 4 });

    const response = await alice.request('/resultats');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const html = await response.text();
    const personal = html.match(/<section class="personal-votes-section"[\s\S]*?<\/section>/)[0];
    assert.match(personal, /Mes votes \(2\)/);
    assert.match(personal, new RegExp(`data-film="${FILM}"`));
    assert.match(personal, new RegExp(`data-film="${awardOnly}"`));
    assert.doesNotMatch(personal, new RegExp(`data-film="${ratingOnly}"`));
    assert.doesNotMatch(personal, new RegExp(`data-film="${bobFilm}"`));
    assert.match(personal, /Non noté/);
    assert.doesNotMatch(personal, /Aucun award/);
    const category = (name) => personal.match(new RegExp(`<div class="palmares-group ${name}">[\\s\\S]*?</div>`))[0];
    assert.match(category('award-or'), new RegExp(`data-film="${FILM}"`));
    assert.match(category('award-kong'), new RegExp(`data-film="${awardOnly}"`));
    assert.match(html, /Le palmarès sera révélé ici à la clôture/);
    assert.equal((await alice.request('/api/resultats')).status, 403);
    const bobPage = await bob.page('/resultats');
    assert.match(bobPage, new RegExp(`data-film="${bobFilm}"`));
    assert.doesNotMatch(bobPage, new RegExp(`data-film="${awardOnly}"`));
    const visitor = new Client();
    assert.doesNotMatch(await visitor.page('/resultats'), /id="my-votes"/);

    await bob.vote({ film: bobFilm, award: null, rating: 4 });
    const onlyRating = await bob.page('/resultats');
    assert.match(onlyRating, /Mes votes \(0\)/);
    assert.match(onlyRating, /Vous n'avez pas encore attribué d'award/);
    assert.doesNotMatch(onlyRating, new RegExp(`data-film="${bobFilm}"`));
    const votePage = await bob.page('/');
    const bobCard = votePage.match(new RegExp(`<form class="card" data-film="${bobFilm}"[\\s\\S]*?</form>`))[0];
    assert.match(bobCard, /name="rating" value="4"[^>]* checked/);
    await alice.vote({ film: awardOnly, award: null, rating: null });
    await alice.vote({ film: ratingOnly, award: null, rating: null });
    await bob.vote({ film: bobFilm, award: null, rating: null });
    assert.match(await bob.page('/resultats'), /Vous n'avez pas encore voté/);
});

test('les choix individuels sont visibles seulement par les admins', async () => {
    const visitor = new Client();
    const [first, second] = films.filter(({ id }) => id !== FILM).map(({ id }) => id).sort();
    await alice.vote({ film: first, award: 'or', rating: 10 });
    await alice.vote({ film: second, award: 'or', rating: 10 });
    assert.equal((await bob.vote({ film: FILM, rating: 6 })).status, 200);
    const response = await admin.request('/api/resultats');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const result = await response.json();
    const aliceVotes = result.voterAwards.find(({ name }) => name === 'Alice');
    const bobVotes = result.voterAwards.find(({ name }) => name === 'Bob');
    assert.deepEqual(aliceVotes.awards.or, { film: first, rating: 10 }, 'meilleure note, identifiant départageant les égalités');
    assert.deepEqual(result.voterAwards.find(({ name }) => name === 'Admin').awards.or, { film: FILM, rating: null });
    assert.deepEqual(bobVotes.awards, {}, 'un participant ayant seulement noté un film est inclus');
    const adminPage = await admin.page('/resultats');
    assert.ok(adminPage.indexOf('id="palmares"') < adminPage.indexOf('id="my-votes"'));
    assert.ok(adminPage.indexOf('id="my-votes"') < adminPage.indexOf('id="ranking"'));
    assert.match(adminPage, /<details class="voter-awards-panel">/);
    assert.match(adminPage, /id="voter-awards-count"/);
    assert.match(adminPage, /id="voter-awards"/);
    assert.doesNotMatch(await alice.page('/resultats'), /id="voter-awards"/);
    assert.equal((await alice.request('/api/resultats')).status, 403);
    assert.equal((await visitor.request('/api/resultats')).status, 403);

    await bob.vote({ film: FILM, award: 'cringe', rating: 6 });
    await bob.vote({ film: first, award: 'cringe', rating: null });
    const updated = await (await admin.request('/api/resultats')).json();
    assert.deepEqual(updated.voterAwards.find(({ name }) => name === 'Bob').awards.cringe, { film: FILM, rating: 6 });
    await alice.vote({ film: first, award: null, rating: null });
    await alice.vote({ film: second, award: null, rating: null });
    await bob.vote({ film: FILM, award: null, rating: null });
    await bob.vote({ film: first, award: null, rating: null });
    const cleared = await (await admin.request('/api/resultats')).json();
    assert.equal(cleared.voterAwards.some(({ name }) => name === 'Bob'), false);
});

test('résultats secrets pendant le vote, publics à la clôture', async () => {
    const visitor = new Client();
    assert.equal((await alice.request('/api/resultats')).status, 403);
    assert.equal((await visitor.request('/api/resultats')).status, 403);
    assert.equal((await alice.setOpen('0')).status, 403);
    const openAdminPage = await admin.page('/resultats');
    assert.match(openAdminPage, /id="close-ballot-dialog"/);
    assert.match(openAdminPage, /Confirmer la clôture/);

    await admin.setOpen('0');
    const closedAdminPage = await admin.page('/resultats');
    assert.doesNotMatch(closedAdminPage, /id="close-ballot-dialog"/);
    assert.match(closedAdminPage, /Rouvrir le vote/);
    assert.match(closedAdminPage, /data-results-view="podium" aria-pressed="true">Podium seulement/);
    assert.match(closedAdminPage, /data-results-view="complete" aria-pressed="false">Classement complet/);
    assert.equal((await bob.clearMyVotes()).status, 303, 'un votant ne peut pas effacer après clôture');
    const closedVotePage = await bob.page('/');
    assert.match(closedVotePage, /Le vote est clos, vous ne pouvez plus modifier vos votes/);
    assert.match(closedVotePage, /id="sort-films"/);
    const publicResponse = await visitor.request('/api/resultats');
    assert.equal(publicResponse.status, 200);
    assert.equal(Object.hasOwn(await publicResponse.json(), 'voterAwards'), false);
    assert.equal(Object.hasOwn(await (await alice.request('/api/resultats')).json(), 'voterAwards'), false);
    assert.doesNotMatch(await visitor.page('/resultats'), /id="voter-awards"/);
    const closedAlicePage = await alice.page('/resultats');
    assert.match(closedAlicePage, /id="my-votes"/);
    assert.match(closedAlicePage, new RegExp(`data-film="${FILM}"`));
    assert.ok(closedAlicePage.indexOf('id="palmares"') < closedAlicePage.indexOf('id="my-votes"'));
    assert.ok(closedAlicePage.indexOf('id="my-votes"') < closedAlicePage.indexOf('id="ranking"'));
    assert.ok(Array.isArray((await (await admin.request('/api/resultats')).json()).voterAwards));
    assert.equal((await bob.vote({ film: FILM, award: 'kong', rating: 1 })).status, 409);
    await admin.setOpen('1');
    assert.equal((await bob.vote({ film: FILM, award: 'kong', rating: 1 })).status, 200);
});

test('un award est limité à 3 films par personne', async () => {
    const [a, b, c, d] = films.filter(({ id }) => id !== FILM).map(({ id }) => id);
    for (const film of [a, b, c]) assert.equal((await alice.vote({ film, award: 'nanarvet', rating: 2 })).status, 200);
    const refused = await alice.vote({ film: d, award: 'nanarvet', rating: 2 });
    assert.equal(refused.status, 409);
    assert.match((await refused.json()).error, /Nanarvet.*3 films/);
    assert.equal((await bob.vote({ film: d, award: 'nanarvet' })).status, 200, 'la limite est propre à chaque votant');
    assert.equal((await alice.vote({ film: a, award: 'nanarvet', rating: 9 })).status, 200, 'changer la note reste possible');
    assert.equal((await alice.vote({ film: d, award: 'or' })).status, 200, 'les autres awards restent libres');
    await alice.vote({ film: a, award: null, rating: null });
    assert.equal((await alice.vote({ film: d, award: 'nanarvet' })).status, 200, 'une place libérée peut être reprise');
    assert.equal((await alice.vote({ film: a, award: 'nanarvet' })).status, 409);
});

test('un votant peut effacer ses votes sans toucher à ceux des autres', async () => {
    const page = await alice.page('/');
    assert.match(page, /id="clear-my-votes-dialog"/);
    assert.match(page, /Les votes des autres participants ne seront pas modifiés/);
    assert.match(page, /\bchecked\b/);

    assert.equal((await alice.clearMyVotes('faux')).status, 403);
    assert.equal((await alice.clearMyVotes()).status, 303);
    assert.doesNotMatch(await alice.page('/'), /\bchecked\b/);
    assert.match(await bob.page('/'), /\bchecked\b/);
});

test('la génération locale conserve les votes existants et respecte les quotas', async () => {
    const fictif = await login('200');
    assert.equal((await fictif.vote({ film: FILM, award: 'or', rating: 10 })).status, 200);
    const bobBefore = await bob.page('/');
    const card = (html) => html.match(new RegExp(`<form class="card" data-film="${FILM}"[\\s\\S]*?</form>`))[0];

    await execFileAsync(process.execPath, ['tools/seed-votes.mjs', '--test']);
    const firstPage = await fictif.page('/');
    const ratings = [...firstPage.matchAll(/name="rating" value="\d+"[^>]* checked/g)];
    assert.ok(ratings.length >= 16 && ratings.length <= 31);
    await execFileAsync(process.execPath, ['tools/seed-votes.mjs', '--test']);
    assert.equal(card(await bob.page('/')), card(bobBefore));
    const html = await fictif.page('/');
    assert.match(card(html), /name="award" value="or" checked/);
    assert.match(card(html), /name="rating" value="10"[^>]* checked/);
    const quotas = [...html.matchAll(/data-award="[^"]+"[^>]*>.*?<strong>(\d+)<\/strong>\/3/g)];
    assert.equal(quotas.length, 5);
    assert.ok(quotas.every(([, count]) => Number(count) <= 3));
    const result = await (await admin.request('/api/resultats')).json();
    assert.ok(result.voters >= 20);
});

test('seul un admin peut effacer tous les votes après confirmation', async () => {
    const adminPage = await admin.page('/resultats');
    assert.match(adminPage, /id="delete-votes-dialog"/);
    assert.match(adminPage, /Confirmer l’effacement/);
    assert.doesNotMatch(await alice.page('/resultats'), /id="delete-votes-dialog"/);

    assert.equal((await alice.clearVotes()).status, 403);
    assert.equal((await admin.clearVotes('faux')).status, 403);
    assert.equal((await admin.clearVotes()).status, 303);
    const result = await (await admin.request('/api/resultats')).json();
    assert.equal(result.voters, 0);
    assert.ok(result.films.every(({ awards, ratings }) =>
        Object.keys(awards).length === 0 && ratings === 0));
});

test('les fichiers internes ne sont pas servis', async () => {
    for (const path of ['/src/ballot.php', '/views/vote.php', '/data/films.json', '/config.php']) {
        assert.equal((await fetch(BASE + path)).status, 403, path);
    }
});
