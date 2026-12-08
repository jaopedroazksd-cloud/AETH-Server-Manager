const { SlashCommandBuilder, PermissionFlagsBits } = require("discord.js");

module.exports = [
  new SlashCommandBuilder().setName("setup").setDescription("Monta a estrutura inicial completa da AETH").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("undo").setDescription("Desfaz a estrutura criada pelo /setup (com confirmação)").setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName("painel").setDescription("Publica os painéis oficiais da AETH").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("boas-vindas").setDescription("Publica a mensagem oficial de boas-vindas da AETH").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("booster").setDescription("Publica o painel Seja Booster da AETH").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("ticket").setDescription("Abre um atendimento privado").addStringOption(o => o.setName("tipo").setDescription("Tipo de atendimento").setRequired(true).addChoices(
    { name: "Suporte", value: "suporte" }, { name: "Compra", value: "compra" }, { name: "Orçamento", value: "orcamento" }, { name: "Denúncia", value: "denuncia" }, { name: "Parceria", value: "parceria" }
  )),
  new SlashCommandBuilder().setName("fechar").setDescription("Fecha o ticket atual"),
  new SlashCommandBuilder().setName("aviso").setDescription("Registra uma advertência").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName("membro").setDescription("Membro advertido").setRequired(true)).addStringOption(o => o.setName("motivo").setDescription("Motivo").setRequired(true)),
  new SlashCommandBuilder().setName("ban").setDescription("Bane um membro").setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addUserOption(o => o.setName("membro").setDescription("Membro").setRequired(true)).addStringOption(o => o.setName("motivo").setDescription("Motivo").setRequired(true)),
  new SlashCommandBuilder().setName("limpar").setDescription("Apaga mensagens recentes").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(o => o.setName("quantidade").setDescription("De 1 a 100").setMinValue(1).setMaxValue(100).setRequired(true)),
  new SlashCommandBuilder().setName("ping").setDescription("Verifica a latência do bot")
].map(command => command.toJSON());
