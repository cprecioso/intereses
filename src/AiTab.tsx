import { useRef, useState } from "react";
import { createPrompt } from "./aiPrompt";
import { Field } from "./Field";

interface Props {
  id: string;
  /** The JSON to update. Without it, the user says which product they want. */
  current?: string;
  request: string;
  onRequestChange: (request: string) => void;
  answer: string;
  answerError?: string;
  onAnswerChange: (answer: string) => void;
}

export default function AiTab({ id, current, request, onRequestChange, answer, answerError, onAnswerChange }: Props) {
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [copyResult, setCopyResult] = useState("");
  const prompt = createPrompt(current, request);

  async function copy() {
    // So that the same message is announced again.
    setCopyResult("");
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyResult("Copiado");
    } catch {
      promptRef.current?.select();
      setCopyResult("El navegador no permite copiarlo. Cópialo desde el cuadro");
    }
  }

  return (
    <>
      <p>Una IA puede buscar las condiciones del banco y rellenar el producto por ti.</p>
      {current === undefined && (
        <Field
          id={`${id}-request`}
          label="Banco y producto"
          inputMode="text"
          hint="Si lo dejas en blanco, la IA te lo preguntará"
          value={request}
          onChange={(request) => {
            onRequestChange(request);
            setCopyResult("");
          }}
        />
      )}
      <div>
        <label htmlFor={`${id}-prompt`}>1. Copia este prompt y pégalo en tu IA</label>
        <textarea
          ref={promptRef}
          id={`${id}-prompt`}
          rows={7}
          readOnly
          value={prompt}
          aria-describedby={`${id}-prompt-help`}
        />
        <div className="copy">
          <button type="button" onClick={copy}>
            Copiar prompt
          </button>
          <span role="status">{copyResult}</span>
        </div>
        <p id={`${id}-prompt-help`} className="hint">
          Mejor una que busque en internet. El prompt lleva el formato
          {current !== undefined && " y la definición de este producto"}, pero no tu dinero ni lo que has escrito en la
          tabla.
        </p>
      </div>
      <div>
        <label htmlFor={`${id}-answer`}>2. Pega aquí su respuesta</label>
        <textarea
          id={`${id}-answer`}
          rows={5}
          spellCheck={false}
          autoComplete="off"
          value={answer}
          aria-invalid={answerError !== undefined}
          aria-describedby={`${id}-answer-note`}
          onChange={(event) => onAnswerChange(event.target.value)}
        />
        <p id={`${id}-answer-note`} className={answerError ? "error" : "hint"}>
          {answerError ?? "La verás en el JSON antes de guardarla"}
        </p>
      </div>
    </>
  );
}
