export const PAGE_SIZE = 20;

export type SearchParams = Record<string, string | string[] | undefined>;

/** The first value of a URL search parameter, trimmed. Empty when it is missing. */
export function param(searchParams: SearchParams, name: string): string {
  const value = searchParams[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** The 1-based page number from the URL. Anything invalid is page 1. */
export function pageNumber(searchParams: SearchParams): number {
  const page = Number(param(searchParams, "page"));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function pageArgs(page: number) {
  return { skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE };
}
