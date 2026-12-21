import { useId, type ReactNode } from "react";
import { Modal } from "./Modal";

interface Props {
  title: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}

export function ConfirmDialog({ title, confirmLabel, onConfirm, onClose, children }: Props) {
  const titleId = useId();
  return (
    <Modal titleId={titleId} onClose={onClose}>
      {(close) => (
        <>
          <h2 id={titleId}>{title}</h2>
          <p>{children}</p>
          <div className="dialog-actions">
            <button type="button" onClick={close}>
              Cancelar
            </button>
            <button type="button" className="danger" onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
