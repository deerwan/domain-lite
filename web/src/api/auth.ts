import { apiGet, apiPost } from "@/lib/http";
import type { AuthUser, LoginData } from "@/types/api";

export function login(params: { username: string; password: string }) {
  return apiPost<LoginData>("/api/auth/login", params);
}

export function getMe() {
  return apiGet<AuthUser>("/api/auth/me");
}
