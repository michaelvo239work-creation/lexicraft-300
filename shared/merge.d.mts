import type { AppData } from '../src/types';

export function mergeState(stored: Partial<AppData> | null | undefined, incoming: Partial<AppData> | null | undefined): AppData;
