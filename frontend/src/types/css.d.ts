import 'react';

declare module 'react' {
  // Allow CSS custom properties (e.g. style={{ '--i': 2 }}), which the design uses for staggered animations.
  interface CSSProperties {
    [key: `--${string}`]: string | number | undefined;
  }
}
