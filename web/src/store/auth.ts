import { create } from "zustand";
import { getMe, login as loginApi } from "@/api/auth";
import { tokenStore } from "@/lib/http";
import type { AuthUser } from "@/types/api";

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  fetchMe: () => Promise<void>;
}

export const useAuthStore = create<AuthState>(set => ({
  token: tokenStore.get(),
  user: null,
  login: async (username, password) => {
    const result = await loginApi({ username, password });
    tokenStore.set(result.data.token);
    set({ token: result.data.token, user: result.data.user });
  },
  logout: () => {
    tokenStore.clear();
    set({ token: null, user: null });
  },
  fetchMe: async () => {
    const user = await getMe();
    set({ user: user.data });
  }
}));

if (typeof window !== "undefined") {
  window.addEventListener("domain-lite:unauthorized", () => {
    useAuthStore.setState({ token: null, user: null });
  });
}
