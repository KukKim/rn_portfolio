import { ToastMessage } from "./toast";

export interface RequestSignUp {
  email?: string;
  name?: string;
  password?: string;
  accountType: "EMAIL" | "GUEST";
}

export interface GuestSignupData {
  id: number;
  token: string;
  name?: string | null;
  email?: string | null;
  imgUri?: string | null;
}

export interface RequestSignIn {
  email: string;
  password: string;
}

export interface RequestSocialSignIn {
  provider: "github" | "google" | "facebook" | "apple";
  code?: string;
  codeVerifier?: string; // Optional field for PKCE

  idToken?: string;

  tokenType?: "limited" | "access";
  accessToken?: string;
  authenticationToken?: string;
  nonce?: string;
  challengeId?: string;

  identityToken?: string;
}

export interface RequestChallenge {
  provider: "facebook" | "apple";
}
export interface ChallengeResponse {
  challengeId: string;
  nonce: string;
}

export interface RequestCheckToken {
  token: string;
}

export interface Auth {
  id: string;
  accountType?: "GUEST" | "EMAIL" | "SOCIAL";
  email?: string;
  name?: string;
  imgUri?: string;
  password?: string;
  token?: string;
  loginDate?: Date;
  photoUri?: string;
}

export interface SignInResponse {
  success: boolean;
  data?: Auth;
  message?: ToastMessage;
}
