const { ChannelType, PermissionFlagsBits, EmbedBuilder } = require("discord.js");
const { brand } = require("./config");

const ROLE_DEFS = [
  { name: "🪻・Fundador", color: 0xA855F7, permissions: [PermissionFlagsBits.Administrator] },
  { name: "🪷・Administração", color: 0x8B35FF, permissions: [PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers] },
  { name: "🪽・Moderação", color: 0x6D28D9, permissions: [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers] },
  { name: "🎐・Atendimento", color: 0x9333EA, permissions: [PermissionFlagsBits.ManageMessages] },
  { name: "💌・Cliente Inicial", color: 0xC4B5FD, permissions: [] },
  { name: "🪙・Cliente Bronze", color: 0xB6A08A, permissions: [] },
  { name: "🩶・Cliente Prata", color: 0xCBD5E1, permissions: [] },
  { name: "🌟・Cliente Ouro", color: 0xFBBF24, permissions: [] },
  { name: "💎・Cliente Diamante", color: 0x67E8F9, permissions: [] },
  { name: "🫧・Cliente Fiel", color: 0xD8B4FE, permissions: [] },
  { name: "💠・Cliente Magnata", color: 0xF0ABFC, permissions: [] },
  { name: "🪄・Booster", color: 0xF472B6, permissions: [] },
  { name: "🪞・Parceiro", color: 0xA78BFA, permissions: [] },
  { name: "🕊️・Membro", color: 0x9CA3AF, permissions: [] }
];

const CATEGORIES = [
  { name: "✦ AETH・INÍCIO", channels: [["📢・anúncios","text"],["📜・regras","text"],["👋・boas-vindas","text"],["💠・sobre-aeth","text"],["📌・informações","text"]] },
  { name: "✦ AETH・SERVIÇOS", channels: [["🛍️・serviços","text"],["💰・preços","text"],["🎫・abrir-ticket","text"],["⭐・avaliações","text"],["🧾・pedidos","text"],["📦・entregas","text"]] },
  { name: "✦ AETH・CLIENTES", channels: [["👥・clientes","text"],["📊・hierarquia-clientes","text"],["💎・cliente-iniciante","text"],["🥈・cliente-bronze","text"],["🥇・cliente-prata","text"],["🏆・cliente-ouro","text"],["💠・cliente-diamante","text"],["👑・cliente-fiel","text"],["💰・cliente-magnata","text"]] },
  { name: "✦ AETH・BOOSTERS", channels: [["🚀・área-booster","text"],["🎁・benefícios-booster","text"]] },
  { name: "✦ AETH・COMUNIDADE", channels: [["💬・chat-geral","text"],["🤝・parcerias","text"],["📸・divulgação","text"],["💡・sugestões","text"],["🔊・Sala Geral","voice"]] },
  { name: "✦ AETH・TICKETS", staff: false, channels: [["📂・tickets-abertos","text"]] },
  { name: "✦ AETH・EQUIPE", staff: true, channels: [["🔒・chat-staff","text"],["📋・relatórios","text"],["🚨・logs","text"],["🎟️・tickets-staff","text"],["⭐・feedback-staff","text"],["📁・transcripts","text"]] }
];

async function setupGuild(guild) {
  const created = { roles: 0, categories: 0, channels: 0, failed: [] };
  const db = require("./db");
  const track = db.prepare("INSERT OR IGNORE INTO setup_resources (guild_id, resource_type, resource_id) VALUES (?, ?, ?)");
  const reportFailure = (resource, name, error) => {
    created.failed.push({ resource, name, error: error.message || String(error) });
    console.error("[AETH setup]", resource, name, error);
  };

  for (const def of ROLE_DEFS) {
    let role = guild.roles.cache.find(r => r.name === def.name);
    if (role) continue;
    try {
      role = await guild.roles.create({ name: def.name, color: def.color, permissions: def.permissions, reason: "Estrutura automática AETH" });
      created.roles++;
      track.run(guild.id, "role", role.id);
    } catch (error) { reportFailure("cargo", def.name, error); }
  }

  const staffNames = ["🪻・Fundador","🪷・Administração","🪽・Moderação","🎐・Atendimento"];
  const staffRoles = staffNames.map(n => guild.roles.cache.find(r => r.name === n)).filter(Boolean);
  const everyone = guild.roles.everyone;

  for (const group of CATEGORIES) {
    let category = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === group.name);
    if (!category) {
      try {
        const permissionOverwrites = group.staff ? [
          { id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          ...staffRoles.map(r => ({ id: r.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }))
        ] : [];
        category = await guild.channels.create({ name: group.name, type: ChannelType.GuildCategory, permissionOverwrites, reason: "Estrutura automática AETH" });
        created.categories++;
        track.run(guild.id, "category", category.id);
      } catch (error) {
        reportFailure("categoria", group.name, error);
        continue;
      }
    } else if (group.staff) {
      try {
        await category.permissionOverwrites.set([
          { id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          ...staffRoles.map(r => ({ id: r.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }))
        ], "Atualizar acesso da equipe AETH");
      } catch (error) { reportFailure("permissões da categoria", group.name, error); }
    }

    for (const [name, kind] of group.channels) {
      const existingChannel = guild.channels.cache.find(c => c.parentId === category.id && c.name === name);
      const roleGate = {
        "💎・cliente-iniciante": "💌・Cliente Inicial",
        "🥈・cliente-bronze": "🪙・Cliente Bronze",
        "🥇・cliente-prata": "🩶・Cliente Prata",
        "🏆・cliente-ouro": "🌟・Cliente Ouro",
        "💠・cliente-diamante": "💎・Cliente Diamante",
        "👑・cliente-fiel": "🫧・Cliente Fiel",
        "💰・cliente-magnata": "💠・Cliente Magnata",
        "🚀・área-booster": "🪄・Booster",
        "🎁・benefícios-booster": "🪄・Booster"
      };
      const gatedRole = roleGate[name] && guild.roles.cache.find(r => r.name === roleGate[name]);
      const permissionOverwrites = gatedRole ? [
        { id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: gatedRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
        ...staffRoles.map(r => ({ id: r.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }))
      ] : undefined;

      try {
        if (existingChannel) {
          if (gatedRole) await existingChannel.permissionOverwrites.set(permissionOverwrites, "Aplicar acesso por nível de cliente AETH");
          continue;
        }
        const channel = await guild.channels.create({
          name,
          type: kind === "voice" ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: category.id,
          permissionOverwrites,
          reason: "Estrutura automática AETH"
        });
        created.channels++;
        track.run(guild.id, "channel", channel.id);
      } catch (error) { reportFailure("canal", name, error); }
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
        if (role && role.editable) { await role.delete("Desfazer configuração AETH"); removed.role++; } else removed.missing++;
      } else {
        const channel = await guild.channels.fetch(item.resource_id).catch(() => null);
        if (channel) { await channel.delete("Desfazer configuração AETH"); removed[item.resource_type]++; } else removed.missing++;
      }
    } catch (e) { console.error("Falha ao desfazer recurso", item.resource_id, e.message); }
  }
  db.prepare("DELETE FROM setup_resources WHERE guild_id = ?").run(guild.id);
  return removed;
}

function welcomeEmbed(member) {
  return new EmbedBuilder()
    .setColor(0x8B35FF)
    .setTitle("✦ AETH ® | DIGITAL STUDIO")
    .setDescription(`**Olá, <@${member?.id || ""}>! Seja muito bem-vindo(a)!**\n\nÉ um prazer ter você na **AETH ® | Digital Studio**.\n\nEsperamos que encontre aqui as soluções ideais para o seu servidor.\n\n୨୧ **Antes de começar:**\nLeia nossos termos e confira as diretrizes em **#📜・regras**.\n\n> ✨ Aproveite sua estadia, conheça nossos serviços e conte com a nossa equipe!`)
    .setImage("https://i.imgur.com/lwiBa0B.png")
    .setFooter({ text: "AETH ® | DIGITAL STUDIO  •  Seja bem-vindo(a)" });
}
function rulesEmbed() {
  return new EmbedBuilder().setColor(brand.color).setTitle("📜 Regras oficiais").setDescription("**01. Respeito** — trate todos com educação.\n**02. Segurança** — proibidos links maliciosos, golpes e tentativas de fraude.\n**03. Organização** — sem spam, flood ou divulgação não autorizada.\n**04. Atendimento** — negociações e suporte pelos canais oficiais.\n**05. Equipe** — respeite as orientações da staff.\n**06. Privacidade** — não divulgue dados pessoais.").setFooter({ text: brand.footer });
}
function servicesEmbed() {
  return new EmbedBuilder().setColor(brand.color).setTitle("💎 Ecossistema AETH").setDescription("**🤖 Bots personalizados**\nSistemas completos, automações e integrações.\n\n**🌐 Sites e dashboards**\nExperiências modernas e painéis administrativos.\n\n**🎨 Design digital**\nBanners, identidades visuais e templates.\n\n**🧩 Projetos sob medida**\nConte sua ideia e receba uma proposta.").setFooter({ text: brand.footer });
}
module.exports = { setupGuild, undoSetup, welcomeEmbed, rulesEmbed, servicesEmbed, ROLE_DEFS, CATEGORIES };
