const SMALL = Object.fromEntries([..."ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘꞯʀꜱᴛᴜᴠᴡxʏᴢ"].map((c, i) => [c, String.fromCharCode(97 + i)]));
SMALL["ǫ"] = "q";

/** What a channel or role is called underneath the emoji, dividers and look-alike letters: "📰┃𝗻𝗲𝘄𝘀" is "news". */
export const plainName = (name: string) =>
  [...name.normalize("NFKC")]
    .map((c) => SMALL[c] ?? c)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Staff made these two roles by hand, so one may say "Gaming Ping", "🎮 Gaming Pings" or "GamePing", and the other "Partnerships" or "🤝 Partner Ping". */
export const isGamingPing = (name: string) => /^gam(e|es|er|ers|ing)-?pings?$/.test(plainName(name));
export const isPartnerPing = (name: string) => /^(partnerships?(-?pings?)?|partners?-?pings?)$/.test(plainName(name));
