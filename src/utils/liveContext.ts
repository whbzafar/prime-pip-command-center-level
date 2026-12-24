/**
 * Tells the live voice assistant what the user is looking at, without loading the assistant.
 * The assistant is a large download that only starts after the first screen; it picks up the latest message when it arrives.
 */
let last = ''; let listener: ((text: string) => void) | null = null;
export const liveContext = (text: string) => { last = text; listener?.(text); };
export const listenLiveContext = (fn: (text: string) => void) => { listener = fn; if (last) fn(last); };
