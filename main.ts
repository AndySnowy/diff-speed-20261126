// Entry driver: reads each case, answers it with solve.js, writes answers.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as v8 from 'node:v8';

v8.setFlagsFromString('--no-incremental-marking');

const solve = await import('./solve.js');
const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const cases = JSON.parse(fs.readFileSync(path.join(inputDir, 'cases.json'), 'utf8'));
const answers = [];
for (const c of cases) answers.push(solve.run(c.input));
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, 'answers.json'), JSON.stringify(answers));
