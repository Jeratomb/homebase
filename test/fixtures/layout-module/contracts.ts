import { z } from "zod";

export const layoutSchema = z.object({ label: z.string().min(1) });
