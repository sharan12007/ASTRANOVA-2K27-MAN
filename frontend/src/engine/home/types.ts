/** Shared state handed to every home-page engine module. */
export interface CatApi {
  log(msg: string, o?: Record<string, unknown>): void;
  say(text: string, ms?: number): void;
  perch(el: Element | null, user?: boolean, fx?: number): void;
  hold(el: Element | null): void;
  react(kind: 'happy' | 'sad' | 'alert' | 'coin'): void;
  start(): void;
  setZone(el: Element): void;
}

export interface HomeContext {
  Cat: CatApi;
  /** `started` flips to true once the loader hands over to the page. */
  state: { started: boolean };
  fireStart: () => void;
  hero: { spans: HTMLElement[]; text: string };
}
