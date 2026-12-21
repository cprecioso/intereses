import { toJSONSchema } from "zod/mini";
import { productSchema } from "./schemas";

/** Load it only when it's needed: the generator is big. */
export const productJsonSchema = JSON.stringify(toJSONSchema(productSchema, { io: "input" }), null, 2);
