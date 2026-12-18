import React, { useMemo } from 'react';
import { Download, FileText } from 'lucide-react';
import Modal from './Modal';
import GlassButton from './GlassButton';
import Badge from './Badge';
import { downloadInstructionFile, normalizeInstructions } from '../helpers/instructionExport';

const EXPORT_FORMATS = [
  { id: 'rtf', label: 'RTF' },
  { id: 'txt', label: 'TXT' },
];

const InstructionsDocumentModal = ({
  open = false,
  onClose,
  title = 'Client Instructions',
  subtitle = '',
  notes = [],
}) => {
  const instructions = useMemo(() => normalizeInstructions(notes), [notes]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Client Instructions"
      title={title}
      size="lg"
      placement="center"
      footer={(
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--text-muted)]">
            Download:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {EXPORT_FORMATS.map((fmt) => (
              <GlassButton
                key={fmt.id}
                size="sm"
                onClick={() => downloadInstructionFile(fmt.id, { title, subtitle, notes })}
                disabled={!instructions.length}
                className="disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={14} />
                {fmt.label}
              </GlassButton>
            ))}
          </div>
        </div>
      )}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <FileText size={14} className="text-[var(--text-muted)]" />
            <span>{subtitle || 'Submitted instructions'}</span>
          </div>
          <Badge tone="neutral" size="sm">
            {instructions.length} {instructions.length === 1 ? 'instruction' : 'instructions'}
          </Badge>
        </div>

        {instructions.length === 0 ? (
          <div className="rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">
            No instructions provided for this submission.
          </div>
        ) : (
          <div className="space-y-5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] p-5 sm:p-6">
            {instructions.map((text, index) => (
              <p
                key={index}
                className="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--text-primary)]"
              >
                {text}
              </p>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default InstructionsDocumentModal;
