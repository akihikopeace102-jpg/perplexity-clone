import {
  SearchResultItem,
  SearchResults,
  SearXNGResponse,
  SearXNGResult
} from '@/lib/types'

import { BaseSearchProvider } from './base'

export class SearXNGSearchProvider extends BaseSearchProvider {
  async search(
    query: string,
    maxResults: number = 10,
    searchDepth: 'basic' | 'advanced' = 'basic',
    includeDomains: string[] = [],
    excludeDomains: string[] = []
  ): Promise<SearchResults> {
    const apiUrl = process.env.SEARXNG_API_URL
    this.validateApiUrl(apiUrl, 'SEARXNG')

    try {
      // Construct the URL with query parameters
      const url = new URL(`${apiUrl}/search`)
      url.searchParams.append('q', query)
      url.searchParams.append('format', 'json')
      url.searchParams.append('categories', 'general,images')

      // Apply search depth settings
      if (searchDepth === 'advanced') {
        url.searchParams.append('time_range', '')
        url.searchParams.append('safesearch', '0')
        url.searchParams.append('engines', 'google,bing,duckduckgo,wikipedia')
      } else {
        url.searchParams.append('time_range', 'year')
        url.searchParams.append('safesearch', '1')
        url.searchParams.append('engines', 'google,bing')
      }

      // Apply domain filters if provided
      if (includeDomains.length > 0) {
        url.searchParams.append('site', includeDomains.join(','))
      }

      // Fetch results from SearXNG
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Morphic/1.0 (+https://github.com/miurla/morphic)'
        }
      })

      if (!response.ok) {
        const errorText = await response.text().catch(() => '')
        console.error(`SearXNG API error (${response.status}):`, errorText.slice(0, 200))
        // Return empty results instead of throwing to avoid tool-call loops.
        return { results: [], query, images: [], number_of_results: 0 }
      }

      const contentType = response.headers.get('content-type') || ''
      const raw = await response.text()
      if (!contentType.includes('application/json')) {
        console.error('SearXNG non-JSON response:', contentType, raw.slice(0, 120))
        return { results: [], query, images: [], number_of_results: 0 }
      }

      let data: SearXNGResponse
      try {
        data = JSON.parse(raw) as SearXNGResponse
      } catch (e) {
        console.error('SearXNG JSON parse error:', (e as Error).message, raw.slice(0, 120))
        return { results: [], query, images: [], number_of_results: 0 }
      }

      const results = Array.isArray((data as any).results) ? data.results : []
      // Separate general results and image results, and limit to maxResults
      const generalResults = results
        .filter((result: any) => !result.img_src)
        .slice(0, maxResults)
      const imageResults = results
        .filter((result: any) => result.img_src)
        .slice(0, maxResults)

      // Format the results to match the expected SearchResults structure
      return {
        results: generalResults.map(
          (result: SearXNGResult): SearchResultItem => ({
            title: result.title,
            url: result.url,
            content: result.content
          })
        ),
        query: data.query,
        images: imageResults
          .map(result => {
            const imgSrc = result.img_src || ''
            if (imgSrc.startsWith('//')) return `${url.protocol}${imgSrc}`
            return imgSrc.startsWith('http') ? imgSrc : `${apiUrl}${imgSrc}`
          })
          .filter(Boolean),
        number_of_results: data.number_of_results
      }
    } catch (error) {
      console.error('SearXNG API error:', error)
      // Return empty results so the model can continue instead of looping.
      return { results: [], query, images: [], number_of_results: 0 }
    }
  }
}
