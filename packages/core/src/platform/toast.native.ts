import type { ToastFn } from "./toast-kinds";

/** The app's toasts: the root layout gives the way it draws them, as `<Toaster>` does on the web. */
let draw: ToastDraw = () => {};
export type ToastDraw = (kind: "plain" | "success" | "error" | "info" | "warning", text: unknown, more?: unknown) => void;
export const setToaster = (to: ToastDraw) => {
  draw = to;
};
const say = (kind: Parameters<ToastDraw>[0]) => (text: unknown, more?: unknown) => draw(kind, text, more);
export const toast: ToastFn = Object.assign(say("plain"), { success: say("success"), error: say("error"), info: say("info"), warning: say("warning"), message: say("plain") });
