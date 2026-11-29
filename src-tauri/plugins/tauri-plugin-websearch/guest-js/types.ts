export interface SearchResult {
  title: string
  url: string
  snippet: string
  published_at?: string
}

export interface FetchedPage {
  url: string
  title: string
  content: string
  truncated: boolean
}

/** A JSON search API described by its user; `CustomFormat` in provider.rs. */
export interface CustomFormat {
  headers: string
  body: string
  results: string
  title: string
  url: string
  snippet: string
  date: string
}
