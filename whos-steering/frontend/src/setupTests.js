import { TextDecoder, TextEncoder } from 'node:util';

// Jest 27's jsdom environment does not expose the encoding APIs used by React Router.
globalThis.TextEncoder ??= TextEncoder;
globalThis.TextDecoder ??= TextDecoder;
