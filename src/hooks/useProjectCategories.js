import SummaryApi from '../common';
import { useResource } from './useResource';
import { ADMIN_CATALOG_CACHE } from '../utils/resourceCache';

const useProjectCategories = (scope = 'admin') => {
  const endpoint = scope === 'admin' ? SummaryApi.categoryBasePrices : SummaryApi.customerProjectCategories;
  const { data, loading, error, refresh } = useResource(endpoint.url, undefined, {
    cache: scope === 'admin' ? ADMIN_CATALOG_CACHE : undefined,
  });
  return { categories: Array.isArray(data) ? data : [], loading, error, reload: refresh };
};
export default useProjectCategories;
