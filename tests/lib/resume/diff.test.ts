import { describe, expect, it } from 'vitest';
import { lineDiff } from '../../../src/lib/resume/diff';

describe('lineDiff', () => {
  it('lists the lines added and removed relative to the base resume', () => {
    const base = ['# Jane', '## Summary', 'Engineer with 8 years in Go.', '## Experience', '- Built the payments API.', '- Ran on-call.'].join('\n');
    const variant = ['# Jane', '## Summary', 'Backend engineer with 8 years in Go and Kafka.', '## Experience', '- Built the payments API.'].join('\n');
    expect(lineDiff(base, variant)).toEqual({
      added: ['Backend engineer with 8 years in Go and Kafka.'],
      removed: ['Engineer with 8 years in Go.', '- Ran on-call.'],
    });
  });

  it('treats reordered lines as unchanged content only when order is kept', () => {
    expect(lineDiff('a\nb\nc', 'a\nc\nb')).toEqual({ added: ['b'], removed: ['b'] });
  });

  it('ignores blank lines and trailing spaces', () => {
    expect(lineDiff('a\n\nb  ', 'a\nb')).toEqual({ added: [], removed: [] });
  });
});
