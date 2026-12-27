import { DiscordAPIError, type MessageCreateOptions } from "discord.js";
import { db } from "../db";
import { getClient } from "./home";
import type { Prisma } from "../../generated/prisma/client";

/** What Skeets has already said, and where. Every job looks here first, so nothing is ever posted twice. */
export type State = Record<string, Prisma.InputJsonValue | null>;

export const remember = (key: string, data: { channelId?: string | null; messageId?: string | null; open?: boolean; state?: State } = {}) => {
  const row = { channelId: data.channelId, messageId: data.messageId, open: data.open ?? false, state: (data.state ?? {}) as Prisma.InputJsonObject };
  return db.discordPost.upsert({ where: { key }, create: { key, ...row }, update: row });
};
export const rowsFor = async (keys: string[]) => new Map((await db.discordPost.findMany({ where: { key: { in: keys } } })).map((r) => [r.key, r]));

/** They may have closed their messages to this server. That is fine: everything Skeets says here is on the website too. */
export const dm = (discordId: string, card: MessageCreateOptions) =>
  getClient().users.send(discordId, card).catch((error) => {
    if (!(error instanceof DiscordAPIError)) throw error;
  });
