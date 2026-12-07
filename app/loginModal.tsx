import { requestSignin, requestSignup } from "@/src/features/auth";
import { ApiError, type ApiResponse } from "@/src/features/network";
import { useAppDispatch } from "@/src/shared/hooks/redux";
import {
  useSocialSignin,
  type SocialProvider,
} from "@/src/shared/hooks/socialSignIn";
import { useTranslation } from "@/src/shared/hooks/translation";
import { GuestSignupData } from "@/src/shared/types/auth";
import { updateUserInfo } from "@/src/store/userInfoSlice";
import {
  CommonInput,
  CommonText,
  SocialLoginButton,
  TextButton,
} from "@kukkim/react-native-ui";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Alert, Platform, View } from "react-native";

WebBrowser.maybeCompleteAuthSession();

// TODO : Apple developer 결제 이후에 IOS 테스트 필요.
export default function LoginModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const dispatch = useAppDispatch();
  const { signIn } = useSocialSignin();

  const handleLogin = async () => {
    const response = await requestSignin({ email, password });
    if (response?.success) {
      dispatch(
        updateUserInfo({
          ...response.data,
          email: email,
        }),
      );
    } else {
      Alert.alert("Login Failed", "Something wrong");
    }
  };

  const handleGuestLogin = async () => {
    try {
      const response = await requestSignup<ApiResponse<GuestSignupData>>({
        accountType: "GUEST",
      });

      if (!response.success || !response.data?.token) {
        Alert.alert(
          "Guest Login Failed",
          response.message ?? "Login session not received. Please try again.",
        );
        return;
      }

      const { id, token, name, email, imgUri } = response.data;

      dispatch(
        updateUserInfo({
          id: String(id),
          accountType: "GUEST",
          token,
          name: name ?? undefined,
          email: email ?? undefined,
          imgUri: imgUri ?? undefined,
        }),
      );
    } catch (error) {
      Alert.alert(
        "Guest Login Failed",
        error instanceof ApiError
          ? error.message
          : "Failed to connect to server. Please try again.",
      );
    }
  };

  const showSignupModal = () => {
    router.dismiss();
    router.push("/signUpModal");
  };

  const handleSocialLogin = async (provider: SocialProvider) => {
    try {
      const result = await signIn(provider);

      if (!result) return;

      if (!result.success || !result.data?.token) {
        Alert.alert(
          result.message?.title ?? "Login Failed",
          result.message?.message ?? "Failed to receive app login session.",
        );
        return;
      }

      dispatch(updateUserInfo(result.data));
      router.dismiss();
    } catch (error) {
      Alert.alert(
        "Login Failed",
        error instanceof Error
          ? error.message
          : "Failed to connect to server. Please try again.",
      );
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
          onPress={() => {
            handleSocialLogin("apple");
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
