import { invoke } from '@tauri-apps/api/core'
import { SearchResult, FetchedPage, CustomFormat } from './types'

export { SearchResult, FetchedPage, CustomFormat } from './types'

export async function webSearch(
  query: string,
  count?: number,
  apiKey?: string,
  provider?: string,
  endpoint?: string,
  custom?: CustomFormat
): Promise<SearchResult[]> {
  return await invoke('plugin:websearch|web_search', {
    query,
    count,
    provider,
    apiKey,
    endpoint,
    custom,
  })
}

export async function webFetch(
  url: string,
  apiKey?: string,
  provider?: string,
  endpoint?: string,
  custom?: CustomFormat
): Promise<FetchedPage> {
  return await invoke('plugin:websearch|web_fetch', {
    url,
    provider,
    apiKey,
    endpoint,
    custom,
  })
}
