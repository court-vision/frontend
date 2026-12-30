import type { BrowserPush } from "./push-kinds";

export type { BrowserPush, PushSupport } from "./push-kinds";

/** The app gets no push alerts yet. */
export const readBrowserPush = async (): Promise<BrowserPush> => ({ support: "unsupported", permission: null, endpoint: null, label: "iPhone" });
export const followBrowserPush = (_changed: () => void) => () => {};
