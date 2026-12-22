import {
  insertCompletionText,
  pickedCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { SyntaxNode } from "@lezer/common";
import { productJsonSchema } from "./productJsonSchema";

type Schema = Pick<typeof productJsonSchema, "description" | "type" | "const" | "enum"> & {
  anyOf?: Schema[];
  oneOf?: Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
};

/** Suggests the keys and the fixed values that the schema has for the place of the cursor. */
export function completeJson(context: CompletionContext): CompletionResult | null {
  const { state, pos, explicit } = context;
  const from = context.matchBefore(/"?[\w-]*/)?.from ?? pos;
  const before = state.sliceDoc(0, from).trimEnd();
  const isValue = before.endsWith(":");
  if (from === pos && !explicit && !isValue) return null;

  let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1);
  const isInsideText = ["String", "PropertyName"].includes(node.name) && node.from < from;
  if (isInsideText || !/[:{,]$/.test(before)) return null;
  node = syntaxTree(state).resolveInner(from, -1);
  while (node && node.name !== "Object" && node.name !== "Array") node = node.parent;
  if (node?.name !== "Object") return null;

  const validFor = /^"?[\w-]*$/;
  if (isValue) {
    const key = /"([^"]*)"\s*:$/.exec(before)?.[1] ?? "";
    const values = getSchemas(state, node)
      .flatMap(({ properties }) => getOptions(properties?.[key]))
      .flatMap((schema) => schema.enum ?? (schema.type === "null" ? [null] : (schema.const ?? [])));
    const options = [...new Set(values)].map((value) => createOption(JSON.stringify(value), "enum"));
    return { from, options, validFor };
  }

  const used = getProperties(state, node).filter((property) => property.from !== from);
  const properties = Object.entries(
    Object.assign({}, ...getMatchingSchemas(state, node).map(({ properties }) => properties)) as Record<string, Schema>,
  );
  const options = properties
    .filter(([key]) => !used.some((property) => property.key === key))
    .map(([key, { description }]) => createOption(JSON.stringify(key), "property", description));
  return { from, options, validFor };
}

function createOption(label: string, type: "enum" | "property", info?: string): Completion {
  return {
    label,
    displayLabel: label.replaceAll('"', ""),
    type,
    info,
    apply(view, completion, from, to) {
      // The editor closes the quotes when they are opened.
      const end = view.state.sliceDoc(to, to + 1) === '"' ? to + 1 : to;
      const needsColon = type === "property" && !/^\s*:/.test(view.state.sliceDoc(end));
      view.dispatch({
        ...insertCompletionText(view.state, needsColon ? `${label}: ` : label, from, end),
        annotations: pickedCompletion.of(completion),
      });
    },
  };
}

function getOptions(schema?: Schema): Schema[] {
  if (!schema) return [];
  const options = schema.anyOf ?? schema.oneOf;
  return options ? options.flatMap(getOptions) : [schema];
}

function getProperties(state: EditorState, object: SyntaxNode) {
  return object.getChildren("Property").map((property) => {
    const read = (node: SyntaxNode | null) => (node ? state.sliceDoc(node.from, node.to) : "");
    const name = property.getChild("PropertyName");
    return { from: property.from, key: read(name).slice(1, -1), value: read(property.lastChild) };
  });
}

/** Every schema that the object or list could have. */
function getSchemas(state: EditorState, node: SyntaxNode): Schema[] {
  const { parent } = node;
  if (parent?.name === "Array") return getSchemas(state, parent).flatMap(({ items }) => getOptions(items));
  if (parent?.name === "Property" && parent.parent) {
    const name = parent.getChild("PropertyName");
    const key = name ? state.sliceDoc(name.from + 1, name.to - 1) : "";
    return getMatchingSchemas(state, parent.parent).flatMap(({ properties }) => getOptions(properties?.[key]));
  }
  return parent?.name === "JsonText" ? getOptions(productJsonSchema as Schema) : [];
}

/** Only the ones for its `kind`, if it has a valid one. */
function getMatchingSchemas(state: EditorState, object: SyntaxNode): Schema[] {
  const schemas = getSchemas(state, object);
  const kind = getProperties(state, object).find(({ key }) => key === "kind")?.value;
  const matching = schemas.filter(({ properties }) => JSON.stringify(properties?.kind?.const) === kind);
  return matching.length > 0 ? matching : schemas;
}
