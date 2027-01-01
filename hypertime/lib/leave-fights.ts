import { leaveBossFights } from "./nemesis/fights";
import { leaveSkirmishes } from "./skirmish/fights";

/** A character is leaving play, for a while or for good. Whatever they were in the middle of goes on without them. Duels are ended by whoever calls this. */
export async function leaveFights(characterIds: string[], options: { /** They are still their player's Nemesis afterwards. */ stays?: boolean } = {}) {
  await leaveBossFights(characterIds, options);
  await leaveSkirmishes(characterIds);
}
