import { SlashCommandBuilder } from "discord.js";
import { handleChoices, latestPosts, publicProfile } from "../../phone/pulse";
import type { PostView } from "../../phone/view";
import { act, choice, type Module } from "../ask";
import { at, embed, hex, link, row, withPicture } from "../cards";
import { clip, count, plain, stack } from "../text";

const share = "Let everyone in the channel see the answer";
const tick = (verified: boolean) => (verified ? " ☑️" : "");

/** One post as a few lines. Whatever is not words is named, because it stays on the website. */
function line(p: PostView) {
  const also = [p.images.length > 0 && (p.images[0].video ? "a video" : count(p.images.length, "picture")), p.poll && "a poll", p.attached && `about ${clip(p.attached.title, 60)}`].filter((x) => x !== false && x !== null);
  const reach = [p.likes > 0 && count(p.likes, "like"), p.comments > 0 && count(p.comments, "comment")].filter(Boolean).join(", ");
  return [
    `**${plain(p.author.name)}**${tick(p.author.verified)} @${plain(p.author.handle)}, <t:${Math.floor(Date.parse(p.at) / 1000)}:R>`,
    p.text && clip(plain(p.text), 240),
    also.length > 0 && `*${plain(also.join(", "))}*`,
    `[Open](${at(`/phone/pulse/${p.id}`)})${reach && `, ${reach}`}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Pulse, where the characters post. Reading only: whoever wants to answer does it with their own phone. */
export const pulse: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("pulse")
        .setDescription("What the characters are saying on their phones")
        .addSubcommand((s) =>
          s
            .setName("profile")
            .setDescription("Look somebody up on Pulse")
            .addStringOption((o) => o.setName("handle").setDescription("Their handle, or their name").setRequired(true).setMaxLength(60).setAutocomplete(true))
            .addBooleanOption((o) => o.setName("share").setDescription(share)),
        )
        .addSubcommand((s) => s.setName("recent").setDescription("The five latest posts").addBooleanOption((o) => o.setName("share").setDescription(share))),
      complete: async (i, viewer) => (await handleChoices(viewer?.id ?? null, i.options.getFocused())).map((a) => choice(`${a.name} (@${a.handle})`, a.handle)),
      actions: {
        profile: act({
          who: "anyone",
          run: async (i, viewer) => {
            const p = await publicProfile(viewer?.id ?? null, i.options.getString("handle", true));
            const e = embed(`${p.face.name}${tick(p.face.verified)}`, hex(p.team?.color))
              .setURL(at(`/phone/pulse/${p.face.handle}`))
              .setAuthor({ name: `@${p.face.handle} on Pulse` })
              .setDescription(p.bio ? plain(p.bio) : "*Nothing about themselves yet.*")
              .addFields({ name: "Followers", value: p.counts.followers.toLocaleString("en"), inline: true }, { name: "Posts", value: p.counts.posts.toLocaleString("en"), inline: true });
            if (p.team) e.addFields({ name: "Team", value: plain(p.team.name), inline: true });
            if (p.closed) e.setFooter({ text: "Only their friends see what they post" });
            return { embeds: [withPicture(e, p.face.avatar)], components: [row(link(`/phone/pulse/${p.face.handle}`, "Open on Pulse"), ...(p.character ? [link(`/characters/${p.character.id}`, "Their sheet")] : []))] };
          },
        }),
        recent: act({
          who: "anyone",
          run: async () => {
            const posts = await latestPosts(5);
            const e = embed("Pulse")
              .setURL(at("/phone/pulse"))
              .setDescription(posts.length > 0 ? stack(posts.map(line), 4000, "\n\n") : "Nobody has posted anything yet. Somebody has to go first.");
            return { embeds: [e], components: [row(link("/phone/pulse", "Open Pulse"))] };
          },
        }),
      },
    },
  ],
};
