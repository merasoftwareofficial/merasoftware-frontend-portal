const EMPTY_FALLBACK = 'No instructions provided.';

export const normalizeInstructions = (notes = []) =>
  (Array.isArray(notes) ? notes : [])
    .map((note) => (typeof note?.text === 'string' ? note.text.trim() : ''))
    .filter(Boolean);

const sanitizeFilenameBase = (title = 'client-instructions') =>
  String(title || 'client-instructions')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'client-instructions';

const escapeRtf = (value = '') => {
  let out = '';
  for (const ch of String(value)) {
    const code = ch.charCodeAt(0);
    if (ch === '\\' || ch === '{' || ch === '}') {
      out += `\\${ch}`;
    } else if (ch === '\t') {
      out += '\\tab ';
    } else if (ch === '\n') {
      out += '\\line ';
    } else if (ch === '\r') {
      // skip CR; LF handles line breaks
    } else if (code > 127) {
      out += `\\u${code}?`;
    } else {
      out += ch;
    }
  }
  return out;
};

export const buildTxtDocument = ({ title = 'Client Instructions', subtitle = '', instructions = [] }) => {
  const lines = [
    title,
    ...(subtitle ? [subtitle] : []),
    '='.repeat(Math.max(24, Math.min(64, title.length))),
    '',
  ];

  if (!instructions.length) {
    lines.push(EMPTY_FALLBACK);
    return lines.join('\n');
  }

  lines.push(instructions.join('\n\n'));
  return lines.join('\n');
};

export const buildRtfDocument = ({ title = 'Client Instructions', subtitle = '', instructions = [] }) => {
  const parts = [
    '{\\rtf1\\ansi\\deff0',
    '{\\fonttbl{\\f0 Arial;}}',
    `{\\pard\\sa80\\fs32\\b ${escapeRtf(title)}\\b0\\par}`,
  ];

  if (subtitle) {
    parts.push(`{\\pard\\sa120\\fs20 ${escapeRtf(subtitle)}\\par}`);
  }
  parts.push('{\\pard\\brdrb\\brdrs\\brdrw10\\brsp80\\sa160\\par}');

  if (!instructions.length) {
    parts.push(`{\\pard\\sl276\\slmult1\\sa160\\fs22 ${escapeRtf(EMPTY_FALLBACK)}\\par}`);
  } else {
    instructions.forEach((text, idx) => {
      const lines = String(text).split(/\r?\n/);
      lines.forEach((line, lineIdx) => {
        const isLastLine = lineIdx === lines.length - 1;
        const sa = isLastLine ? 120 : 60;
        parts.push(`{\\pard\\sl276\\slmult1\\sa${sa}\\fs22 ${escapeRtf(line)}\\par}`);
      });
      if (idx < instructions.length - 1) {
        parts.push('{\\pard\\sa120\\fs22\\par}');
      }
    });
  }

  parts.push('}');
  return parts.join('\n');
};

const triggerBlobDownload = (content, mimeType, filename) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadInstructionFile = (format, { title = 'Client Instructions', subtitle = '', notes = [] } = {}) => {
  const instructions = normalizeInstructions(notes);
  const baseName = sanitizeFilenameBase(title);
  const ext = String(format || 'txt').toLowerCase();

  if (ext === 'rtf') {
    triggerBlobDownload(
      buildRtfDocument({ title, subtitle, instructions }),
      'application/rtf;charset=utf-8',
      `${baseName}.rtf`
    );
    return;
  }

  triggerBlobDownload(
    buildTxtDocument({ title, subtitle, instructions }),
    'text/plain;charset=utf-8',
    `${baseName}.txt`
  );
};
