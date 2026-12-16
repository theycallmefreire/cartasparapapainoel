import { useEffect, useRef, type ReactNode } from 'react';

// Janela sobre a página, usando o <dialog> do próprio navegador
// (fecha com Esc e prende o foco do teclado dentro dela).
export function Modal({
  open,
  onClose,
  title,
  children,
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  dismissable?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      onClick={(e) => {
        if (dismissable && e.target === ref.current) onClose();
      }}
    >
      <div className="modal-paper">
        <div className="modal-head">
          <h2>{title}</h2>
          {dismissable && (
            <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
              ×
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
