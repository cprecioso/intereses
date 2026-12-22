import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { json, jsonLanguage } from "@codemirror/lang-json";
import { HighlightStyle, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import { tags } from "@lezer/highlight";
import { useEffect, useEffectEvent, useRef } from "react";
import { completeJson } from "./jsonCompletion";
import type { JsonEditorProps } from "./JsonTab";
import { parseProductJson, type JsonError } from "./productJson";

const theme = EditorView.theme({
  "&": {
    border: "1px solid var(--control)",
    borderRadius: "6px",
    background: "var(--page)",
    fontSize: "0.875rem",
  },
  "&.cm-focused": { outline: "3px solid var(--accent)", outlineOffset: "2px" },
  ".cm-scroller": {
    height: "24rem",
    font: "inherit",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  },
  ".cm-content": { caretColor: "var(--ink)" },
  ".cm-gutters": { background: "none", border: "0", color: "var(--ink-soft)" },
  "&.cm-focused .cm-matchingBracket": { background: "color-mix(in srgb, var(--accent) 30%, transparent)" },
  ".cm-tooltip": {
    maxWidth: "min(22rem, 90vw)",
    border: "1px solid var(--control)",
    borderRadius: "6px",
    background: "var(--surface)",
    color: "var(--ink)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    background: "var(--accent)",
    color: "var(--on-accent)",
  },
  ".cm-diagnostic-error": { borderColor: "var(--danger)" },
});

const highlighting = HighlightStyle.define([
  { tag: tags.propertyName, color: "var(--accent)" },
  { tag: [tags.number, tags.null, tags.bool], fontWeight: "600" },
]);

/** The editor of the JSON tab. After it starts, it ignores the changes to `text` from outside. */
export default function JsonEditor({ labelId, describedBy, text, otherProducts, onChange }: JsonEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const getText = useEffectEvent(() => text);
  const change = useEffectEvent(onChange);
  const lint = useEffectEvent((doc: string) => getDiagnostics(doc, parseProductJson(doc, otherProducts).errors ?? []));

  useEffect(() => {
    const view = new EditorView({
      parent: ref.current!,
      doc: getText(),
      extensions: [
        json(),
        syntaxHighlighting(highlighting),
        theme,
        lineNumbers(),
        lintGutter(),
        linter(({ state }) => lint(state.doc.toString()), { delay: 300 }),
        history(),
        indentOnInput(),
        closeBrackets(),
        autocompletion({
          override: [completeJson],
          icons: false,
          activateOnCompletion: ({ type }) => type === "property",
        }),
        // Tab isn't here, so that it still moves the focus.
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap]),
        EditorView.lineWrapping,
        EditorState.phrases.of({ Completions: "Sugerencias" }),
        EditorView.contentAttributes.of({ "aria-labelledby": labelId, "aria-describedby": describedBy }),
        EditorView.updateListener.of(({ docChanged, state }) => {
          if (docChanged) change(state.doc.toString());
        }),
      ],
    });
    return () => view.destroy();
  }, [labelId, describedBy]);

  return <div ref={ref} />;
}

function getDiagnostics(doc: string, errors: JsonError[]): Diagnostic[] {
  const tree = jsonLanguage.parser.parse(doc).topNode;
  const [broken] = findAll(tree, ({ type }) => type.isError);
  return errors.map(({ message, path, id }) => {
    const withId = id === undefined ? [] : findAll(tree, (node) => isId(node, id, doc));
    const { from, to } = broken ?? withId.at(-1) ?? findPath(tree.firstChild ?? tree, path, doc);
    // Only the first line of a long value.
    const lineEnd = doc.indexOf("\n", from);
    return { from, to: lineEnd === -1 ? to : Math.min(to, lineEnd), message, severity: "error" };
  });
}

const read = (node: SyntaxNode | null, doc: string) => (node ? doc.slice(node.from, node.to) : "");
const hasKey = (property: SyntaxNode, key: PropertyKey, doc: string) =>
  read(property.getChild("PropertyName"), doc) === JSON.stringify(key);

const isId = (node: SyntaxNode, id: string, doc: string) =>
  ["id", "parameter"].some((key) => hasKey(node, key, doc)) && read(node.lastChild, doc) === JSON.stringify(id);

function findAll(tree: SyntaxNode, test: (node: SyntaxNode) => boolean): SyntaxNode[] {
  const found: SyntaxNode[] = [];
  tree.cursor().iterate(({ node }) => {
    if (test(node)) found.push(node);
  });
  return found;
}

/** If it's missing, the closest one that has it inside. */
function findPath(value: SyntaxNode, [key, ...rest]: PropertyKey[], doc: string): SyntaxNode {
  if (key === undefined) return value;
  if (typeof key === "number") {
    const item = getItems(value)[key];
    return item ? findPath(item, rest, doc) : value;
  }
  const property = value.getChildren("Property").find((property) => hasKey(property, key, doc));
  if (!property?.lastChild) return value;
  return rest.length === 0 ? property : findPath(property.lastChild, rest, doc);
}

function getItems(array: SyntaxNode): SyntaxNode[] {
  const items: SyntaxNode[] = [];
  // The brackets and the commas are nodes too.
  for (let node = array.firstChild; node; node = node.nextSibling) if (/^\w/.test(node.name)) items.push(node);
  return items;
}
