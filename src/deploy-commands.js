const { REST, Routes } = require("discord.js");
const config = require("./config");
const commands = require("./commands");

if (!config.token || !config.clientId) {
  console.error("Configure DISCORD_TOKEN e CLIENT_ID antes de registrar os comandos.");
  process.exit(1);
}
const rest = new REST({ version: "10" }).setToken(config.token);
(async () => {
  try {
    const route = config.guildId
      ? Routes.applicationGuildCommands(config.clientId, config.guildId)
      : Routes.applicationCommands(config.clientId);
    await rest.put(route, { body: commands });
    console.log(`Comandos AETH registrados: ${commands.length}`);
  } catch (error) {
    console.error("Falha ao registrar comandos:", error);
    process.exitCode = 1;
  }
})();
