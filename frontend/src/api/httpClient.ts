import axios, { AxiosError } from 'axios';
import type { ApiErrorCode } from './types';

export const DAHIRA_SUSPENDED_EVENT = 'dahira:suspended';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode | string;
  public readonly retryAfterSeconds?: number;

  constructor(status: number, code: string, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

httpClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const axiosErr = error as AxiosError<{
        code?: string;
        message?: string;
        retryAfterSeconds?: number;
      }>;
      const status = axiosErr.response?.status ?? 0;
      const data = axiosErr.response?.data;
      const retryHeader = axiosErr.response?.headers?.['retry-after'] as string | undefined;
      const retryAfterSeconds =
        typeof data?.retryAfterSeconds === 'number'
          ? data.retryAfterSeconds
          : retryHeader
            ? Number.parseInt(retryHeader, 10)
            : undefined;

      const code = typeof data?.code === 'string' ? data.code : 'INTERNAL_ERROR';
      if (status === 403 && code === 'DAHIRA_SUSPENDED' && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(DAHIRA_SUSPENDED_EVENT));
      }

      return Promise.reject(
        new ApiError(
          status,
          code,
          typeof data?.message === 'string'
            ? data.message
            : status === 0
              ? 'Impossible de joindre le serveur. Vérifiez votre connexion.'
              : 'Une erreur est survenue.',
          Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
        ),
      );
    }
    return Promise.reject(error);
  },
);
