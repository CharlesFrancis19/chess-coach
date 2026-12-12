export interface GithubProfile {
  id: string;
  login: string;
  email: string;
}

export interface GithubClient {
  exchangeCode(code: string): Promise<string>;
  fetchProfile(accessToken: string): Promise<GithubProfile>;
}

interface GithubUser {
  id: number;
  login: string;
  email: string | null;
}

interface GithubEmail {
  email: string;
  primary: boolean;
  verified: boolean;
}

export interface GithubConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
}

const API_HEADERS = {
  accept: "application/vnd.github+json",
  "user-agent": "chess-coach",
  "x-github-api-version": "2022-11-28",
};

export function readGithubConfig(env: NodeJS.ProcessEnv): GithubConfig | null {
  const clientId = env.GITHUB_CLIENT_ID;
  const clientSecret = env.GITHUB_CLIENT_SECRET;
  const callbackUrl = env.GITHUB_CALLBACK_URL;

  if (!clientId || !clientSecret || !callbackUrl) {
    return null;
  }

  return { clientId, clientSecret, callbackUrl };
}

export function createGithubClient(config: GithubConfig): GithubClient {
  return {
    async exchangeCode(code: string): Promise<string> {
      const response = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { ...API_HEADERS, "content-type": "application/json" },
        body: JSON.stringify({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.callbackUrl,
        }),
      });

      if (!response.ok) {
        throw new Error(`GitHub token exchange failed: ${response.status}`);
      }

      const data = (await response.json()) as { access_token?: string; error?: string };
      if (!data.access_token) {
        throw new Error(`GitHub token exchange error: ${data.error ?? "unknown"}`);
      }

      return data.access_token;
    },

    async fetchProfile(accessToken: string): Promise<GithubProfile> {
      const headers = { ...API_HEADERS, authorization: `Bearer ${accessToken}` };
      const [userResponse, emailsResponse] = await Promise.all([
        fetch("https://api.github.com/user", { headers }),
        fetch("https://api.github.com/user/emails", { headers }),
      ]);

      if (!userResponse.ok || !emailsResponse.ok) {
        throw new Error("No se pudo leer el perfil de GitHub");
      }

      const user = (await userResponse.json()) as GithubUser;
      const emails = (await emailsResponse.json()) as GithubEmail[];
      const verified = emails.filter((entry) => entry.verified);
      const chosen = verified.find((entry) => entry.primary) ?? verified[0];

      if (!chosen) {
        throw new Error("La cuenta de GitHub no tiene un email verificado");
      }

      return { id: String(user.id), login: user.login, email: chosen.email.toLowerCase() };
    },
  };
}

export function githubAuthorizeUrl(config: GithubConfig, state: string): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.callbackUrl);
  url.searchParams.set("scope", "user:email");
  url.searchParams.set("state", state);
  return url.toString();
}
