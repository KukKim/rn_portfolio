import {
  requestFacebookChallenge,
  requestSignin,
  requestSignup,
  requestSocialSignin,
} from "@/src/features/auth";
import { addErrorLog } from "@/src/features/logging";
import { ApiError } from "@/src/features/network";
import { useAppDispatch } from "@/src/shared/hooks/redux";
import { useTranslation } from "@/src/shared/hooks/translation";
import { updateUserInfo } from "@/src/store/userInfoSlice";
import {
  CommonInput,
  CommonText,
  SocialLoginButton,
  TextButton,
} from "@kukkim/react-native-ui";
import * as AppleAuthentication from "expo-apple-authentication"; // Only for iOS
import {
  makeRedirectUri,
  ResponseType,
  useAuthRequest,
} from "expo-auth-session";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Alert, Platform, View } from "react-native";
import {
  AccessToken,
  AuthenticationToken,
  LoginManager,
} from "react-native-fbsdk-next";
import {
  GoogleOneTapSignIn,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
} from "react-native-nitro-google-signin";

GoogleOneTapSignIn.configure({ webClientId: "autoDetect" });
WebBrowser.maybeCompleteAuthSession();

// Endpoint
const discovery = {
  authorizationEndpoint: "https://github.com/login/oauth/authorize",
  tokenEndpoint: "https://github.com/login/oauth/access_token",
};
const githubRedirectUri = makeRedirectUri({
  scheme: "rnportfolio",
  path: "auth/github",
});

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
  const challenge = await requestFacebookChallenge();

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

// TODO : Apple developer 결제 이후에 IOS 테스트 필요.
export default function LoginModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const dispatch = useAppDispatch();

  const handleLogin = () => {
    requestSignin({ email, password })
      .then((response) => {
        if (response?.success) {
          dispatch(
            updateUserInfo({
              ...response.data,
              email: email,
            }),
          );
        }
      })
      .catch(() => {
        Alert.alert("Login Failed", "Something wrong");
      });
  };

  const handleGuestLogin = () => {
    requestSignup({
      accountType: "GUEST",
    }).then((response) => {
      if (response?.success) {
        dispatch(updateUserInfo(response.data));
      } else {
        if (response?.status === 500) {
          addErrorLog(
            new Error(`Server error during signup: ${response.message}`),
          );
          Alert.alert("Signup Failed", "Something wrong.");
        } else {
          addErrorLog(new Error(`Server not respond`));
          Alert.alert("Server not respond");
        }
      }
    });
  };

  const showSignupModal = () => {
    router.dismiss();
    router.push("/signUpModal");
  };

  const [request, , promptAsync] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID ?? "",
      scopes: ["user:email"],
      redirectUri: githubRedirectUri,
      responseType: ResponseType.Code,
    },
    discovery,
  );

  const githubLogin = async () => {
    const gihubCodeVerifier = request?.codeVerifier;
    if (!(gihubCodeVerifier && process.env.EXPO_PUBLIC_GITHUB_CLIENT_ID)) {
      Alert.alert("로그인 준비 중", "잠시 후 다시 시도해주세요.");
      return;
    }

    let response = await promptAsync();

    const code = response.params?.code;
    const type = response.type;
    if (type === "success") {
      requestSocialSignin({
        provider: "github",
        code: code,
        codeVerifier: gihubCodeVerifier,
      })
        .then((r) => {
          if (r?.success) {
            dispatch(updateUserInfo(r.data));
          }
        })
        .catch((error) => {
          if (error instanceof ApiError) {
            Alert.alert("GitHub Login Failed", error.message);
          } else {
            Alert.alert("GitHub Login Failed", "Try again later.");
          }
        });
    } else if (type === "cancel" || type === "dismiss") {
      return;
    }
  };

  const facebookLogin = async () => {
    try {
      let response: Awaited<ReturnType<typeof requestSocialSignin>>;

      if (Platform.OS === "ios") {
        const credential = await getFacebookIosCredential();
        if (!credential) return;

        response = await requestSocialSignin({
          provider: "facebook",
          tokenType: "limited",
          challengeId: credential.challengeId,
          authenticationToken: credential.authenticationToken,
        });
      } else {
        const credential = await getFacebookAndroidCredential();
        if (!credential) return;

        response = await requestSocialSignin({
          provider: "facebook",
          tokenType: "access",
          accessToken: credential.accessToken,
        });
      }

      const user = response.data;
      if (!response.success || !user?.token) {
        throw new Error("서비스 로그인 세션을 받지 못했습니다.");
      }

      dispatch(
        updateUserInfo({
          ...user,
          id: String(user.id),
          name: user.name ?? undefined,
          email: user.email ?? undefined,
          imgUri: user.imgUri ?? undefined,
        }),
      );

      router.dismiss();
    } catch (error) {
      Alert.alert(
        "Facebook 로그인 실패",
        error instanceof Error ? error.message : "다시 시도해주세요.",
      );
    }
  };

  const googleLogin = async () => {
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
        Alert.alert(
          "Google 로그인 실패",
          "선택할 Google 계정을 찾지 못했습니다.",
        );
        return;
      }

      if (!isSuccessResponse(result)) return;

      const { idToken } = result.data;
      if (!idToken) {
        Alert.alert("Google 로그인 실패", "Google ID Token을 받지 못했습니다.");
        return;
      }

      const response = await requestSocialSignin({
        provider: "google",
        idToken,
      });

      const user = response.data;
      if (!response.success || !user?.token) {
        Alert.alert("Google 로그인 실패", "앱 로그인 세션을 받지 못했습니다.");
        return;
      }

      dispatch(
        updateUserInfo({
          ...user,
          id: String(user.id),
          name: user.name ?? undefined,
          email: user.email ?? undefined,
          imgUri: user.imgUri ?? undefined,
        }),
      );

      router.dismiss();
    } catch (error) {
      Alert.alert(
        "Google 로그인 실패",
        error instanceof ApiError ? error.message : "다시 시도해주세요.",
      );
    }
  };

  const handleSocialLogin = async (provider: string) => {
    try {
      if (provider === "github") {
        await githubLogin();
      } else if (provider === "facebook") {
        await facebookLogin();
      } else if (provider === "google") {
        await googleLogin();
      } else {
        console.log("Provider login attempt for:", provider);
      }
    } catch (error) {
      console.error("Error during social login:", error);
      Alert.alert("Login Failed", "An error occurred during social login.");
    }
  };

  return (
    <View className="flex-1">
      <CommonText>{t("auth.loginTitle")}</CommonText>
      <CommonInput
        title={t("common.email")}
        value={email}
        onChangeText={setEmail}
      />
      <CommonInput
        title={t("auth.password")}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />
      <View className="flex-row">
        <TextButton
          title={t("auth.login")}
          disabled={!email || !password}
          onPress={handleLogin}
        />
        <TextButton title={t("auth.signup")} onPress={showSignupModal} />
      </View>
      <TextButton title={t("auth.guestLogin")} onPress={handleGuestLogin} />
      {Platform.OS === "ios" && (
        <SocialLoginButton
          provider="apple"
          onPress={async () => {
            try {
              const credential = await AppleAuthentication.signInAsync({
                requestedScopes: [
                  AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
                  AppleAuthentication.AppleAuthenticationScope.EMAIL,
                ],
              });
              // signed in
            } catch (e) {
              if (e.code === "ERR_REQUEST_CANCELED") {
                // handle that the user canceled the sign-in flow
              } else {
                // handle other errors
              }
            }
          }}
        />
      )}
      <SocialLoginButton
        provider="facebook"
        onPress={() => {
          handleSocialLogin("facebook");
        }}
      />
      <SocialLoginButton
        provider="google"
        onPress={() => handleSocialLogin("google")}
      />
      {/* <SocialLoginButton provider="naver" /> */}
      <SocialLoginButton
        provider="github"
        onPress={() => handleSocialLogin("github")}
      />
    </View>
  );
}
