import { healthResponseSchema } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../lib/api-client';

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet('/health', healthResponseSchema, [503]),
  });
}
