import { SlashCommandBuilder } from "discord.js";
import { act, type Module } from "../ask";
import { isTopic, rulesCard, topicCard, TOPICS, TOPIC_KEYS, type TopicKey } from "../guide";

const topicOf = (key: string | null | undefined): TopicKey => (isTopic(key ?? undefined) ? (key as TopicKey) : "new");

export const guide: Module = {
  commands: [
    {
      data: new SlashCommandBuilder().setName("rules").setDescription("The rules of this server"),
      actions: { "": act({ who: "anyone", run: async () => rulesCard() }) },
    },
    {
      data: new SlashCommandBuilder()
        .setName("guide")
        .setDescription("How this place works, a page at a time")
        .addStringOption((o) => o.setName("about").setDescription("What you want to know").addChoices(TOPIC_KEYS.map((key) => ({ name: TOPICS[key].label, value: key })))),
      actions: { "": act({ who: "anyone", run: async (i) => topicCard(topicOf(i.options.getString("about"))) }) },
    },
  ],
  presses: {
    "guide:tell": { who: "anyone", tell: async (_, [key]) => topicCard(topicOf(key)) },
    "guide:show": { who: "anyone", run: async (_, [key]) => topicCard(topicOf(key)) },
  },
};
