const {
  Client, Events, GatewayIntentBits, PermissionFlagsBits, ChannelType,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");
const config = require("./config");
const db = require("./db");
const { setupGuild, undoSetup, welcomeEmbed, rulesEmbed, servicesEmbed } = require("./structure");

if (!config.token) {
  console.error("DISCORD_TOKEN não configurado. Adicione a variável no Railway.");
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });
const log = (...args) => console.log(new Date().toISOString(), ...args);

async function findOrCreateTicket(interaction, type) {
  const existing = interaction.guild.channels.cache.find(c => c.topic === `aeth-ticket:${interaction.user.id}`);
  if (existing) return { channel: existing, existed: true };
  const staff = interaction.guild.roles.cache.find(r => ["🛡️ Administração", "🔧 Moderação"].includes(r.name));
  const channel = await interaction.guild.channels.create({
    name: `ticket-${type}-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 90),
    type: ChannelType.GuildText,
    topic: `aeth-ticket:${interaction.user.id}`,
    permissionOverwrites: [
      { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      ...(staff ? [{ id: staff.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }] : [])
    ]
  });
  db.prepare("INSERT INTO tickets (guild_id, channel_id, opener_id, type) VALUES (?, ?, ?, ?)")
    .run(interaction.guildId, channel.id, interaction.user.id, type);
  return { channel, existed: false };
}

client.once(Events.ClientReady, ready => log(`Online como ${ready.user.tag}`));

client.on(Events.GuildMemberAdd, async member => {
  try {
    const channel = member.guild.channels.cache.find(c => c.name === "👋・boas-vindas" && c.isTextBased());
    if (channel) await channel.send({ content: `Bem-vindo(a), ${member}! 💜`, embeds: [welcomeEmbed()] });
    const role = member.guild.roles.cache.find(r => r.name === "👤 Membro");
    if (role) await member.roles.add(role);
  } catch (error) { log("Erro no evento de entrada:", error.message); }
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isButton()) {
      if (interaction.customId === "aeth_undo_cancel") return interaction.update({ content: "Ação cancelada. Nada foi removido.", components: [] });
      if (interaction.customId === "aeth_undo_confirm") {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return interaction.update({ content: "Somente um administrador pode confirmar.", components: [] });
        await interaction.update({ content: "Desfazendo a estrutura AETH registrada...", components: [] });
        const removed = await undoSetup(interaction.guild);
        return interaction.followUp({ content: `Concluído. Canais: ${removed.channel}; categorias: ${removed.category}; cargos: ${removed.role}; já ausentes/não removidos: ${removed.missing}.`, ephemeral: true });
      }
      if (interaction.customId.startsWith("aeth_ticket:")) {
        await interaction.deferReply({ ephemeral: true });
        const type = interaction.customId.split(":")[1];
        const result = await findOrCreateTicket(interaction, type);
        await interaction.editReply(result.existed ? `Você já tem um ticket aberto: ${result.channel}` : `Ticket criado: ${result.channel}`);
      }
      if (interaction.customId === "aeth_close_ticket") {
        if (!interaction.channel.topic?.startsWith("aeth-ticket:")) return interaction.reply({ content: "Este canal não é um ticket AETH.", ephemeral: true });
        const opener = interaction.channel.topic.split(":")[1];
        const isStaff = interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels);
        if (interaction.user.id !== opener && !isStaff) return interaction.reply({ content: "Somente quem abriu o ticket ou a equipe pode fechá-lo.", ephemeral: true });
        await interaction.reply({ content: "Ticket encerrado. Este canal será removido em instantes." });
        db.prepare("UPDATE tickets SET status='closed', closed_at=CURRENT_TIMESTAMP WHERE channel_id=?").run(interaction.channelId);
        setTimeout(() => interaction.channel.delete("Ticket encerrado").catch(() => {}), 4000);
      }
      return;
    }
    if (!interaction.isChatInputCommand()) return;
    const { commandName } = interaction;
    if (commandName === "ping") return interaction.reply({ content: `Pong! ${client.ws.ping}ms`, ephemeral: true });
    if (commandName === "undo") {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("aeth_undo_confirm").setLabel("Sim, desfazer estrutura").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("aeth_undo_cancel").setLabel("Cancelar").setStyle(ButtonStyle.Secondary)
      );
      return interaction.reply({ content: "⚠️ **Atenção:** isso removerá somente os cargos, categorias e canais que o /setup desta versão criou e registrou. Recursos que já existiam antes não serão apagados. Confirma?", components: [row], ephemeral: true });
    }
    if (commandName === "setup") {
      await interaction.deferReply({ ephemeral: true });
      const result = await setupGuild(interaction.guild);
      return interaction.editReply(`Estrutura AETH criada/verificada. Cargos novos: ${result.roles}; categorias novas: ${result.categories}; canais novos: ${result.channels}. Nada existente foi apagado.`);
    }
    if (commandName === "painel") {
      await interaction.deferReply({ ephemeral: true });
      const rules = interaction.guild.channels.cache.find(c => c.name === "📜・regras");
      const services = interaction.guild.channels.cache.find(c => c.name === "🛍️・serviços");
      const tickets = interaction.guild.channels.cache.find(c => c.name === "🎫・abrir-ticket");
      if (rules) await rules.send({ embeds: [rulesEmbed()] });
      if (services) await services.send({ embeds: [servicesEmbed()] });
      if (tickets) {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("aeth_ticket:suporte").setLabel("Suporte").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId("aeth_ticket:compra").setLabel("Compras").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId("aeth_ticket:orcamento").setLabel("Orçamento").setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId("aeth_ticket:denuncia").setLabel("Denúncia").setStyle(ButtonStyle.Danger)
        );
        await tickets.send({ embeds: [new EmbedBuilder().setColor(config.brand.color).setTitle("🎫 Central de Atendimento").setDescription("Escolha abaixo o assunto do atendimento. Um canal privado será criado para você.").setFooter({ text: config.brand.footer })], components: [row] });
      }
      return interaction.editReply("Painéis publicados nos canais encontrados.");
    }
    if (commandName === "ticket") {
      await interaction.deferReply({ ephemeral: true });
      const result = await findOrCreateTicket(interaction, interaction.options.getString("tipo"));
      return interaction.editReply(result.existed ? `Você já possui um ticket: ${result.channel}` : `Atendimento aberto: ${result.channel}`);
    }
    if (commandName === "fechar") {
      if (!interaction.channel.topic?.startsWith("aeth-ticket:")) return interaction.reply({ content: "Use este comando dentro de um ticket.", ephemeral: true });
      const opener = interaction.channel.topic.split(":")[1];
      if (interaction.user.id !== opener && !interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) return interaction.reply({ content: "Você não pode fechar este ticket.", ephemeral: true });
      await interaction.reply("Ticket encerrado.");
      db.prepare("UPDATE tickets SET status='closed', closed_at=CURRENT_TIMESTAMP WHERE channel_id=?").run(interaction.channelId);
      return interaction.channel.delete("Ticket encerrado").catch(() => {});
    }
    if (commandName === "aviso") {
      const member = interaction.options.getMember("membro");
      const reason = interaction.options.getString("motivo");
      db.prepare("INSERT INTO warnings (guild_id,user_id,moderator_id,reason) VALUES (?,?,?,?)").run(interaction.guildId, member.id, interaction.user.id, reason);
      return interaction.reply({ content: `Advertência registrada para ${member}. Motivo: ${reason}`, ephemeral: true });
    }
    if (commandName === "ban") {
      const member = interaction.options.getMember("membro");
      const reason = interaction.options.getString("motivo");
      if (!member?.bannable) return interaction.reply({ content: "Não consigo banir esse membro. Verifique minha posição na hierarquia de cargos.", ephemeral: true });
      await member.ban({ reason: `${reason} | Responsável: ${interaction.user.tag}` });
      return interaction.reply({ content: `🔨 ${member.user.tag} foi banido. Motivo: ${reason}` });
    }
    if (commandName === "limpar") {
      const amount = interaction.options.getInteger("quantidade");
      const deleted = await interaction.channel.bulkDelete(amount, true);
      return interaction.reply({ content: `🧹 ${deleted.size} mensagens apagadas.`, ephemeral: true });
    }
  } catch (error) {
    log("Erro ao processar interação:", error);
    const message = { content: "Ocorreu um erro ao executar esta ação. Confira as permissões e tente novamente.", ephemeral: true };
    if (interaction.deferred || interaction.replied) await interaction.followUp(message).catch(() => {});
    else if (interaction.isRepliable()) await interaction.reply(message).catch(() => {});
  }
});

client.login(config.token).catch(error => { log("Falha no login Discord:", error.message); process.exit(1); });
