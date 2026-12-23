import { data } from 'react-router';
import { BASE_PATH } from './config';
import type { Catalog, ColorMap, Pattern } from './types';

const cache = new Map<string, Promise<unknown>>();

/** Fetches static JSON from /public once per session; pattern data never changes at runtime. */
export function fetchJson<T>(path: string): Promise<T> {
  let request = cache.get(path) as Promise<T> | undefined;
  if (!request) {
    request = fetch(`${BASE_PATH}${path}`).then(async (res) => {
      if (!res.ok) throw data('Not found', { status: res.status });
      try {
        return (await res.json()) as T;
      } catch {
        // Static hosts and the dev server answer unknown paths with index.html.
        throw data('Not found', { status: 404 });
      }
    });
    request.catch(() => cache.delete(path));
    cache.set(path, request);
  }
  return request;
}

export const getCatalog = () => fetchJson<Catalog>('/catalog.json');
export const getColors = () => fetchJson<ColorMap>('/dmc.json');
export const getPattern = (system: string, game: string, character: string, file: string) =>
  fetchJson<Pattern>(`/patterns/${system}/${game}/${character}/${file}`);

export function asset(path: string) {
  return `${BASE_PATH}/${path.replace(/^\//, '')}`;
}
