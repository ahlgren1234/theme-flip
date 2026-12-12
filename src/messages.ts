export type Scheme = "light" | "dark" | "system";

export interface SchemeRequest {
  tabId: number;
  scheme: Scheme;
}

export type SchemeResponse = { ok: true } | { ok: false; error: string };
