import React, { useEffect, useState } from 'react';
import Modal from './Modal';
import GlassButton from './GlassButton';

const DEFAULT_REDIRECT_SECONDS = 8;

/**
 * Portal payment success modal matching the website's PurchasedDialog look & feel
 * (Design 1 centered layout + Design 2 green gradient check circle & sparkle dots)
 * while using the portal's glass Modal surface and theme tokens.
 */
export default function PaymentSuccessModal({
  open,
  approved = false,
  badge,
  title,
  message,
  primaryLabel = 'Open my project →',
  onPrimary,
  secondaryLabel = 'Stay here',
  onStay,
  redirectLabel = 'Taking you to your project',
  redirectSeconds = DEFAULT_REDIRECT_SECONDS,
}) {
  const [left, setLeft] = useState(redirectSeconds);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setLeft(redirectSeconds);
    setPaused(false);
  }, [open, redirectSeconds]);

  useEffect(() => {
    if (!open || paused) return undefined;
    const timer = setInterval(() => {
      setLeft((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [open, paused]);

  useEffect(() => {
    if (open && !paused && left <= 0 && onPrimary) {
      onPrimary();
    }
  }, [open, paused, left, onPrimary]);

  const handleStay = () => {
    setPaused(true);
    if (onStay) onStay();
  };

  const resolvedBadge = badge || (approved ? 'Payment Received' : 'Payment Submitted');
  const resolvedTitle = title || (approved ? 'Payment Successful' : 'Payment Successfully Submitted');
  const progressWidth = `${(Math.max(left, 0) / redirectSeconds) * 100}%`;

  return (
    <Modal
      open={open}
      onClose={handleStay}
      placement="center"
      size="sm"
      closeLabel="Stay here"
    >
      <div className="-mt-4 text-center" role="status">
        {/* Hero: soft emerald glow, sparkle dots, animated green gradient checkmark */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-b from-emerald-500/15 via-emerald-500/5 to-transparent px-4 pb-4 pt-6">
          <span className="pointer-events-none absolute left-[20%] top-4 h-2 w-2 rounded-full bg-emerald-400/80" aria-hidden="true" />
          <span className="pointer-events-none absolute right-[18%] top-8 h-1.5 w-1.5 rounded-full bg-cyan-400/80" aria-hidden="true" />
          <span className="pointer-events-none absolute bottom-4 left-[14%] h-2.5 w-2.5 rounded-full bg-emerald-300/70" aria-hidden="true" />
          <span className="pointer-events-none absolute right-[30%] top-3 h-1.5 w-1.5 rounded-full bg-emerald-400/70" aria-hidden="true" />
          <span className="pointer-events-none absolute bottom-5 right-[14%] h-1.5 w-1.5 rounded-full bg-emerald-500/80" aria-hidden="true" />

          <div className="relative mx-auto grid h-20 w-20 place-items-center">
            <div className="psm-halo absolute -inset-1.5 rounded-full bg-emerald-500/20" />
            <div
              className="psm-circle grid h-20 w-20 place-items-center rounded-full shadow-lg shadow-emerald-600/30"
              style={{ background: 'linear-gradient(135deg, #22c55e, #16a34a)' }}
            >
              <svg width="38" height="38" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                <path
                  className="psm-tick"
                  d="M9 18.5L15.2 24.7L27.5 11.5"
                  stroke="#ffffff"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>

        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          {resolvedBadge}
        </div>

        <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {resolvedTitle}
        </h2>

        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
          {message}
        </p>

        {!paused && (
          <div className="mt-5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] px-4 py-3">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {redirectLabel} in{' '}
              <span className="font-extrabold tabular-nums text-emerald-500">{Math.max(left, 0)}</span>{' '}
              second{left === 1 ? '' : 's'}…
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--glass-border)]">
              <div
                className="h-full rounded-full transition-[width] duration-700 ease-linear"
                style={{
                  width: progressWidth,
                  background: 'linear-gradient(90deg, #16a34a, #00b8cc)',
                }}
              />
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <GlassButton
            variant="primary"
            onClick={() => { setPaused(true); if (onPrimary) onPrimary(); }}
            className="w-full justify-center py-3 text-base font-bold"
          >
            {primaryLabel}
          </GlassButton>
          <button
            type="button"
            onClick={handleStay}
            className="py-2 text-sm font-semibold text-[var(--text-muted)] underline underline-offset-4 transition hover:text-[var(--text-primary)]"
          >
            {secondaryLabel}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes psmPop {
          0% { transform: scale(0.5); opacity: 0; }
          70% { transform: scale(1.08); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes psmDraw {
          from { stroke-dashoffset: 48; }
          to { stroke-dashoffset: 0; }
        }
        @keyframes psmPulse {
          0% { transform: scale(0.92); opacity: 0.7; }
          70%, 100% { transform: scale(1.28); opacity: 0; }
        }
        .psm-circle { animation: psmPop 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .psm-tick { stroke-dasharray: 48; stroke-dashoffset: 48; animation: psmDraw 0.38s ease-out 0.22s forwards; }
        .psm-halo { animation: psmPulse 1.6s ease-out 0.35s 2; }
        @media (prefers-reduced-motion: reduce) {
          .psm-circle, .psm-tick, .psm-halo { animation: none; }
          .psm-tick { stroke-dashoffset: 0; }
        }
      `}</style>
    </Modal>
  );
}
