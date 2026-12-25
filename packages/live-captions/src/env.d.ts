declare module '*?url' {
  const url: string;
  export default url;
}
declare module '*/bergamot-translator.js' {
  export function loadBergamot(options: Record<string, unknown>): any;
}
