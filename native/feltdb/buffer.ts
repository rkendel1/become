/**
 * Buffer for Hermes. There, `subarray` on a Buffer gives back a plain Uint8Array, whose toString() is "70,74,51" and
 * not text, and FeltDB would take its own journal for damaged. This gives back a Buffer, as Node does.
 */
import { Buffer } from "buffer";
const plain = Uint8Array.prototype.subarray;
Buffer.prototype.subarray = function (this: Uint8Array, start?: number, end?: number) { return Object.setPrototypeOf(plain.call(this, start, end), Buffer.prototype); } as never;
export { Buffer };
