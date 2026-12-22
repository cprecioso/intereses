import { toJSONSchema } from "zod/mini";
import { productSchema } from "./schemas";

/** Load it only when it's needed: the generator is big. */
export const productJsonSchema = toJSONSchema(productSchema, { io: "input" });
