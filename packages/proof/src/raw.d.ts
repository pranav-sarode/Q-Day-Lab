/** Vite's ?raw import: the file's text, exactly as it is on disk. (The web app gets the same type from vite/client.) */
declare module '*?raw' {
  const text: string;
  export default text;
}