type Say = (text: unknown, more?: unknown) => void;
export type ToastFn = Say & Record<"success" | "error" | "info" | "warning" | "message", Say>;
