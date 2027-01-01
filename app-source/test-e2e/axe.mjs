import { readFileSync } from 'node:fs';
const src = readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
export async function AxeBuilder(page) { await page.evaluate(src); return page.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 120))); }
