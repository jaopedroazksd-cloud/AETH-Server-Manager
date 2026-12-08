require("dotenv").config();

module.exports = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID,
  databasePath: process.env.DATABASE_PATH || "./data/aeth.sqlite",
  brand: {
    name: "AETH",
    color: 0x8B35FF,
    footer: "AETH Server Manager"
  }
};
