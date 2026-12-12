export type Scheme = "light" | "dark" | "system";

/** Applies `scheme` to the tab, or only reads the current mode without it. */
export interface SchemeRequest {
  tabId: number;
  scheme?: Scheme;
}

export interface SchemeResponse {
  /** The tab's mode after the request, or null if it could not be determined. */
  mode: Scheme | null;
  error?: string;
}

/** Sent to an open popup when a tab's mode was changed from outside it. */
export interface ModeChanged {
  changed: number;
}
