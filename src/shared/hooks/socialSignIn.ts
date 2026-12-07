import {
  appleLogin,
  facebookLogin,
  googleLogin,
  requestSocialSignin,
} from "@/src/features/auth";
import type {
  RequestSocialSignIn,
  SignInResponse,
} from "@/src/shared/types/auth";
import {
  makeRedirectUri,
  ResponseType,
  useAuthRequest,
} from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";

export type SocialProvider = RequestSocialSignIn["provider"];

const githubClientId = process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID ?? "";

const githubDiscovery = {
  authorizationEndpoint: "https://github.com/login/oauth/authorize",
  tokenEndpoint: "https://github.com/login/oauth/access_token",
};

const githubRedirectUri = makeRedirectUri({
  scheme: "rnportfolio",
  path: "auth/github",
});

WebBrowser.maybeCompleteAuthSession();

export function useSocialSignin() {
  const [request, , promptAsync] = useAuthRequest(
    {
      clientId: githubClientId,
      scopes: ["user:email"],
      redirectUri: githubRedirectUri,
      responseType: ResponseType.Code,
      usePKCE: true,
    },
    githubDiscovery,
  );

  async function signInWithGithub(): Promise<SignInResponse | undefined> {
    const codeVerifier = request?.codeVerifier;

    if (!githubClientId || !codeVerifier) {
      throw new Error(
        "GitHub Sign In is not ready. Please check your GitHub client ID and code verifier.",
      );
    }

    const result = await promptAsync();

    if (result.type === "cancel" || result.type === "dismiss") {
      return;
    }

    if (result.type !== "success") {
      throw new Error("GitHub authentication failed.");
    }

    const code = result.params.code;
    if (!code) {
      throw new Error("Failed to receive GitHub authentication code.");
    }

    const response = await requestSocialSignin({
      provider: "github",
      code,
      codeVerifier,
    });

    const user = response.data;
    if (!response.success || !user?.token) {
      throw new Error("Failed to receive app login session.");
    }

    return {
      success: true,
      data: {
        ...user,
        id: String(user.id),
        name: user.name ?? undefined,
        email: user.email ?? undefined,
        imgUri: user.imgUri ?? undefined,
      },
    };
  }

  async function signIn(
    provider: SocialProvider,
  ): Promise<SignInResponse | undefined> {
    switch (provider) {
      case "github":
        return signInWithGithub();
      case "facebook":
        return facebookLogin();
      case "google":
        return googleLogin();
      case "apple":
        return appleLogin();
    }
  }

  return { signIn };
}
