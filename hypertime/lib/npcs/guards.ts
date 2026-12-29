import { ApiError } from "../api";
import { NPC_CANNOT } from "./limits";

/** For whatever belongs to the characters people play: phones, claims, immunity, ranks and training. `what` starts the sentence. */
export function assertPlayed(character: { isNpc: boolean }, what: string) {
  if (character.isNpc) throw new ApiError(400, `${what} ${NPC_CANNOT}`);
}
