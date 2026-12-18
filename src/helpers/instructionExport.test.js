import {
  buildRtfDocument,
  buildTxtDocument,
  normalizeInstructions,
} from './instructionExport';

describe('instructionExport', () => {
  const sampleNotes = [
    { text: 'First instruction\nLine two', timestamp: '2026-12-18T10:30:00.000Z' },
    { text: '   ', timestamp: '2026-12-18T11:00:00.000Z' },
    { text: 'Second instruction with {braces}', timestamp: '2026-12-18T12:15:00.000Z' },
  ];

  test('normalizeInstructions filters empty notes and returns clean strings', () => {
    const normalized = normalizeInstructions(sampleNotes);
    expect(normalized).toEqual([
      'First instruction\nLine two',
      'Second instruction with {braces}',
    ]);
  });

  test('buildTxtDocument separates multiple instructions with double-enter spacing', () => {
    const instructions = normalizeInstructions(sampleNotes);
    const txt = buildTxtDocument({
      title: 'Project Instructions',
      subtitle: 'Submitted 18 Dec 2026',
      instructions,
    });

    expect(txt).toContain('Project Instructions');
    expect(txt).toContain('First instruction\nLine two\n\nSecond instruction with {braces}');
  });

  test('buildRtfDocument escapes RTF control chars and separates multiple instructions', () => {
    const instructions = normalizeInstructions(sampleNotes);
    const rtf = buildRtfDocument({
      title: 'Project Instructions',
      subtitle: 'Submitted 18 Dec 2026',
      instructions,
    });

    expect(rtf.startsWith('{\\rtf1\\ansi')).toBe(true);
    expect(rtf).toContain('{\\pard\\sl276\\slmult1\\sa60\\fs22 First instruction\\par}');
    expect(rtf).toContain('{\\pard\\sl276\\slmult1\\sa120\\fs22 Line two\\par}');
    expect(rtf).toContain('{\\pard\\sa120\\fs22\\par}');
    expect(rtf).toContain('Second instruction with \\{braces\\}');
  });
});
