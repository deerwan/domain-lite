import { apiGet, apiPost, apiPut } from "@/lib/http";
import type { AuthUser, LoginData } from "@/types/api";

export function login(params: { username: string; password: string }) {
  return apiPost<LoginData>("/api/auth/login", params);
}

export function getMe() {
  return apiGet<AuthUser>("/api/auth/me");
}

export function getSetupStatus() {
  return apiGet<{ initialized: boolean }>("/api/setup/status");
}

export function createInitialAdmin(params: {
  token: string;
  username: string;
  password: string;
}) {
  return apiPost<void>("/api/setup", params);
}

export function updateAccount(params: {
  username: string;
  current_password: string;
  new_password?: string;
}) {
  return apiPut<void>("/api/auth/account", params);
}
