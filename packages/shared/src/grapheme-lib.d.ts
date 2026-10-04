declare module 'graphemer' {
  export default class Graphemer {
    splitGraphemes(value: string): string[];
    countGraphemes(value: string): number;
  }
}
