import { useEffect, useRef, type ReactNode } from "react";

interface Props {
  titleId: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}

/** Native modal dialog: it traps the focus, closes with Esc and gives the focus back. */
export function Modal({ titleId, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={(event) => {
        // React also reports here the close of a dialog nested in this one.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children(() => ref.current?.close())}
    </dialog>
  );
}
