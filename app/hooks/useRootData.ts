import { useRouteLoaderData } from 'react-router';
import type { clientLoader } from '~/root';

function useRootData() {
  const data = useRouteLoaderData<typeof clientLoader>('root');
  if (!data) throw new Error('Root data is not loaded');
  return data;
}

export const useColors = () => useRootData().colors;
export const useCatalog = () => useRootData().catalog;
