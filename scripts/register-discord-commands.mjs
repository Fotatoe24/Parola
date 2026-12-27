// Registers Parola's slash commands with Discord. Run once, and again whenever
// the command list changes:
//
//   DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... node scripts/register-discord-commands.mjs
//
// The bot token is only needed for this call; Parola itself never uses it.

const appId = process.env.DISCORD_APPLICATION_ID;
const token = process.env.DISCORD_BOT_TOKEN;
if (!appId || !token) {
  console.error("Set DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN.");
  process.exit(1);
}

const commands = [
  {
    name: "status",
    description: "Check every app now and show its status",
    type: 1, // slash command
    contexts: [0], // servers only, not DMs
    integration_types: [0], // installed to a server
    default_member_permissions: "0", // only server admins, unless changed in Server Settings > Integrations
  },
];

const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
  method: "PUT",
  headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify(commands),
});

if (!res.ok) {
  console.error(`Discord said ${res.status}: ${await res.text()}`);
  process.exit(1);
}
console.log(`Registered: ${(await res.json()).map((c) => `/${c.name}`).join(", ")}`);
