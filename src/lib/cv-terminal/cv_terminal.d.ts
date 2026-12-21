/* tslint:disable */
/* eslint-disable */

export class WebStatsView {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The escape codes that bring the emulator's screen up to date: only the cells that changed.
     */
    frame(): string;
    /**
     * A DOM key (`KeyboardEvent.key`). False once the view is done (q or Esc).
     */
    key(key: string, shift: boolean): boolean;
    /**
     * `input` is `{"stats": <the API's player stats>, "pos": "F-C"}`; the screen is `cols`×`rows` cells.
     */
    constructor(input: string, cols: number, rows: number, credit: string);
    /**
     * The emulator's new size; the next frame clears and draws it all again.
     */
    resize(cols: number, rows: number): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_webstatsview_free: (a: number, b: number) => void;
    readonly webstatsview_frame: (a: number) => [number, number];
    readonly webstatsview_key: (a: number, b: number, c: number, d: number) => number;
    readonly webstatsview_new: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly webstatsview_resize: (a: number, b: number, c: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
