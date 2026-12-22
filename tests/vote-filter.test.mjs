import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = fs.readFileSync(new URL('../web/assets/vote.js', import.meta.url), 'utf8');

function element() {
    const classes = new Set();
    const listeners = {};
    return {
        hidden: false,
        textContent: '',
        classList: {
            add: (name) => classes.add(name),
            remove: (name) => classes.delete(name),
            contains: (name) => classes.has(name),
            toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name),
        },
        addEventListener: (name, handler) => { listeners[name] = handler; },
        dispatch: (name) => listeners[name](),
    };
}

function card(id) {
    const result = element();
    const status = element();
    const output = element();
    const clear = element();
    const inputs = [
        { name: 'award', value: 'or', checked: false },
        { name: 'rating', value: '5', checked: false },
    ];
    result.dataset = { film: id };
    result.inputs = inputs;
    result.status = status;
    result.clear = clear;
    result.contains = () => false;
    result.querySelector = (selector) => ({
        '[name=award]:checked': inputs.find((input) => input.name === 'award' && input.checked),
        '[name=rating]:checked': inputs.find((input) => input.name === 'rating' && input.checked),
        output,
        '.clear': clear,
        '.status': status,
    })[selector];
    result.querySelectorAll = (selector) => ({
        input: inputs,
        '[name=award]': inputs.filter((input) => input.name === 'award'),
    })[selector] ?? [];
    return result;
}

test('le filtre suit les votes et laisse visibles les erreurs d’enregistrement', async () => {
    const cards = [card('first'), card('second')];
    const onlyMissing = element();
    const progress = element();
    const progressText = element();
    const allDone = element();
    const sortFilms = element();
    sortFilms.value = 'original';
    const cardsContainer = { append: () => {} };
    const pending = [];
    const document = {
        querySelectorAll: () => cards,
        querySelector: (selector) => ({
            'meta[name=base]': { content: '' },
            'meta[name=csrf]': { content: 'token' },
            '#only-missing': onlyMissing,
            '#progress': progress,
            '#progress-text': progressText,
            '#all-done': allDone,
            '#sort-films': sortFilms,
            '.cards': cardsContainer,
        })[selector],
    };
    vm.runInNewContext(script, {
        document,
        fetch: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    });

    onlyMissing.checked = true;
    onlyMissing.dispatch('change');
    cards[0].inputs[0].checked = true;
    cards[0].dispatch('change');
    assert.equal(cards[0].hidden, false, 'award seul : la carte reste');
    pending.shift().resolve({ ok: true });
    await new Promise(setImmediate);
    cards[0].inputs[1].checked = true;
    cards[0].dispatch('change');
    assert.equal(cards[0].hidden, true);
    assert.equal(cards[1].hidden, false);
    pending.shift().resolve({ ok: true });
    await new Promise(setImmediate);

    cards[1].inputs[1].checked = true;
    cards[1].dispatch('change');
    assert.equal(cards[1].hidden, false, 'note seule : la carte reste');
    pending.shift().resolve({ ok: true });
    await new Promise(setImmediate);
    cards[1].inputs[0].checked = true;
    cards[1].dispatch('change');
    assert.equal(cards[1].hidden, true);
    pending.shift().reject(new Error('échec'));
    await new Promise(setImmediate);
    assert.equal(cards[1].hidden, false);
    assert.match(cards[1].status.textContent, /Non enregistré/);
    onlyMissing.dispatch('change');
    assert.equal(cards[1].hidden, false);

    cards[1].clear.dispatch('click');
    assert.equal(cards[1].hidden, false);
    pending.shift().resolve({ ok: true });
    await new Promise(setImmediate);
    onlyMissing.checked = false;
    onlyMissing.dispatch('change');
    assert.equal(cards[0].hidden, false);

    // Plus aucun award disponible pour ce film : la note suffit à le masquer.
    onlyMissing.checked = true;
    cards[1].inputs[0].disabled = true;
    cards[1].inputs[1].checked = true;
    cards[1].dispatch('change');
    assert.equal(cards[1].hidden, true, 'note seule, plus d\'award disponible : la carte disparaît');
    pending.shift().resolve({ ok: true });
    await new Promise(setImmediate);
    cards[1].inputs[0].disabled = false;
    onlyMissing.dispatch('change');
    assert.equal(cards[1].hidden, false, 'un award redevenu disponible fait réapparaître la carte');
});

test('le tri utilise le nom, la date et la note personnelle, y compris après modification', async () => {
    const cards = [card('a'), card('b'), card('c'), card('d')];
    Object.assign(cards[0].dataset, { title: 'Éclair', date: '2024-01-03' });
    Object.assign(cards[1].dataset, { title: 'Zorro', date: '' });
    Object.assign(cards[2].dataset, { title: 'Amour', date: '2023-02-01' });
    Object.assign(cards[3].dataset, { title: 'Bal', date: '2024-01-03' });
    cards[0].inputs[1].value = '8';
    cards[0].inputs[1].checked = true;
    cards[2].inputs[1].value = '3';
    cards[2].inputs[1].checked = true;
    const sortFilms = element();
    sortFilms.value = 'date-asc';
    let order = [...cards];
    const document = {
        querySelectorAll: () => cards,
        querySelector: (selector) => ({
            'meta[name=base]': { content: '' },
            'meta[name=csrf]': { content: 'token' },
            '#only-missing': element(),
            '#progress': element(),
            '#progress-text': element(),
            '#all-done': element(),
            '#sort-films': sortFilms,
            '.cards': { append: (...sorted) => { order = sorted; } },
        })[selector],
    };
    vm.runInNewContext(script, { document, fetch: async () => ({ ok: true }) });
    const ids = () => order.map(({ dataset }) => dataset.film).join('');
    const sort = (value) => { sortFilms.value = value; sortFilms.dispatch('change'); };

    assert.equal(ids(), 'cadb', 'tri initial par date croissante, sans date en dernier');
    sort('name');
    assert.equal(ids(), 'cdab');
    sort('date-desc');
    assert.equal(ids(), 'adcb');
    sort('date-asc');
    assert.equal(ids(), 'cadb');
    sort('rating-desc');
    assert.equal(ids(), 'acbd');
    sort('rating-asc');
    assert.equal(ids(), 'cabd');
    cards[1].inputs[1].value = '10';
    cards[1].inputs[1].checked = true;
    cards[1].dispatch('change');
    assert.equal(ids(), 'cabd');
    sort('rating-desc');
    assert.equal(ids(), 'bacd');
    cards[2].inputs[1].value = '9';
    cards[2].dispatch('change');
    assert.equal(ids(), 'bcad');
    cards[1].clear.dispatch('click');
    assert.equal(ids(), 'cabd');
    sort('original');
    assert.equal(ids(), 'abcd');
    await new Promise(setImmediate);
});
