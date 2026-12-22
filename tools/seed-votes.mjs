import { randomInt } from 'node:crypto';

if (process.argv.length > 3 || (process.argv[2] && process.argv[2] !== '--test')) {
    throw new Error('Utilisation : node tools/seed-votes.mjs [--test]');
}

const port = process.argv[2] === '--test' ? 8190 : 8090;
const base = `http://localhost:${port}`;
const awards = ['or', 'cringe', 'kong', 'jaquette', 'nanarvet'];
const maximum = 3;
let total = 0;

async function seedUser(id) {
    let cookie = '';
    async function request(path, options = {}) {
        const response = await fetch(base + path, {
            ...options,
            redirect: 'manual',
            headers: { ...options.headers, Cookie: cookie },
        });
        const session = response.headers.getSetCookie().find((value) => value.startsWith('NANARDIVOTE='));
        if (session) cookie = session.split(';')[0];
        return response;
    }

    const login = await request('/login');
    if (login.status !== 302) throw new Error(`Connexion impossible pour ${id} : HTTP ${login.status}`);
    const authorization = new URL(login.headers.get('location'));
    if (authorization.origin !== 'http://localhost:8091' ||
        authorization.pathname !== '/oauth2/authorize' ||
        authorization.searchParams.get('client_id') !== 'local' ||
        authorization.searchParams.get('redirect_uri') !== 'http://localhost:8090/callback' ||
        !authorization.searchParams.get('state')) {
        throw new Error('Le site ne semble pas utiliser le faux Discord local attendu.');
    }
    const callback = await request(`/callback?${new URLSearchParams({ code: id, state: authorization.searchParams.get('state') })}`);
    if (callback.status !== 303) throw new Error(`Connexion impossible pour ${id} : HTTP ${callback.status}`);
    const response = await request('/');
    if (!response.ok) throw new Error(`Lecture des votes impossible pour ${id} : HTTP ${response.status}`);
    const html = await response.text();
    const csrf = html.match(/<meta name="csrf" content="(\w+)">/)?.[1];
    if (!csrf || !html.includes(`Votant ${String(Number(id) - 199).padStart(2, '0')}`)) {
        throw new Error(`Connexion au compte fictif ${id} impossible.`);
    }
    if (!html.includes('id="clear-my-votes-button"')) {
        throw new Error('Le scrutin est clos : aucun vote ne peut être ajouté.');
    }

    const counts = Object.fromEntries(awards.map((award) => {
        const match = html.match(new RegExp(`data-award="${award}"[^>]*>.*?<strong>(\\d+)</strong>/(\\d+)`));
        if (!match || Number(match[2]) !== maximum) throw new Error(`Quota introuvable ou inattendu pour ${award}.`);
        return [award, Number(match[1])];
    }));
    const available = [...html.matchAll(/<form class="card" data-film="([^"]+)"[\s\S]*?<\/form>/g)]
        .filter(([card]) => !/\bchecked\b/.test(card))
        .map(([, film]) => film);
    for (let i = available.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [available[i], available[j]] = [available[j], available[i]];
    }

    let added = 0;
    for (const film of available.slice(0, randomInt(15, 31))) {
        const eligible = awards.filter((award) => counts[award] < maximum);
        const award = eligible.length && randomInt(2) === 0 ? eligible[randomInt(eligible.length)] : null;
        const vote = await request('/api/vote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
            body: JSON.stringify({ film, award, rating: randomInt(1, 11) }),
        });
        if (!vote.ok) throw new Error(`Vote pour ${id}, ${film} : HTTP ${vote.status} ${await vote.text()}`);
        if (award) counts[award]++;
        added++;
    }
    total += added;
    console.log(`Votant ${String(Number(id) - 199).padStart(2, '0')} : ${added} vote(s) ajouté(s)`);
}

for (let id = 200; id < 220; id++) await seedUser(String(id));
console.log(`${total} vote(s) ajouté(s) pour 20 comptes fictifs.`);
