import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = fs.readFileSync(new URL('../web/assets/results.js', import.meta.url), 'utf8');

class Element {
    children = [];
    listeners = {};
    attributes = {};
    dataset = {};

    constructor(tag) {
        this.tag = tag;
    }

    append(...children) {
        this.children.push(...children);
    }

    replaceChildren(...children) {
        this.children = children;
    }

    addEventListener(event, listener) {
        this.listeners[event] = listener;
    }

    setAttribute(name, value) {
        this.attributes[name] = value;
    }
}

test('le mode podium limite chaque categorie et le classement a trois films', async () => {
    const buttons = ['podium', 'complete'].map((view) => {
        const button = new Element('button');
        button.dataset.resultsView = view;
        button.attributes['aria-pressed'] = String(view === 'podium');
        return button;
    });
    const page = {
        voters: new Element('p'),
        palmares: new Element('div'),
        ranking: new Element('ol'),
        voterAwards: new Element('div'),
        voterAwardsCount: new Element('span'),
    };
    const films = Array.from({ length: 5 }, (_, index) => ({
        id: `film-${index}`,
        title: `Film ${index}`,
        poster: index === 1,
        awards: { or: [4, 4, 4, 3, 2][index], ...([1, 4].includes(index) ? { cringe: index === 1 ? 4 : 2 } : {}) },
        winners: [1, 4].includes(index) ? ['or', 'cringe'] : ['or'],
        ratings: index === 2 ? 0 : 5 - index,
        average: [7, 9.5, null, 8, 6][index],
    }));
    const results = {
        open: false,
        voters: 5,
        awards: {
            or: { icon: '*', label: "Ninja d'Or" },
            cringe: { icon: '!', label: 'Cringe' },
        },
        films,
        voterAwards: [
            { name: 'Alice', awards: { or: { film: 'film-1', rating: 8 }, cringe: { film: 'film-4', rating: null } } },
            { name: 'Bob', awards: {} },
        ],
    };
    const document = {
        querySelector(selector) {
            if (selector === 'meta[name=base]') return { content: '' };
            if (selector === 'meta[name=nanardi]') return { content: '' };
            if (selector === '#voters') return page.voters;
            if (selector === '#palmares') return page.palmares;
            if (selector === '#ranking') return page.ranking;
            if (selector === '#voter-awards') return page.voterAwards;
            if (selector === '#voter-awards-count') return page.voterAwardsCount;
            throw new Error(`Sélecteur inattendu: ${selector}`);
        },
        querySelectorAll(selector) {
            assert.equal(selector, '[data-results-view]');
            return buttons;
        },
        createElement(tag) {
            return new Element(tag);
        },
    };

    vm.runInNewContext(script, {
        document,
        fetch: async () => ({ status: 200, ok: true, json: async () => results }),
        setTimeout() {},
        console,
        location: { reload() {} },
    });
    await new Promise((resolve) => setImmediate(resolve));

    const descriptions = (group) => page.palmares.children[group].children[1].children
        .map((item) => item.children[1].children[2]);
    const titles = (group) => page.palmares.children[group].children[1].children
        .map((item) => item.children[1].children[0].children[0]);
    assert.equal(page.ranking.children.length, 3);
    assert.deepEqual(page.palmares.children.map((group) => group.children[1].children.length), [3, 2]);
    assert.deepEqual(titles(0), ['Film 1', 'Film 0', 'Film 2']);
    assert.deepEqual(descriptions(0), ['4 voix, ex æquo (9,5/10)', '4 voix, ex æquo (7/10)', '4 voix, ex æquo (non noté)']);
    assert.deepEqual(descriptions(1), ['4 voix', '2 voix']);
    assert.equal(buttons[0].attributes['aria-pressed'], 'true');
    assert.equal(buttons[1].attributes['aria-pressed'], 'false');
    assert.equal(page.voterAwardsCount.textContent, '2 votants');
    const [alice, bob] = page.voterAwards.children;
    assert.equal(alice.children[0].children[0], 'Alice');
    const aliceCategories = alice.children[1].children;
    assert.equal(aliceCategories[0].className, 'voter-category award-or');
    assert.equal(aliceCategories[0].children[0].children[0], "* Ninja d'Or");
    const [posterLink, filmText] = aliceCategories[0].children[1].children;
    assert.equal(posterLink.href, '?film=film-1');
    assert.equal(posterLink.children[0].src, '/assets/posters/film-1.webp');
    assert.equal(filmText.children[0].children[0], 'Film 1');
    assert.equal(filmText.children[2], '8/10');
    const [noPoster, unrated] = aliceCategories[1].children[1].children;
    assert.equal(noPoster, '');
    assert.equal(unrated.children[0].children[0], 'Film 4');
    assert.equal(unrated.children[2], 'Non noté');
    assert.equal(bob.children[1].children[0].children[1].children[1].children[0].children[0], 'Aucun film');

    buttons[1].listeners.click();
    assert.equal(page.ranking.children.length, 4);
    assert.deepEqual(page.palmares.children.map((group) => group.children[1].children.length), [5, 2]);
    assert.deepEqual(titles(0), ['Film 1', 'Film 0', 'Film 2', 'Film 3', 'Film 4']);
    assert.deepEqual(descriptions(0), ['4 voix, ex æquo (9,5/10)', '4 voix, ex æquo (7/10)', '4 voix, ex æquo (non noté)', '3 voix', '2 voix']);
    assert.equal(buttons[0].attributes['aria-pressed'], 'false');
    assert.equal(buttons[1].attributes['aria-pressed'], 'true');

    films[0].awards.or = 5;
    films[3].awards.or = 4;
    buttons[0].listeners.click();
    assert.deepEqual(titles(0), ['Film 0', 'Film 1', 'Film 3']);
    assert.deepEqual(descriptions(0), ['5 voix', '4 voix, ex æquo (9,5/10)', '4 voix, ex æquo (8/10)']);
});
