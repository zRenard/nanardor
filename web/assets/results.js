const base = document.querySelector('meta[name=base]').content;
const nanardi = document.querySelector('meta[name=nanardi]').content;
const viewButtons = [...document.querySelectorAll('[data-results-view]')];
let podiumOnly = true;
let latestResults = null;

function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
}

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`;

function poster(film) {
    if (!film.poster) return '';
    const img = el('img');
    img.src = `${base}/assets/posters/${film.id}.webp`;
    img.alt = `${film.title} sur le site du Nanardi`;
    const link = el('a', 'poster', img);
    link.href = `${nanardi}?film=${film.id}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = 'Voir sur le site du Nanardi';
    return link;
}

function render({ voters, awards, films, voterAwards }) {
    latestResults = { voters, awards, films, voterAwards };
    document.querySelector('#voters').textContent = voters ? plural(voters, 'votant') : "Aucun vote pour l'instant.";

    const groups = Object.entries(awards).map(([key, award]) => {
        const winners = films
            .filter((film) => film.winners.includes(key))
            .sort((a, b) => b.awards[key] - a.awards[key] || (b.average ?? 0) - (a.average ?? 0));
        const visible = podiumOnly ? winners.slice(0, 3) : winners;
        const items = visible.map((film) => {
            const tied = winners.some((other) => other !== film && other.awards[key] === film.awards[key]);
            const tie = tied ? `, ex æquo (${film.average === null ? 'non noté' : `${film.average.toLocaleString('fr-FR')}/10`})` : '';
            return el('li', '', poster(film),
                el('span', '', el('strong', '', film.title), el('br'), `${film.awards[key]} voix${tie}`));
        });
        return el('section', `palmares-group award-${key}`,
            el('h2', '', `${award.icon} ${award.label}`),
            items.length ? el('ul', '', ...items) : el('p', 'small', 'Aucun film'));
    });
    document.querySelector('#palmares').replaceChildren(...groups);

    let ratedFilms = films.filter((film) => film.ratings > 0);
    if (podiumOnly) ratedFilms = ratedFilms.slice(0, 3);
    const ranking = ratedFilms.map((film) => {
        const chips = Object.entries(film.awards).map(([key, count]) => {
            const chip = el('span', `chip award-${key}`, `${awards[key].icon} ${count}`);
            chip.title = awards[key].label;
            return chip;
        });
        return el('li', '', poster(film),
            el('span', 'grow', el('strong', '', film.title), el('br'), ...chips),
            el('span', 'score', el('strong', '', film.average.toLocaleString('fr-FR')), '/10', el('br'),
                el('span', 'small', plural(film.ratings, 'note'))));
    });
    document.querySelector('#ranking').replaceChildren(...ranking);

    const voterAwardsContainer = document.querySelector('#voter-awards');
    if (voterAwardsContainer && voterAwards) {
        document.querySelector('#voter-awards-count').textContent = plural(voterAwards.length, 'votant');
        const filmsById = new Map(films.map((film) => [film.id, film]));
        const people = voterAwards.map((voter) => {
            const categories = Object.entries(awards).map(([key, award]) => {
                const chosen = voter.awards[key];
                const film = chosen ? filmsById.get(chosen.film) : null;
                const title = chosen ? film?.title ?? `Film indisponible (${chosen.film})` : 'Aucun film';
                const rating = chosen ? (chosen.rating === null ? 'Non noté' : `${chosen.rating}/10`) : '';
                return el('div', `voter-category award-${key}`,
                    el('dt', '', `${award.icon} ${award.label}`),
                    el('dd', '', film ? poster(film) : '',
                        el('span', '', el('strong', '', title), ...(rating ? [el('br'), rating] : []))));
            });
            return el('article', 'voter-awards-card',
                el('h3', '', voter.name), el('dl', 'voter-categories', ...categories));
        });
        voterAwardsContainer.replaceChildren(...(people.length ? people : [el('p', 'notice', 'Aucun votant pour le moment.')]));
    }
}

for (const button of viewButtons) {
    button.addEventListener('click', () => {
        podiumOnly = button.dataset.resultsView === 'podium';
        for (const viewButton of viewButtons) {
            viewButton.setAttribute('aria-pressed', String(viewButton === button));
        }
        if (latestResults) render(latestResults);
    });
}

async function refresh() {
    try {
        const response = await fetch(`${base}/api/resultats`);
        if (response.status === 403) {
            // Vote rouvert ou session expirée : la page n'a plus les droits, on la recharge.
            location.reload();
            return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        render(data);
        if (data.open) setTimeout(refresh, 4000);
    } catch (error) {
        console.error(error);
        setTimeout(refresh, 10000);
    }
}

refresh();
