import "expo-sqlite/localStorage/install";
import { randomUUID } from "expo-crypto";
import { forgiving } from "./settings-file";

Object.defineProperty(globalThis, "localStorage", { value: forgiving(globalThis.localStorage), configurable: true });

// The engine has no crypto of its own. The desks name each send with one of these.
const g = globalThis as { crypto?: Partial<Crypto> };
g.crypto ??= {};
g.crypto.randomUUID ??= randomUUID as Crypto["randomUUID"];
