// The difficulty a player's own side flies at (aidifficulty.js opponentDifficulty): the hardest of the AI players, Easy
// included, and Medium only when there are none.
import assert from 'node:assert/strict';
import { opponentDifficulty, difficultyOf } from '../public/js/game/aidifficulty.js';

const human = { human: true };
const world = (...ds) => ({ players: [human, ...ds.map(difficulty => ({ human: false, difficulty }))] });
assert.equal(opponentDifficulty(world('easy', 'easy')), 'easy', 'all Easy AI: Easy');
assert.equal(opponentDifficulty(world('easy', 'hard')), 'hard', 'the hardest of them');
assert.equal(opponentDifficulty(world('medium', 'easy')), 'medium');
assert.equal(opponentDifficulty(world()), 'medium', 'no AI players: Medium');
assert.equal(difficultyOf(world('easy'), { player: human }), 'easy', "the player's own craft and wingmen fly at it");
console.log('ai difficulty: ok');
