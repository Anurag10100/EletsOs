export type UserRole = 'admin' | 'manager' | 'user';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface AuthContext {
  userId: string;
  email: string;
  role: UserRole;
}

export interface AccessTokenClaims extends AuthContext {
  type: 'access';
}

export interface RefreshSessionRecord {
  userId: string;
  email: string;
  role: UserRole;
}

export interface UserRecord extends AuthUser {
  passwordHash: string;
  status: 'active' | 'deactivated';
}
