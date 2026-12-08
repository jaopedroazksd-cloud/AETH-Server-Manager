const { ChannelType, PermissionFlagsBits, EmbedBuilder } = require("discord.js");
const { brand } = require("./config");

const ROLE_DEFS = [
  { name: "👑 Fundador", color: 0xA855F7, permissions: [PermissionFlagsBits.Administrator] },
  { name: "🛡️ Administração", color: 0x8B35FF, permissions: [PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers] },
  { name: "🔧 Moderação", color: 0x6D28D9, permissions: [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers] },
  { name: "💎 Cliente", color: 0xC084FC, permissions: [] },
  { name: "🤝 Parceiro", color: 0xA78BFA, permissions: [] },
  { name: "👤 Membro", color: 0x9CA3AF, permissions: [] }
];

const CATEGORIES = [
  { name: "✦ AETH・INÍCIO", channels: [["📢・anúncios", "text"], ["📜・regras", "text"], ["👋・boas-vindas", "text"], ["💠・sobre-aeth", "text"]] },
  { name: "✦ AETH・SERVIÇOS", channels: [["🛍️・serviços", "text"], ["💰・preços", "text"], ["🎫・abrir-ticket", "text"], ["⭐・avaliações", "text"]] },
  { name: "✦ AETH・COMUNIDADE", channels: [["💬・chat-geral", "text"], ["🤝・parcerias", "text"], ["📸・divulgação", "text"], ["🔊・Sala Geral", "voice"]] },
  { name: "✦ AETH・EQUIPE", staff: true, channels: [["🔒・chat-staff", "text"], ["📋・relatórios", "text"], ["🚨・logs", "text"], ["🎟️・tickets-staff", "text"]] }
];

async function ensureRole(guild, def) {
  let role = guild.roles.cache.find(r => r.name === def.name);
  if (!role) role = await guild.roles.create({ name: def.name, color: def.color, permissions: def.permissions, reason: "Configuração inicial AETH" });
  return role;
}

async function setupGuild(guild) {
  const created = { roles: 0, categories: 0, channels: 0 };
  const db = require("./db");
  const track = db.prepare("INSERT OR IGNORE INTO setup_resources (guild_id, resource_type, resource_id) VALUES (?, ?, ?)");
  for (const def of ROLE_DEFS) {
    const existed = guild.roles.cache.some(r => r.name === def.name);
    await ensureRole(guild, def);
    if (!existed) {
      created.roles++;
      const role = guild.roles.cache.find(r => r.name === def.name);
      track.run(guild.id, "role", role.id);
    }
  }
  const staffRole = guild.roles.cache.find(r => r.name === "🛡️ Administração");
  const modRole = guild.roles.cache.find(r => r.name === "🔧 Moderação");
  const everyone = guild.roles.everyone;

  for (const group of CATEGORIES) {
    let category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === group.name);
    if (!category) {
      category = await guild.channels.create({
        name: group.name, type: ChannelType.GuildCategory,
        permissionOverwrites: group.staff ? [
          { id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: staffRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
          { id: modRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
        ] : []
      });
      created.categories++;
      track.run(guild.id, "category", category.id);
    }
    for (const [name, kind] of group.channels) {
      const type = kind === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText;
      const exists = guild.channels.cache.some(c => c.parentId === category.id && c.name === name);
      if (exists) continue;
      const channel = await guild.channels.create({ name, type, parent: category.id });
      created.channels++;
      track.run(guild.id, "channel", channel.id);
    }
  }
  return created;
}

async function undoSetup(guild) {
  const db = require("./db");
  const resources = db.prepare("SELECT resource_type, resource_id FROM setup_resources WHERE guild_id = ? ORDER BY CASE resource_type WHEN 'channel' THEN 1 WHEN 'category' THEN 2 WHEN 'role' THEN 3 ELSE 4 END, id DESC").all(guild.id);
  const removed = { channel: 0, category: 0, role: 0, missing: 0 };
  for (const item of resources) {
    try {
      if (item.resource_type === "role") {
        const role = await guild.roles.fetch(item.resource_id).catch(() => null);
        if (role && role.editable) { await role.delete("Desfazer configuração AETH"); removed.role++; }
        else removed.missing++;
      } else {
        const channel = await guild.channels.fetch(item.resource_id).catch(() => null);
        if (channel) { await channel.delete("Desfazer configuração AETH"); removed[item.resource_type]++; }
        else removed.missing++;
      }
    } catch (error) {
      console.error("Não foi possível remover recurso AETH", item.resource_id, error.message);
    }
  }
  db.prepare("DELETE FROM setup_resources WHERE guild_id = ?").run(guild.id);
  return removed;
}

function welcomeEmbed() {
  return new EmbedBuilder().setColor(brand.color).setTitle("✦ Bem-vindo à AETH").setDescription("Tecnologia, criatividade e soluções digitais em um só lugar.\n\nLeia as regras, conheça nossos serviços e abra um ticket se precisar de atendimento.").setFooter({ text: brand.footer });
}
function rulesEmbed() {
  return new EmbedBuilder().setColor(brand.color).setTitle("📜 Regras do servidor").setDescription("1. Respeite todos os membros.\n2. Proibido spam, flood e divulgação sem autorização.\n3. Não envie links suspeitos ou conteúdo malicioso.\n4. Respeite as orientações da equipe.\n5. Negociações devem ocorrer pelos canais oficiais.\n6. Abra um ticket para suporte ou compras.").setFooter({ text: brand.footer });
}
function servicesEmbed() {
  return new EmbedBuilder().setColor(brand.color).setTitle("💎 Serviços AETH").setDescription("**Bots personalizados**\nSistemas, automações e integrações para Discord.\n\n**Sites e dashboards**\nProjetos modernos e painéis administrativos.\n\n**Design digital**\nBanners, identidades visuais e templates.\n\nUse o painel de tickets para solicitar um orçamento.").setFooter({ text: brand.footer });
}

module.exports = { setupGuild, undoSetup, welcomeEmbed, rulesEmbed, servicesEmbed };
