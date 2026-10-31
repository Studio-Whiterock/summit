import { describe, expect, it } from 'vitest';
import { exampleResume, sectionOf, skill } from '../../src/lib/skill';

describe('vendored skill sections', () => {
  it('honesty rules include the rules and the corrections subsection, but stop before the next section', () => {
    expect(skill.honestyRules).toContain('Never invent');
    expect(skill.honestyRules).toContain('Rewording is fine; strengthening is not');
    expect(skill.honestyRules).toContain('When the user corrects or confirms something');
    expect(skill.honestyRules).not.toContain('## Build and verify');
  });

  it('workflow is its own section', () => {
    expect(skill.workflow).toContain('Analyze the posting');
    expect(skill.workflow).not.toContain('## Honesty rules');
  });

  it('trim order is the page-target subsection', () => {
    expect(skill.trimOrder).toContain('least relevant bullets in older roles');
    expect(skill.trimOrder).not.toContain('### Layout rules');
  });

  it('bootstrap, format, report and commit are available', () => {
    expect(skill.bootstrap).toContain("Don't tailor at this stage");
    expect(skill.format).toContain('Entry headers');
    expect(skill.reportQuestions).toContain('Coverage table');
    expect(skill.commit).toMatch(/^[0-9a-f]{40}$/);
    expect(exampleResume.startsWith('# ')).toBe(true);
  });
});

describe('sectionOf', () => {
  const md = ['# T', '## A', 'a1', '### A.1', 'a2', '## B', 'b1', '### B.1', 'b2', '# U', 'u'].join('\n');

  it('runs from the heading to the next heading of the same or higher level', () => {
    expect(sectionOf(md, '## A')).toBe('## A\na1\n### A.1\na2');
    expect(sectionOf(md, '### B.1')).toBe('### B.1\nb2');
  });

  it('throws when the heading is missing, so a skill update cannot silently drop a section', () => {
    expect(() => sectionOf(md, '## Missing')).toThrow(/Missing/);
  });
});
