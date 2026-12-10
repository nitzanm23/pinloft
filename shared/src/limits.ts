/**
 * PinLoft: shared limits.
 *
 * The sizes both sides agree on. The client uses them to trim context and stop a request before it
 * is sent. The server enforces them on every request it receives.
 */

/** The most messages sent with one chat request, the system instruction included. */
export const MAX_CHAT_MESSAGES = 40;

/** The longest single message, in characters. */
export const MAX_MESSAGE_CHARS = 12_000;

/** The most characters in one chat request, all messages together. */
export const MAX_CONTEXT_CHARS = 24_000;

/** The longest image prompt, in characters (FLUX models accept about 2,000). */
export const MAX_IMAGE_PROMPT_CHARS = 2_000;

/** The longest persona instruction, in characters. */
export const MAX_SYSTEM_CHARS = 2_000;

/** Sampling temperature: 0 is focused and repeatable, 1.5 is loose and surprising. */
export const TEMPERATURE = { min: 0, max: 1.5, default: 0.7 } as const;

/** The longest answer a model may write, in tokens. */
export const MAX_OUTPUT_TOKENS = 1_024;
