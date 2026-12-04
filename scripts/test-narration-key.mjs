import assert from 'node:assert/strict';
import { narrationKey } from '../lib/narrationKey.ts';

const start = 'a'.repeat(64);
const end = 'z'.repeat(64);
const first = `${start}first${end}`;
const second = `${start}other${end}`;
assert.notEqual(narrationKey(first, 'voice', 1), narrationKey(second, 'voice', 1));
assert.notEqual(narrationKey(first, 'voice', 1), narrationKey(first, 'other', 1));
assert.notEqual(narrationKey(first, 'voice', 1.001), narrationKey(first, 'voice', 1.004));
assert.equal(narrationKey(first, 'voice', 1), narrationKey(first, 'voice', 1));
console.log('Narration cache key tests passed.');
