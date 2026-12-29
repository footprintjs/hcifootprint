import { expect, it } from 'vitest';
import { questionOf } from '../../src/action-list/question.js';

it('a person reads what it does, which one, and all that it would hand over', () => {
  expect(questionOf('Pay back', {})).toBe('Pay back');
  expect(questionOf('Pay back', { instance: 'A-17' })).toBe('Pay back "A-17"');
  expect(questionOf('Pay back', { payload: { euros: 5 } })).toBe('Pay back: {"euros":5}');
  expect(questionOf('Pay back', { instance: 'A-17', payload: null })).toBe('Pay back "A-17": null');
});

it('when all of it is hidden, that is said', () => {
  expect(questionOf('Pay back', 'REDACTED')).toBe('Pay back: "REDACTED"');
});
