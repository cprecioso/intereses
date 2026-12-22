import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";

interface Props {
  titleId: string;
  onClose: () => void;
  /** Gets the click handler for the buttons that close the dialog. */
  children: (close: (event: MouseEvent<HTMLElement>) => void) => ReactNode;
}

/** Native modal dialog: it traps the focus, closes with Esc and gives the focus back. */
export function Modal({ titleId, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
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
      {children(closeDialog)}
    </dialog>
  );
}

/** Closes the innermost dialog that contains the button. */
function closeDialog(event: MouseEvent<HTMLElement>) {
  event.currentTarget.closest("dialog")?.close();
}
