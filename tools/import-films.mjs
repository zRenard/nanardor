// Ajoute au vote les nouveaux films sans award de nanardi/index.html :
// complète web/data/films.json et les vignettes web/assets/posters/*.webp.
// Un film déjà au vote y reste, même s'il a reçu un award depuis ; ses
// informations (titre, date, affiche...) sont mises à jour.
// Usage : npm run import [-- chemin/vers/nanardi]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const source = path.resolve(process.argv[2] ?? path.join(root, '..', 'nanardi'));
const posters = path.join(root, 'web/assets/posters');
const output = path.join(root, 'web/data/films.json');
const current = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')) : [];
const currentIds = new Set(current.map(({ id }) => id));

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const text = (html) => html
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(\w+);/g, (all, name) => entities[name] ?? all)
    .replace(/\s+/g, ' ')
    .trim();

const html = fs.readFileSync(path.join(source, 'index.html'), 'utf8');
const body = html.slice(html.indexOf('<tbody>'), html.indexOf('</tbody>'));
const films = [];

for (const [row] of body.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const cells = [...row.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(([, attrs, content]) => ({ attrs, content }));
    const award = cells.find(({ attrs }) => /^\s*award\b/.test(attrs));
    const id = row.match(/data-imdb="[^"]*\/(tt\d+)/)?.[1];
    if (!award || (/type="[^"]+"/.test(award.attrs) && !currentIds.has(id))) continue;

    const title = text(cells[1].content);
    if (!id || !title) throw new Error(`Film illisible (identifiant IMDb ou titre manquant) :\n${row}`);
    films.push({ id, title, year: Number(text(cells[2].content)), date: text(cells[3].content), comment: text(cells.at(-1).content) });
}

if (films.length === 0) throw new Error(`Aucun film à soumettre au vote trouvé dans ${source}`);

for (const film of current.filter(({ id }) => !films.some((found) => found.id === id))) {
    console.warn(`Absent de nanardi, conservé au vote : ${film.title} (${film.id})`);
    films.push(film);
}

films.sort((a, b) => a.date.localeCompare(b.date));
fs.mkdirSync(posters, { recursive: true });
for (const film of films) {
    const poster = ['jpg', 'jpeg', 'png'].map((ext) => path.join(source, 'media', film.id, `poster.${ext}`)).find(fs.existsSync);
    film.poster = Boolean(poster) || fs.existsSync(path.join(posters, `${film.id}.webp`));
    if (poster) {
        await sharp(poster).resize(360, 540, { fit: 'cover' }).webp({ quality: 78 }).toFile(path.join(posters, `${film.id}.webp`));
    } else if (!film.poster) {
        console.warn(`Pas d'affiche pour ${film.title} (${film.id})`);
    }
}
fs.writeFileSync(output, `${JSON.stringify(films, null, 2)}\n`);

const added = films.filter(({ id }) => !currentIds.has(id));
for (const film of added) console.log(`+ ${film.title} (${film.year})`);
console.log(`${added.length} film(s) ajouté(s), ${films.length} au total.`);
