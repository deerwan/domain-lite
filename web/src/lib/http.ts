import axios, { type AxiosRequestConfig } from "axios";
import type { ApiResult } from "@/types/api";

const TOKEN_KEY = "domain-lite-token";

export const tokenStore = {
  get(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  },
  set(token: string): void {
    localStorage.setItem(TOKEN_KEY, token);
  },
  clear(): void {
    localStorage.removeItem(TOKEN_KEY);
  }
};

const http = axios.create({
  timeout: 10000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json"
  }
});

http.interceptors.request.use(config => {
  const token = tokenStore.get();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

http.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      tokenStore.clear();
      window.dispatchEvent(new Event("domain-lite:unauthorized"));
      if (!window.location.hash.startsWith("#/login")) {
        window.location.hash = "#/login";
      }
    }
    return Promise.reject(error);
  }
);

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    return data?.message || error.message || "请求失败";
  }
  if (error instanceof Error) return error.message;
  return "请求失败";
}

export async function apiRequest<T>(
  config: AxiosRequestConfig
): Promise<ApiResult<T>> {
  const response = await http.request<ApiResult<T>>(config);
  const body = response.data;
  if (!body || typeof body.code !== "number") {
    throw new Error("服务端响应格式异常");
  }
  if (body.code !== 0) {
    throw new Error(body.message || `请求失败（${body.code}）`);
  }
  return body;
}

export function apiGet<T>(url: string, params?: Record<string, unknown>) {
  return apiRequest<T>({ method: "get", url, params });
}

export function apiPost<T>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig
) {
  return apiRequest<T>({ ...config, method: "post", url, data });
}

export function apiPut<T>(url: string, data?: unknown) {
  return apiRequest<T>({ method: "put", url, data });
}

export function apiDelete<T>(url: string, data?: unknown) {
  return apiRequest<T>({ method: "delete", url, data });
}
