export interface RequestSignUp {
  email?: string;
  name?: string;
  password?: string;
  accountType: "EMAIL" | "GUEST";
}

export interface RequestSignIn {
  email: string;
  password: string;
}

export interface RequestSocialSignIn {
  provider: "github" | "google" | "facebook";
  code?: string;
  codeVerifier?: string; // Optional field for PKCE

  idToken?: string;

  tokenType?: "limited" | "access";
  accessToken?: string;
  authenticationToken?: string;
  nonce?: string;
  challengeId?: string;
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
