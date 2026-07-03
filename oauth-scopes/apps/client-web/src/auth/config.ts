export const authConfig = {
  authBase: (import.meta.env.VITE_AUTH_BASE as string | undefined) ?? "http://localhost:4000",
  resourceBase: (import.meta.env.VITE_RESOURCE_BASE as string | undefined) ?? "http://localhost:4001",
  clientId: (import.meta.env.VITE_CLIENT_ID as string | undefined) ?? "client-web",
  redirectUri:
    (import.meta.env.VITE_REDIRECT_URI as string | undefined) ?? "http://localhost:5173/callback",
  scopes: ["profile:read", "notes:read", "notes:write"] as const,
};
