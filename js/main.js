import { Game } from './game.js';

const [questions, practice] = await Promise.all([
  fetch('data/questions.json').then((r) => r.json()),
  fetch('data/practice.json').then((r) => r.json()).catch(() => ({ themes: [] })),
]);
new Game(questions, practice);
