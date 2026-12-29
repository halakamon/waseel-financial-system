import { endpoints } from '@/constants/endpoints';

// كل طلبات الإنترنت بتمرق من هون
export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${endpoints.baseUrl}${path}`);
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json() as Promise<T>;
}
