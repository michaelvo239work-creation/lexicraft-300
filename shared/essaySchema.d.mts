export function plain(s: unknown): string;
export function isVocabFormat(raw: unknown): boolean;
export function fromVocabFormat(raw: unknown): Record<string, unknown>;
export function cleanBuilders(raw: unknown, essayText: string): Record<string, any>[];
export function cleanStudio(raw: unknown, essayText?: string): Record<string, any> | undefined;
