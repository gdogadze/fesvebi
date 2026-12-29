import { z } from "zod";

export const municipalitySchema = z.object({ id: z.string(), nameKa: z.string() });
