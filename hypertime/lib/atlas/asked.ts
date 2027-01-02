import { ApiError } from "../api";
import { directory } from "./directory";

/** The key of a map in an address. */
export async function mapOr404(key: string) {
  if (!(await directory()).world.has(key)) throw new ApiError(404, "There is no such map.");
  return key;
}
