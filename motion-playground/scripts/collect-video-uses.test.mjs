import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { tsImport } from 'tsx/esm/api';

const { collectVideoUses, collectCameraIntervals } = await tsImport('./collect-video-uses.ts', {
  parentURL: import.meta.url,
  tsconfig: fileURLToPath(new URL('../tsconfig.app.json', import.meta.url)),
});

test('filenames displayed as card copy are not treated as video assets', () => {
  const job = { mode: 'timeline', duration: 6, doc: { cam: 'demo/talk.mp4', cards: [
    { kind: 'blur-text', start: 0, end: 2, params: { text: 'demo.mp4' } },
    { kind: 'focus-card', start: 2, end: 4, params: { title: 'recording.mov' } },
  ] } };
  assert.deepEqual([...collectVideoUses(job)], [['demo/talk.mp4', 4]]);
  assert.deepEqual([...collectCameraIntervals(job)], [['demo/talk.mp4', [[1.95, 4]]]]);
});

test('a selected camera card samples the original source time, including any camera delay', () => {
  const card = {kind: 'focus-card', start: 45.25, end: 47.25, params: {}};
  const job = {mode: 'timeline', timelineStart: card.start, duration: 2, doc: {cam: 'demo/talk.mp4', cards: [card]}};
  assert.deepEqual([...collectVideoUses(job)], [['demo/talk.mp4', 47.25]]);
  assert.deepEqual([...collectCameraIntervals(job)], [['demo/talk.mp4', [[45.25, 47.25]]]]);
  card.params.camDelay = 3;
  assert.deepEqual([...collectVideoUses(job)], [['demo/talk.mp4', 44.25]]);
  assert.deepEqual([...collectCameraIntervals(job)], [['demo/talk.mp4', [[42.25, 44.25]]]]);
  const full = {mode: 'timeline', duration: 48, doc: job.doc};
  assert.deepEqual([...collectCameraIntervals(full)], [['demo/talk.mp4', [[45.2, 47.25]]]]);
});

test('a selected inset still samples relative to the card with its own clip and rate', () => {
  const definitions = [{id: 'inset', defaults: {}, controls: [{key: 'videoSrc'}]}];
  const card = {kind: 'inset', start: 45.25, end: 47.25,
    params: {videoSrc: 'demo/inset.mov', clipStart: 3, vidRate: 1.5}};
  const job = {mode: 'timeline', timelineStart: card.start, duration: 2, doc: {cards: [card]}};
  assert.deepEqual([...collectVideoUses(job, definitions)], [['demo/inset.mov', 6]]);
  assert.deepEqual([...collectCameraIntervals(job, definitions)], []);
});
