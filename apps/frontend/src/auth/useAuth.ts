import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, onUnauthorized } from "@/api/client";
import { auth, system } from "@/api/services";
import type { LoginInput, MeResponse, RegisterInput } from "@/types/api";

export const ME_KEY = ["me"] as const;

/** Is the REELFORGE API reachable? The app shows an honest offline screen when it is not. */
export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const h = await system.health();
      if (h.service !== "reelforge-api") throw new ApiError(0, "not_reelforge", "This server is not the REELFORGE API.");
      return h;
    },
    retry: 1,
    staleTime: 60_000,
  });
}

/** Current session from the server. The httpOnly cookie is the only source of truth. */
export function useMe() {
  const health = useHealth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ME_KEY, queryFn: auth.me, enabled: health.isSuccess, staleTime: 30_000, retry: 1 });

  useEffect(
    () =>
      onUnauthorized(() => {
        qc.setQueryData<MeResponse>(ME_KEY, (old) => (old ? { ...old, user: null } : old));
      }),
    [qc],
  );

  return {
    health,
    query: q,
    me: q.data,
    user: q.data?.user ?? null,
    features: q.data?.features,
    loading: health.isPending || (health.isSuccess && q.isPending),
    offline: health.isError,
  };
}

export function useSignIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginInput) => auth.login(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ME_KEY }),
  });
}

export function useSignUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RegisterInput) => auth.register(body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ME_KEY }),
  });
}

export function useSignOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: auth.logout,
    onSettled: () => {
      // Drop every cached server response so the next account starts clean.
      const me = qc.getQueryData<MeResponse>(ME_KEY);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "health" });
      if (me) qc.setQueryData<MeResponse>(ME_KEY, { ...me, user: null });
    },
  });
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Something went wrong. Try again.";
}
