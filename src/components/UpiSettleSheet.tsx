import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import type { Friend } from '../types.ts';
import {
  formatPaise,
  formatPlainInrDecimal,
  parseInrToPaise,
  UPI_P2P_LIMIT_PAISE,
} from '../engine/money.ts';
import { buildUpiPaymentUri } from '../security/upi.ts';
import { isValidUpiVpa, sanitizeText } from '../security/validation.ts';
import { copyToClipboard, triggerSubtleHaptic } from '../utils/platform.ts';
import { Avatar } from './Avatar.tsx';
import { BottomSheet } from './BottomSheet.tsx';
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  ExternalIcon,
} from './Icons.tsx';

interface UpiSettleSheetProps {
  open: boolean;
  onClose: () => void;
  fromMember: Friend | null;
  toMember: Friend | null;
  suggestedAmountPaise: number;
  groupId: string;
  onUpdateFriendUpi: (friendId: string, upiId: string) => void;
  onMarkAsPaid: (payload: {
    groupId: string;
    fromId: string;
    toId: string;
    amountPaise: number;
    note: string;
    upiIdUsed: string;
  }) => void;
}

export function UpiSettleSheet({
  open,
  onClose,
  fromMember,
  toMember,
  suggestedAmountPaise,
  groupId,
  onUpdateFriendUpi,
  onMarkAsPaid,
}: UpiSettleSheetProps) {
  const [amountInput, setAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [vpaDraft, setVpaDraft] = useState('');
  const [vpaError, setVpaError] = useState('');
  const [qrSvg, setQrSvg] = useState<{ size: number; pathData: string } | null>(null);
  const [copiedField, setCopiedField] = useState<'vpa' | 'amount' | null>(null);
  const [qrSaved, setQrSaved] = useState(false);

  useEffect(() => {
    if (!open || !toMember) return;
    setAmountInput(
      suggestedAmountPaise % 100 === 0
        ? String(suggestedAmountPaise / 100)
        : formatPlainInrDecimal(suggestedAmountPaise),
    );
    setNote('');
    setVpaDraft(toMember.upiId);
    setVpaError('');
    setCopiedField(null);
    setQrSaved(false);
  }, [open, toMember, suggestedAmountPaise]);

  const amountPaise = parseInrToPaise(amountInput) ?? 0;
  const activeVpa = toMember?.upiId?.trim() ?? '';
  const hasValidVpa = isValidUpiVpa(activeVpa);

  const upiUriResult = useMemo(() => {
    if (!toMember || !hasValidVpa || amountPaise <= 0) {
      return { uri: '', error: '' };
    }
    try {
      const uri = buildUpiPaymentUri({
        vpa: activeVpa,
        payeeName: toMember.name,
        amountPaise,
        note: note || `Settle with ${fromMember?.name ?? 'Squad'}`,
      });
      return { uri, error: '' };
    } catch (err) {
      return {
        uri: '',
        error: err instanceof Error ? err.message : 'Unable to build UPI link',
      };
    }
  }, [toMember, hasValidVpa, activeVpa, amountPaise, note, fromMember]);

  useEffect(() => {
    if (!upiUriResult.uri) {
      setQrSvg(null);
      return;
    }

    try {
      const qr = QRCode.create(upiUriResult.uri, {
        errorCorrectionLevel: 'H',
      });
      const modules = qr.modules;
      const size = modules.size;
      const quiet = 4; // Generous NPCI quiet zone
      const parts: string[] = [];

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (modules.get(r, c)) {
            parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
          }
        }
      }

      setQrSvg({
        size: size + quiet * 2,
        pathData: parts.join(''),
      });
    } catch {
      setQrSvg(null);
    }
  }, [upiUriResult.uri]);

  if (!fromMember || !toMember) return null;

  const handleSaveVpa = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = vpaDraft.trim();
    if (!isValidUpiVpa(trimmed)) {
      setVpaError('Enter a valid UPI ID (e.g. aman.verma@okaxis)');
      return;
    }
    setVpaError('');
    onUpdateFriendUpi(toMember.id, trimmed);
  };

  const handleCopy = async (field: 'vpa' | 'amount', value: string) => {
    const ok = await copyToClipboard(value);
    if (ok) {
      triggerSubtleHaptic();
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    }
  };

  const handleSaveQrPng = async () => {
    if (!upiUriResult.uri) return;
    try {
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, upiUriResult.uri, {
        width: 720,
        margin: 5,
        errorCorrectionLevel: 'H',
        color: { dark: '#0B0F17', light: '#FFFFFF' },
      });

      // Compose clean gallery card with Payee Name & Amount below QR
      const card = document.createElement('canvas');
      card.width = 760;
      card.height = 880;
      const ctx = card.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, card.width, card.height);
      ctx.drawImage(qrCanvas, 20, 20, 720, 720);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Pay ${toMember.name} • ${formatPaise(amountPaise)}`, 380, 790);

      ctx.fillStyle = '#475569';
      ctx.font = '24px monospace';
      ctx.fillText(activeVpa, 380, 835);

      const dataUrl = card.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `upi-${toMember.name.toLowerCase().replace(/[^a-z0-9]/g, '')}-${formatPlainInrDecimal(amountPaise)}.png`;
      a.click();
      triggerSubtleHaptic();
      setQrSaved(true);
      setTimeout(() => setQrSaved(false), 2200);
    } catch {
      // Ignore canvas error
    }
  };

  const handleCompleteSettlement = () => {
    if (amountPaise <= 0) return;
    triggerSubtleHaptic();
    onMarkAsPaid({
      groupId,
      fromId: fromMember.id,
      toId: toMember.id,
      amountPaise,
      note: sanitizeText(note, 100),
      upiIdUsed: activeVpa || 'cash@manual',
    });
    onClose();
  };

  const exceedsUpiCap = amountPaise > UPI_P2P_LIMIT_PAISE;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Pay ${toMember.name}`}
      subtitle={`From ${fromMember.name} · Instant honor-system settle`}
      footer={
        <button
          type="button"
          disabled={amountPaise <= 0}
          onClick={handleCompleteSettlement}
          className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--positive)] px-4 text-sm font-semibold text-white transition-opacity disabled:opacity-40 active:opacity-90"
        >
          <CheckIcon size={18} />
          <span>Mark {amountPaise > 0 ? formatPaise(amountPaise) : ''} as Paid</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Payee + Editable Amount Card */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={toMember.name} color={toMember.color} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {toMember.name}
              </p>
              <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
                {hasValidVpa ? activeVpa : 'No UPI ID saved yet'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5">
            <span className="mr-1 text-sm font-semibold text-[var(--text-secondary)]">₹</span>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Settlement amount"
              value={amountInput}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9.]/g, '');
                if ((v.match(/\./g) ?? []).length <= 1) setAmountInput(v);
              }}
              className="tabular-nums w-24 bg-transparent text-right text-base font-bold text-[var(--text-primary)] outline-none"
            />
          </div>
        </div>

        {exceedsUpiCap && (
          <div className="rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2 text-xs text-[var(--text-primary)]">
            Amount exceeds the ₹1,00,000 single UPI P2P limit. Edit the amount above to pay in two chunks.
          </div>
        )}

        {/* Inline UPI ID Capture if Friend Has None */}
        {!hasValidVpa ? (
          <form
            onSubmit={handleSaveVpa}
            className="space-y-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4"
          >
            <p className="text-xs font-medium text-[var(--text-primary)]">
              Add {toMember.name}’s UPI ID once to generate their dynamic QR:
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="name@okaxis"
                value={vpaDraft}
                onChange={(e) => setVpaDraft(e.target.value)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)]"
              >
                Save
              </button>
            </div>
            {vpaError && <p className="text-xs text-[var(--danger)]">{vpaError}</p>}
          </form>
        ) : (
          <>
            {/* 1. Dynamic High-Contrast NPCI UPI QR */}
            <div className="flex flex-col items-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-4">
              {qrSvg ? (
                <div className="w-52 max-w-full overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm">
                  <svg
                    viewBox={`0 0 ${qrSvg.size} ${qrSvg.size}`}
                    className="h-auto w-full"
                    shapeRendering="crispEdges"
                    role="img"
                    aria-label={`UPI QR code to pay ${toMember.name} ${formatPaise(amountPaise)}`}
                  >
                    <rect width={qrSvg.size} height={qrSvg.size} fill="#FFFFFF" />
                    <path d={qrSvg.pathData} fill="#0B0F17" />
                  </svg>
                </div>
              ) : (
                <div className="flex h-52 w-52 items-center justify-center rounded-2xl bg-white text-xs text-slate-500">
                  Enter an amount &gt; ₹0
                </div>
              )}

              <div className="mt-3 flex w-full items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Scan with GPay, PhonePe, Paytm or BHIM
                </span>
                <button
                  type="button"
                  disabled={!qrSvg}
                  onClick={handleSaveQrPng}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] active:bg-[var(--bg-subtle)]"
                >
                  {qrSaved ? (
                    <>
                      <CheckIcon size={14} className="text-[var(--positive)]" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <DownloadIcon size={14} />
                      <span>Save QR</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 2. 1-Tap Copy UPI ID & Exact Amount */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleCopy('vpa', activeVpa)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] active:bg-[var(--bg-subtle)]"
              >
                {copiedField === 'vpa' ? (
                  <>
                    <CheckIcon size={16} className="text-[var(--positive)]" />
                    <span className="text-[var(--positive)]">Copied ID</span>
                  </>
                ) : (
                  <>
                    <CopyIcon size={16} />
                    <span>Copy UPI ID</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={amountPaise <= 0}
                onClick={() => handleCopy('amount', formatPlainInrDecimal(amountPaise))}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40 active:bg-[var(--bg-subtle)]"
              >
                {copiedField === 'amount' ? (
                  <>
                    <CheckIcon size={16} className="text-[var(--positive)]" />
                    <span className="text-[var(--positive)]">Copied ₹</span>
                  </>
                ) : (
                  <>
                    <CopyIcon size={16} />
                    <span className="tabular-nums">
                      Copy {amountPaise > 0 ? formatPlainInrDecimal(amountPaise) : 'Amount'}
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* 3. Secondary Fallback UPI Intent */}
            {upiUriResult.uri && (
              <div className="text-center">
                <a
                  href={upiUriResult.uri}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[var(--accent)] active:bg-[var(--accent-soft)]"
                >
                  <ExternalIcon size={14} />
                  <span>Try Opening UPI App</span>
                </a>
                <p className="text-[10px] text-[var(--text-muted)]">
                  Fallback link — GPay/PhonePe sometimes decline unsigned P2P links; QR &amp; Copy always work.
                </p>
              </div>
            )}
          </>
        )}

        {/* 4. Optional Settlement Note (Never Required) */}
        <input
          type="text"
          maxLength={100}
          placeholder="Optional note (e.g. Paid via GPay)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
        />
      </div>
    </BottomSheet>
  );
}
