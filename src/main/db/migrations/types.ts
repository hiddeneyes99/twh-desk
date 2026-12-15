import type { SqlOperation } from '../adapter';

export interface Migration {
  version: number;
  name: string;
  statements: readonly SqlOperation[];
}
