/** Claims embedded in the access token. */
export interface JwtPayload {
  sub: string;
  email: string;
  roles: string[];
  permissions: string[];
}

/** The authenticated principal attached to `request.user` by JwtStrategy. */
export interface AuthUser {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
}
