import type { WorldPlan } from "../plan";
import { apokolips } from "./apokolips";
import { atlantis } from "./atlantis";
import { earth } from "./earth";
import { fortress } from "./fortress";
import { gotham } from "./gotham";
import { metropolis } from "./metropolis";
import { newGenesis } from "./new-genesis";
import { oa } from "./oa";
import { themyscira } from "./themyscira";
import { watchtower } from "./watchtower";

/** Every world there is, in the order they are listed. For the server and the tests: the browser fetches one drawing at a time. */
export const WORLDS: WorldPlan[] = [earth, gotham, metropolis, themyscira, atlantis, watchtower, fortress, oa, newGenesis, apokolips];
