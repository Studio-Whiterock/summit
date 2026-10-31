// The vendored tailored-resume skill (skill/, pinned in skill/SKILL_COMMIT). Prompts are built from these sections.
import skillMd from '../../skill/SKILL.md?raw';
import formatMd from '../../skill/format.md?raw';
import factsTemplateMd from '../../skill/facts-template.md?raw';
import exampleResumeMd from '../../skill/example-resume.md?raw';
import skillCommit from '../../skill/SKILL_COMMIT?raw';

/** The text from `heading` up to the next heading of the same or higher level. */
export function sectionOf(md: string, heading: string): string {
  const level = heading.match(/^#+/)?.[0].length ?? 0;
  const lines = md.split('\n');
  const start = lines.findIndex((l) => l.trimEnd() === heading);
  if (start < 0) throw new Error(`Skill section not found: ${heading}`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i]!.match(/^(#+)\s/);
    if (m && m[1]!.length <= level) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n').trim();
}

export const skill = {
  honestyRules: sectionOf(skillMd, '## Honesty rules'),
  workflow: sectionOf(skillMd, '## Workflow for a new posting'),
  trimOrder: sectionOf(skillMd, "### If it's over the page target, trim in this order"),
  bootstrap: sectionOf(skillMd, '### First run: bootstrap'),
  reportQuestions: sectionOf(skillMd, '## Report format'),
  format: formatMd.trim(),
  factsTemplate: factsTemplateMd,
  commit: skillCommit.trim(),
};

export const exampleResume = exampleResumeMd;
