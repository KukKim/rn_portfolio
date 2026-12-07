import * as AppleAuthentication from "expo-apple-authentication"; // Only for iOS
import { Platform } from "react-native";
import {
  AccessToken,
  AuthenticationToken,
  LoginManager,
} from "react-native-fbsdk-next";
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
} from "react-native-nitro-google-signin";
import { ApiError, apiRequest, type ApiResponse } from "../features/network";
import type {
  Auth,
  ChallengeResponse,
  RequestChallenge,
  RequestCheckToken,
  RequestSignIn,
  RequestSignUp,
  RequestSocialSignIn,
  SignInResponse,
} from "../shared/types/auth";

import { addLog } from "./logging";

interface RegisterPushTokenRequest {
  id: string;
  authToken: string;
  pushToken: string;
  platform: "ios" | "android";
}

interface UpdateUserInfoRequest {
  id: string;
  imgUri?: string;
  name?: string;
  email?: string;
}

GoogleOneTapSignIn.configure({ webClientId: "autoDetect" });

export function requestCheckToken(
  token: string,
): Promise<ApiResponse<{ id: number | string }>> {
  return apiRequest<ApiResponse<{ id: number | string }>, RequestCheckToken>(
    "/check",
    {
      method: "POST",
      body: { token },
    },
  );
}

export const requestSignup = <TResponse>(
  signupData: RequestSignUp,
): Promise<TResponse> => {
  addLog({
    title: "Signup Attempt",
  });
  return apiRequest<TResponse, RequestSignUp>("/signup", {
    method: "POST",
    body: signupData,
  });
};

// TODO: 후에 POST 로 변경 필요. POST에서 SSL로 변경
export const requestSignin = <TResponse>(
  signinData: RequestSignIn,
): Promise<TResponse> => {
  addLog({
    title: "Signin Attempt",
  });

  const params = new URLSearchParams({
    email: signinData.email,
    password: signinData.password,
  });

  return apiRequest<TResponse>(`/signin?${params.toString()}`, {
    method: "GET",
  });
};

//TODO: back-end에서 authToken안쓰임
export const registerPushToken = <TResponse>(
  authToken: string,
  pushToken: string,
  id: string,
): Promise<TResponse> => {
  return apiRequest<TResponse, RegisterPushTokenRequest>("/registerpushtoken", {
    method: "POST",
    body: {
      id,
      authToken,
      pushToken,
      platform: Platform.OS === "ios" ? "ios" : "android",
    },
  });
};

export const requestUpdateUserInfo = <TResponse>(
  id: string,
  imgUri?: string,
  name?: string,
  email?: string,
): Promise<TResponse> => {
  return apiRequest<TResponse, UpdateUserInfoRequest>("/updateuserinfo", {
    method: "PATCH",
    body: {
      id,
      imgUri,
      name,
      email,
    },
  });
};

export function requestSocialSignin(
  data: RequestSocialSignIn,
): Promise<ApiResponse<Auth>> {
  addLog({
    title: "Signin Attempt",
  });
  return apiRequest<ApiResponse<Auth>, RequestSocialSignIn>("/social-signin", {
    method: "POST",
    body: data,
  });
}

export function requestChallenge(
  data: RequestChallenge,
): Promise<ApiResponse<ChallengeResponse>> {
  return apiRequest<ApiResponse<ChallengeResponse>, RequestChallenge>(
    `/challenge`,
    {
      method: "POST",
      body: data,
    },
  );
}

async function getFacebookAndroidCredential() {
  const result = await LoginManager.logInWithPermissions(["public_profile"]);
  if (result.isCancelled) return null;

  const credential = await AccessToken.getCurrentAccessToken();

  if (!credential?.accessToken) {
    throw new Error("Facebook 액세스 토큰을 받지 못했습니다.");
  }

  return { accessToken: credential.accessToken };
}

async function getFacebookIosCredential() {
  const challenge = await requestChallenge({ provider: "facebook" });

  if (
    !challenge.success ||
    !challenge.data?.challengeId ||
    !challenge.data.nonce
  ) {
    throw new Error("Facebook 로그인을 준비하지 못했습니다.");
  }

  const { challengeId, nonce } = challenge.data;

  const result = await LoginManager.logInWithPermissions(
    ["public_profile"],
    "limited",
    nonce,
  );

  if (result.isCancelled) return null;

  const credential = await AuthenticationToken.getAuthenticationTokenIOS();

  if (!credential?.authenticationToken) {
    throw new Error("Facebook 인증 토큰을 받지 못했습니다.");
  }

  return {
    challengeId,
    authenticationToken: credential.authenticationToken,
  };
}

export const googleLogin = async (): Promise<SignInResponse> => {
  try {
    if (Platform.OS === "android") {
      await GoogleOneTapSignIn.checkPlayServices();
    }

    let result = await GoogleOneTapSignIn.signIn();

    if (isNoSavedCredentialFoundResponse(result)) {
      result = await GoogleOneTapSignIn.createAccount();
    }

    if (isNoSavedCredentialFoundResponse(result)) {
      result = await GoogleOneTapSignIn.presentExplicitSignIn();
    }

    if (isNoSavedCredentialFoundResponse(result)) {
      return {
        success: false,
        message: {
          type: "error",
          title: "Google SignIn failed",
          message: "Cannot find saved credentials. Please try again.",
        },
      };
    }
    if (isCancelledResponse(result))
      return {
        success: false,
        message: {
          type: "error",
          title: "Google SignIn cancelled",
          message: "Google SignIn cancelled.",
        },
      };

    if (!isSuccessResponse(result))
      return {
        success: false,
        message: {
          type: "error",
          title: "Google SignIn failed",
          message: "Google SignIn failed. Please try again.",
        },
      };

    const { idToken } = result.data;
    if (!idToken) {
      return {
        success: false,
        message: {
          type: "error",
          title: "Google SignIn failed",
          message: "Cannot find ID Token. Please try again.",
        },
      };
    }

    const response = await requestSocialSignin({
      provider: "google",
      idToken,
    });

    const user = response.data;
    if (!response.success || !user?.token) {
      return {
        success: false,
        message: {
          type: "error",
          title: "Google SignIn failed",
          message: "Cannot find user session. Please try again.",
        },
      };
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
  } catch (error) {
    return {
      success: false,
      message: {
        type: "error",
        title: "Google SignIn failed",
        message:
          error instanceof ApiError ? error.message : "다시 시도해주세요.",
      },
    };
  }
};

export const appleLogin = async () => {
  try {
    const challenge = await requestChallenge({ provider: "apple" });

    if (
      !challenge.success ||
      !challenge.data?.challengeId ||
      !challenge.data.nonce
    ) {
      throw new Error("Apple SignIn not prepared. Please try again later.");
    }

    const { challengeId, nonce } = challenge.data;
    const credential = await AppleAuthentication.signInAsync({ nonce });

    if (!credential.identityToken) {
      throw new Error(
        "Apple SignIn failed to receive identity token. Please try again.",
      );
    }

    const response = await requestSocialSignin({
      provider: "apple",
      challengeId,
      identityToken: credential.identityToken,
    });

    const user = response.data;

    if (!response.success || !user?.token) {
      throw new Error(
        "Apple SignIn failed to receive user session. Please try again.",
      );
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
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ERR_REQUEST_CANCELED"
    ) {
      return;
    }
    return {
      success: false,
      message: {
        type: "error",
        title: "Apple SignIn failed",
        message: error instanceof Error ? error.message : "Please try again.",
      },
    };
  }
};

export const facebookLogin = async (): Promise<SignInResponse> => {
  try {
    let response: Awaited<ReturnType<typeof requestSocialSignin>>;

    if (Platform.OS === "ios") {
      const credential = await getFacebookIosCredential();
      if (!credential)
        throw new Error("Could not get Facebook login credentials for iOS.");

      response = await requestSocialSignin({
        provider: "facebook",
        tokenType: "limited",
        challengeId: credential.challengeId,
        authenticationToken: credential.authenticationToken,
      });
    } else {
      const credential = await getFacebookAndroidCredential();
      if (!credential)
        throw new Error(
          "Could not get Facebook login credentials for Android.",
        );

      response = await requestSocialSignin({
        provider: "facebook",
        tokenType: "access",
        accessToken: credential.accessToken,
      });
    }

    const user = response.data;
    if (!response.success || !user?.token) {
      throw new Error("Could not receive Facebook login session.");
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
  } catch (error) {
    return {
      success: false,
      message: {
        type: "error",
        title: "Facebook SignIn failed",
        message: error instanceof Error ? error.message : "Please try again.",
      },
    };
  }
};
