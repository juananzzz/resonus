/**
 * "Add profile" from the profile sheet signs out to reach the sign-in screen;
 * this says that screen should open on the server list, not on the saved
 * profiles the person just came from.
 */
let addProfile = false;

export function requestAddProfile(): void {
  addProfile = true;
}

/** Read once: the next visit to sign-in opens normally. */
export function consumeAddProfile(): boolean {
  const was = addProfile;
  addProfile = false;
  return was;
}
