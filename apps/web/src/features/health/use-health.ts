import { healthResponseSchema } from '@app/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api-client';

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => apiRequest('/health', { schema: healthResponseSchema, acceptedStatuses: [503] }),
  });
}
