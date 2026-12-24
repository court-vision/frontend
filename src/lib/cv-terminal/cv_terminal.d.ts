/* tslint:disable */
/* eslint-disable */

export class WebShell {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The codes to write before the emulator resizes: they take the prompt off the screen.
     */
    beforeResize(): string;
    /**
     * One event of a stream a call is reading (Dime's answer), as JSON.
     */
    event(stream: number, event: string): void;
    /**
     * The pane was opened: the cat greets whoever did, until they type.
     */
    greet(): void;
    /**
     * What was typed or pasted (xterm's `onData`).
     */
    input(data: string): void;
    /**
     * `init` is JSON: `{cols, rows, origin, history, cwd, dimeLast, home, tzOffset, tzName}`.
     */
    constructor(init: string, host: any);
    /**
     * A click on one of Tab's choices (a `cv:pick/N` link).
     */
    pick(index: number): void;
    /**
     * Puts a line on the prompt without running it; false when something else is in front. `team`:
     * it needs a team, so a prompt outside one goes into one first.
     */
    put(line: string, team: boolean): boolean;
    /**
     * The emulator's new size, once it has reflowed.
     */
    resize(cols: number, rows: number): void;
    /**
     * Runs a line as if typed (a click on the pane's path).
     */
    run(line: string): void;
    /**
     * `{teams, demo, page, signedIn, user}`, as JSON.
     */
    setWorld(world: string): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_webshell_free: (a: number, b: number) => void;
    readonly webshell_beforeResize: (a: number) => [number, number];
    readonly webshell_event: (a: number, b: number, c: number, d: number) => [number, number];
    readonly webshell_greet: (a: number) => void;
    readonly webshell_input: (a: number, b: number, c: number) => void;
    readonly webshell_new: (a: number, b: number, c: any) => [number, number, number];
    readonly webshell_pick: (a: number, b: number) => void;
    readonly webshell_put: (a: number, b: number, c: number, d: number) => number;
    readonly webshell_resize: (a: number, b: number, c: number) => void;
    readonly webshell_run: (a: number, b: number, c: number) => void;
    readonly webshell_setWorld: (a: number, b: number, c: number) => [number, number];
    readonly wasm_bindgen_6ab03824c48b2dcc___convert__closures_____invoke___wasm_bindgen_6ab03824c48b2dcc___JsValue__core_7d5f0a2ba6a62c33___result__Result_____wasm_bindgen_6ab03824c48b2dcc___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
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
