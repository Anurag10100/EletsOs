export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: 'admin' | 'manager' | 'user';
}

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
}

export interface MeResponse {
  user: AuthUser;
}
