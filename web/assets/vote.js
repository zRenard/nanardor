const base = document.querySelector('meta[name=base]').content;
const csrf = document.querySelector('meta[name=csrf]').content;
const cards = [...document.querySelectorAll('.card')];
const cardsContainer = document.querySelector('.cards');
const sortFilms = document.querySelector('#sort-films');
const onlyMissing = document.querySelector('#only-missing');
const progress = document.querySelector('#progress');
const quota = document.querySelector('.quota');
const clearMyVotesButton = document.querySelector('#clear-my-votes-button');
const clearMyVotesDialog = document.querySelector('#clear-my-votes-dialog');
let awardFilter = null; // award dont on n'affiche que les films, ou null

clearMyVotesButton?.addEventListener('click', () => clearMyVotesDialog.showModal());

// Lecture directe des cases : FormData ignore les champs désactivés (vote clos).
function readVote(card) {
    const rating = card.querySelector('[name=rating]:checked');
    return {
        award: card.querySelector('[name=award]:checked')?.value ?? null,
        rating: rating ? Number(rating.value) : null,
    };
}

const isVoted = ({ award, rating }) => award !== null || rating !== null;

function sortCards() {
    const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
    const sorted = [...cards].sort((a, b) => {
        switch (sortFilms.value) {
            case 'name':
                return collator.compare(a.dataset.title, b.dataset.title);
            case 'date-asc':
            case 'date-desc': {
                const first = a.dataset.date;
                const second = b.dataset.date;
                if (!first || !second) return Number(!first) - Number(!second);
                return first.localeCompare(second) * (sortFilms.value === 'date-desc' ? -1 : 1);
            }
            case 'rating-asc':
            case 'rating-desc': {
                const first = readVote(a).rating;
                const second = readVote(b).rating;
                if (first === null || second === null) return Number(first === null) - Number(second === null);
                return (first - second) * (sortFilms.value === 'rating-desc' ? -1 : 1);
            }
            default:
                return 0;
        }
    });
    const focused = document.activeElement;
    const focusedCard = cards.find((card) => card.contains(focused));
    cardsContainer.append(...sorted);
    if (focusedCard && !focusedCard.hidden) focused.focus({ preventScroll: true });
}

// Plus rien à faire sur ce film : noté, et doté d'un award ou sans award encore disponible
// (ils ont tous atteint leur limite).
function isComplete(card) {
    const { award, rating } = readVote(card);
    const awardLeft = [...card.querySelectorAll('[name=award]')].some((input) => !input.disabled);
    return rating !== null && (award !== null || !awardLeft);
}

function refreshCard(card) {
    const vote = readVote(card);
    card.classList.toggle('voted', isVoted(vote));
    card.querySelector('output').textContent = vote.rating ? `${vote.rating}/10` : '';
    card.querySelectorAll('.stars label').forEach((star, i) => star.classList.toggle('on', i < vote.rating));
    const clear = card.querySelector('.clear');
    if (clear) clear.hidden = !isVoted(vote);
}

// Un award déjà donné au nombre maximum de films ne peut plus être choisi ailleurs.
function refreshQuota() {
    if (!quota) return;
    const max = Number(quota.dataset.max);
    for (const item of quota.querySelectorAll('[data-award]')) {
        const award = item.dataset.award;
        const count = cards.filter((card) => readVote(card).award === award).length;
        item.querySelector('strong').textContent = count;
        item.classList.toggle('full', count >= max);
        for (const input of document.querySelectorAll(`.card [name=award][value=${award}]`)) {
            input.disabled = count >= max && !input.checked;
            input.closest('label').title = input.disabled ? `Déjà donné à ${max} films` : '';
        }
    }
}

function refreshProgress() {
    refreshQuota();
    const done = cards.filter((card) => card.classList.contains('voted')).length;
    progress.value = done;
    document.querySelector('#progress-text').textContent = `${done} film${done > 1 ? 's' : ''} sur ${cards.length}`;
    document.querySelector('#all-done').hidden = done < cards.length;
}

function applyFilter() {
    for (const card of cards) {
        card.hidden = awardFilter
            ? readVote(card).award !== awardFilter
            : onlyMissing.checked && isComplete(card)
            && !card.querySelector('.status').classList.contains('error');
    }
}

// Une seule requête à la fois par film : un vote modifié pendant l'envoi est
// renvoyé ensuite, pour que le dernier choix soit toujours celui enregistré.
async function save(card) {
    if (card.saving) {
        card.dirty = true;
        return;
    }
    card.saving = true;
    const status = card.querySelector('.status');
    status.classList.remove('error');
    status.textContent = 'Enregistrement…';
    try {
        do {
            card.dirty = false;
            const response = await fetch(`${base}/api/vote`, {
                method: 'POST',
                keepalive: true,
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
                body: JSON.stringify({ film: card.dataset.film, ...readVote(card) }),
            });
            if (!response.ok) {
                const { error } = await response.json().catch(() => ({}));
                throw new Error(error ?? 'erreur du serveur');
            }
        } while (card.dirty);
        status.textContent = 'Enregistré ✓';
    } catch (error) {
        status.classList.add('error');
        status.textContent = `Non enregistré : ${error instanceof TypeError ? 'connexion impossible' : error.message}`;
        applyFilter();
    } finally {
        card.saving = false;
    }
}

for (const card of cards) {
    const changed = () => {
        refreshCard(card);
        refreshProgress();
        save(card);
        applyFilter();
        if (sortFilms.value.startsWith('rating-')) sortCards();
    };
    card.addEventListener('submit', (event) => event.preventDefault());
    card.addEventListener('change', changed);
    card.querySelector('.clear')?.addEventListener('click', () => {
        card.querySelectorAll('input').forEach((input) => { input.checked = false; });
        changed();
    });
    refreshCard(card);
}
// Les deux filtres s'excluent : en choisir un désactive l'autre.
function setAwardFilter(award) {
    awardFilter = award;
    for (const button of quota?.querySelectorAll('[data-award]') ?? []) {
        button.setAttribute('aria-pressed', String(button.dataset.award === award));
    }
    if (award) onlyMissing.checked = false;
    applyFilter();
}

quota?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-award]');
    if (button) setAwardFilter(awardFilter === button.dataset.award ? null : button.dataset.award);
});
onlyMissing.addEventListener('change', () => {
    if (onlyMissing.checked) setAwardFilter(null);
    else applyFilter();
});
sortFilms.addEventListener('change', sortCards);
refreshProgress();
sortCards();
