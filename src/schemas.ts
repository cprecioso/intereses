import * as z from "zod/mini";

const amount = z.number().check(z.gte(0));
const amountOrNone = z.nullable(z.number().check(z.gt(0)));

export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Which of the two rates the user typed. The other one is computed. */
  rateType: z.enum(["TAE", "TIN"]),
  /** Fraction: 0.04 is 4 %. */
  rate: amount,
  paymentsPerYear: z.int().check(z.gte(1)),
  /** Most money the product accepts, in euros. null = no limit. */
  max: amountOrNone,
  monthlyFee: amount,
  yearlyFee: amount,
  /** Tax withheld at every payment (before compounding) or once a year. */
  taxTiming: z.enum(["payment", "year"]),
});

export const dataSchema = z.object({
  /** Their order decides ties. */
  products: z.array(productSchema),
  /** null = the user hasn't said yet. */
  total: amountOrNone,
  taxRate: z.number().check(z.gte(0), z.lte(1)),
  /** Ids of the products the user has turned off. */
  excluded: z.array(z.string()),
});

export type Product = z.infer<typeof productSchema>;
export type Data = z.infer<typeof dataSchema>;
