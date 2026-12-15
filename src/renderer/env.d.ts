import type { TwhDeskApi } from '../shared/ipc';

declare global {
  interface Window {
    twhDesk?: TwhDeskApi;
  }
}

export {};
