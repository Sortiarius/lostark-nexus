/** `node:fs` and `node:path` in the preview, for modules that use them only in functions the build calls. */
export const existsSync = () => true;
export const readFileSync = () => '';
export const join = (...parts: string[]) => parts.join('/');
export default { existsSync, readFileSync, join };
