/** Absolute POSIX paths only: all FeltDB's file runtime asks for. */
export function resolve(...parts: string[]) {
  const out: string[] = [];
  for (const piece of parts.join("/").split("/")) { if (piece === "..") out.pop(); else if (piece && piece !== ".") out.push(piece); }
  return `/${out.join("/")}`;
}
export const join = resolve;
export const dirname = (path: string) => resolve(path, "..");
export const basename = (path: string) => path.split("/").pop() ?? "";
