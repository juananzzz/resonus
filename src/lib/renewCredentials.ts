/**
 * A profile's credentials after a password change, and nothing else of it.
 *
 * Pure, so the rule can be checked on Node: a password change has to renew
 * every form of credential a profile can hold at once — a token left behind
 * from the old password is a request that fails later, far from the change
 * that caused it — while not touching what makes the profile itself.
 */
// `import type`: erased outright, so this pulls nothing of the API in behind it.
import type { SubsonicAuth } from '@/api/subsonic';

type Credentials = Pick<
  SubsonicAuth,
  'token' | 'salt' | 'password' | 'ndPassword' | 'jfToken' | 'jfUserId' | 'jfDeviceId'
>;

/**
 * `fresh` is what a sign-in with the new password produces for this server and
 * user. Every credential field is set, `undefined` included, so one the new
 * sign-in does not produce cannot outlive the password it was made from.
 */
export function renewedCredentials(
  current: SubsonicAuth,
  fresh: SubsonicAuth,
  password: string,
): Credentials {
  return {
    token: fresh.token,
    salt: fresh.salt,
    password: fresh.password,
    // A Navidrome password saved by hand on a profile that predates storing it
    // was the old password, and stays wrong unless it follows.
    ndPassword: fresh.ndPassword ?? (current.ndPassword !== undefined ? password : undefined),
    jfToken: fresh.jfToken,
    jfUserId: fresh.jfUserId,
    jfDeviceId: fresh.jfDeviceId,
  };
}
