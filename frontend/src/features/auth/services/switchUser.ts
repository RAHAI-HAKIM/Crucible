import { apiClient } from '@/lib/api';
import { syncQueue } from '@/lib/offline';
import { publishActiveUser } from '../AuthProvider';

const DRAIN_MS = 5000;

/**
 * F1, fast user switch: PROPOSED, no server has it (docs/design/F1_badge_switch_proposal.md), used only when
 * BACKEND_READY.badgeSwitch is true. A badge number is printed and readable, so it never opens a session alone: the
 * server also asks for the PIN, counts the failures and ends the previous session. After a refusal, the current user
 * stays signed in. Neither value is kept on the device.
 */
export async function switchUser(badgeNumber: string, pin: string): Promise<void> {
  const owner = syncQueue.getSnapshot().current;
  await syncQueue.stop(DRAIN_MS); // nothing of the current user may be sent in the next user's session
  try {
    await apiClient.post('/auth/switch', { badgeNumber, pin });
  } catch (e) {
    syncQueue.setCurrentUser(owner);
    throw e;
  }
  publishActiveUser(''); // the other tabs drop this user's state, as after a sign-out
}
