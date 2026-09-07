import { z } from "zod";

/**
 * Zod schema for the netrunner-cards-json v1 "pack" format (see repo README's
 * "Description of properties in schemas" section). Validation is strict:
 * unknown fields fail the build rather than being silently dropped, so a
 * schema drift upstream is caught at ingest time instead of producing a
 * quietly-broken card.
 */
export const TypeCodeSchema = z.enum([
  "identity",
  "event",
  "hardware",
  "program",
  "resource",
  "agenda",
  "asset",
  "ice",
  "operation",
  "upgrade",
]);
export type TypeCode = z.infer<typeof TypeCodeSchema>;

export const SideCodeSchema = z.enum(["corp", "runner"]);
export type SideCode = z.infer<typeof SideCodeSchema>;

export const FactionCodeSchema = z.enum([
  "anarch",
  "criminal",
  "shaper",
  "adam",
  "apex",
  "sunny-lebeau",
  "neutral-runner",
  "haas-bioroid",
  "jinteki",
  "nbn",
  "weyland-consortium",
  "neutral-corp",
]);
export type FactionCode = z.infer<typeof FactionCodeSchema>;

export const RawCardSchema = z
  .object({
    code: z.string().regex(/^\d{5}$/),
    title: z.string(),
    type_code: TypeCodeSchema,
    side_code: SideCodeSchema,
    faction_code: FactionCodeSchema,
    pack_code: z.string(),
    position: z.number().int(),
    quantity: z.number().int(),
    deck_limit: z.number().int(),
    uniqueness: z.boolean(),
    text: z.string().optional(),
    stripped_text: z.string().optional(),
    stripped_title: z.string().optional(),
    flavor: z.string().optional(),
    illustrator: z.string().optional(),
    keywords: z.string().nullish(),
    cost: z.number().int().nullish(),
    advancement_cost: z.number().int().nullish(),
    agenda_points: z.number().int().nullish(),
    strength: z.number().int().nullish(),
    memory_cost: z.number().int().nullish(),
    trash_cost: z.number().int().nullish(),
    base_link: z.number().int().nullish(),
    faction_cost: z.number().int().nullish(),
    influence_limit: z.number().int().nullish(),
    minimum_deck_size: z.number().int().nullish(),
  })
  .strict();
export type RawCard = z.infer<typeof RawCardSchema>;

export const RawCardListSchema = z.array(RawCardSchema);

export const RawPackSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    cycle_code: z.string(),
    position: z.number().int(),
    size: z.number().int().nullish(),
    date_release: z.string().nullish(),
    ffg_id: z.number().int().nullish(),
  })
  .strict();
export const RawPackListSchema = z.array(RawPackSchema);

export const RawCycleSchema = z
  .object({
    code: z.string(),
    name: z.string(),
    position: z.number().int(),
    size: z.number().int(),
    rotated: z.boolean(),
  })
  .strict();
export const RawCycleListSchema = z.array(RawCycleSchema);
