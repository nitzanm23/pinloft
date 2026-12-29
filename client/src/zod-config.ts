/**
 * PinLoft: Zod settings.
 *
 * Zod builds faster validators with new Function when it may. The Content-Security-Policy allows
 * no eval, so Zod uses its plain validators from the start instead of trying and being refused.
 * main.tsx imports this module first, before any module that defines or runs a schema.
 */

import { z } from "zod";

z.config({ jitless: true });
