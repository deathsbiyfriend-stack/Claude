import { PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { act, form, mayPost, postable, writing, type Module } from "../ask";
import { getSettings, guild, saveSettings } from "../home";
import { GREETING, greetingCard, refreshWelcome, WELCOME, welcomeCard } from "../greet";
import { voice } from "../voice";

export const welcome: Module = {
  commands: [
    {
      data: new SlashCommandBuilder()
        .setName("welcome")
        .setDescription("Moderators: what new members are told")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addSubcommand((s) => s.setName("post").setDescription("Leave the welcome message in this channel, with buttons to join the forum and choose roles"))
        .addSubcommand((s) => s.setName("edit").setDescription("Change the words of the welcome message and the greeting"))
        .addSubcommand((s) => s.setName("preview").setDescription("See what a new member sees. Only you can see it")),
      actions: {
        post: act({
          who: "anyone",
          run: async (i) => {
            if (!(await mayPost(i))) return voice.notMod;
            const channel = postable(i);
            if (typeof channel === "string") return channel;
            const { welcomeAt } = getSettings();
            const { id } = await channel.send(welcomeCard());
            await saveSettings({ welcomeAt: { channelId: channel.id, messageId: id } });
            const was = welcomeAt && guild()!.channels.cache.get(welcomeAt.channelId);
            if (was?.isTextBased()) await was.messages.delete(welcomeAt!.messageId).catch(() => null);
            return "Posted. Change the words with `/welcome edit`, and I will update it here.";
          },
        }),
        edit: act({
          who: "mod",
          form: async () => {
            const { greeting, welcome: words } = getSettings();
            return form("welcome:edit", "What new members are told").addLabelComponents(
              writing("greeting", "When somebody joins", { long: true, max: 1500, optional: true, value: greeting ?? GREETING, hint: "{name} becomes their name. Leave it empty to stop greeting people." }),
              writing("welcome", "The message in the welcome channel", { long: true, max: 3800, optional: true, value: words || WELCOME, hint: "Leave it empty to go back to the one I wrote." }),
            );
          },
        }),
        preview: act({
          who: "anyone",
          run: async (i) => ((await mayPost(i)) ? (greetingCard(i.user.id) ?? "Greetings are turned off. Write one with `/welcome edit` to turn them back on.") : voice.notMod),
        }),
      },
    },
  ],
  forms: {
    "welcome:edit": {
      who: "mod",
      run: async (i) => {
        const greeting = i.fields.getTextInputValue("greeting").trim();
        const words = i.fields.getTextInputValue("welcome").trim();
        // Kept as unwritten while it matches the original, so a better original still reaches everyone.
        await saveSettings({ greeting: greeting === GREETING ? null : greeting, welcome: words === WELCOME ? null : words || null });
        await refreshWelcome();
        const card = greetingCard(i.user.id);
        return card ? { ...card, content: "Saved. This is what new members see:" } : "Saved. I will not greet anybody until you write a new greeting.";
      },
    },
  },
};
