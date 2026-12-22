'use client';

import { FormEvent, useEffect, useId, useRef } from 'react';
import { displayApiText } from '@/lib/display-text';

export function DuvidasModal({
  open,
  question,
  answer,
  asking,
  onOpen,
  onClose,
  onQuestionChange,
  onSubmit,
}: {
  open: boolean;
  question: string;
  answer: string;
  asking: boolean;
  onOpen: () => void;
  onClose: () => void;
  onQuestionChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const fieldId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
      textareaRef.current?.focus();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="fixed bottom-6 right-4 z-40 min-h-12 rounded-full bg-cyan px-5 py-3 text-sm font-medium text-night shadow-lg"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="duvidas-dialog"
        onClick={onOpen}
      >
        Dúvidas
      </button>

      <dialog
        id="duvidas-dialog"
        ref={dialogRef}
        className="max-h-[calc(100vh-2rem)] w-[min(32rem,calc(100vw-2rem))] overflow-auto border border-rule bg-panel p-0 text-ink shadow-xl"
        aria-labelledby={titleId}
        hidden={!open}
        inert={!open}
        onClose={onClose}
        onCancel={(event) => {
          event.preventDefault();
          onClose();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        }}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            onClose();
          }
        }}
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="font-display text-2xl">
              Dúvidas
            </h2>
            <button
              type="button"
              className="border border-rule px-3 py-1 text-sm"
              onClick={onClose}
            >
              Fechar
            </button>
          </div>
          <p className="mt-2 text-sm text-ink/70">
            A resposta usa os fatos do contrato. Os números oficiais continuam no painel de cálculo.
          </p>
          <form onSubmit={onSubmit} className="mt-4 space-y-3">
            <label htmlFor={fieldId} className="block text-sm">
              Sua dúvida
            </label>
            <textarea
              id={fieldId}
              ref={textareaRef}
              className="w-full border border-rule bg-night px-3 py-2 text-sm text-ice"
              rows={4}
              value={question}
              onChange={(event) => onQuestionChange(event.target.value)}
              required
            />
            <button
              type="submit"
              disabled={asking}
              className="bg-cyan px-3 py-2 text-sm font-medium text-night disabled:opacity-60"
            >
              {asking ? 'Enviando…' : 'Enviar'}
            </button>
          </form>
          <p className="mt-4 min-h-16 whitespace-pre-wrap text-sm leading-6" aria-live="polite">
            {displayApiText(answer)}
          </p>
        </div>
      </dialog>
    </>
  );
}
