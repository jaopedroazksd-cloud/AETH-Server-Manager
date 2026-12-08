const {
 Client, Events, GatewayIntentBits, PermissionFlagsBits, ChannelType,
 EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
 TextInputBuilder, TextInputStyle, AttachmentBuilder
} = require("discord.js");
const config = require("./config");
const db = require("./db");
const { setupGuild, undoSetup, welcomeEmbed, rulesEmbed, servicesEmbed } = require("./structure");

if (!config.token) { console.error("DISCORD_TOKEN não configurado."); process.exit(1); }
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
const log = (...args) => console.log(new Date().toISOString(), ...args);
const staffRoleNames = ["🪻・Fundador","🪷・Administração","🪽・Moderação","🎐・Atendimento"];

function isStaff(member) {
 return member.permissions?.has(PermissionFlagsBits.ManageChannels) || staffRoleNames.some(n => member.roles?.cache?.some(r => r.name === n));
}
async function getChannel(guild, name) { return guild.channels.cache.find(c => c.name === name && c.isTextBased()); }
async function publishPanels(guild) {
 const definitions = [
  ["📜・regras", "rules", { embeds:[rulesEmbed()] }],
  ["🛍️・serviços", "services", { embeds:[servicesEmbed()] }],
  ["📊・hierarquia-clientes", "customer-ranks", { embeds:[new EmbedBuilder().setColor(config.brand.color).setTitle("✦ HIERARQUIA DE CLIENTES AETH").setDescription(`Os cargos abaixo representam a jornada e o relacionamento de cada cliente com a AETH.\n\n💌 ${roleMention("💌・Cliente Inicial")} — primeiro atendimento ou primeira compra.\n🪙 ${roleMention("🪙・Cliente Bronze")} — cliente recorrente em evolução.\n🩶 ${roleMention("🩶・Cliente Prata")} — histórico consistente de compras.\n🌟 ${roleMention("🌟・Cliente Ouro")} — cliente frequente e de confiança.\n💎 ${roleMention("💎・Cliente Diamante")} — relacionamento premium.\n🫧 ${roleMention("🫧・Cliente Fiel")} — reconhecimento por fidelidade.\n💠 ${roleMention("💠・Cliente Magnata")} — nível especial para grandes clientes.\n\n**Como funciona?**\nA equipe atribui o cargo conforme o histórico do cliente. Cada nível possui um espaço privado correspondente.`).setFooter({text:config.brand.footer})] }],
  ["🎫・abrir-ticket", "tickets", { embeds:[new EmbedBuilder().setColor(config.brand.color).setTitle("🎫 Central de Atendimento AETH").setDescription("Precisa de ajuda? Escolha uma categoria abaixo.\n\n> 🔒 Um canal privado será criado automaticamente.\n> 🧑‍💻 Nossa equipe poderá assumir seu atendimento.\n> ⭐ Ao finalizar, você poderá avaliar a experiência.\n\n**Categorias disponíveis**\n• Suporte técnico\n• Compras e pedidos\n• Orçamentos\n• Denúncias\n• Parcerias").setFooter({text:config.brand.footer})], components:[new ActionRowBuilder().addComponents(
   new ButtonBuilder().setCustomId("aeth_ticket:suporte").setLabel("Suporte").setEmoji("🛠️").setStyle(ButtonStyle.Primary),
   new ButtonBuilder().setCustomId("aeth_ticket:compra").setLabel("Compras").setEmoji("🛒").setStyle(ButtonStyle.Success),
   new ButtonBuilder().setCustomId("aeth_ticket:orcamento").setLabel("Orçamento").setEmoji("💼").setStyle(ButtonStyle.Secondary),
   new ButtonBuilder().setCustomId("aeth_ticket:denuncia").setLabel("Denúncia").setEmoji("🚨").setStyle(ButtonStyle.Danger),
   new ButtonBuilder().setCustomId("aeth_ticket:parceria").setLabel("Parceria").setEmoji("🤝").setStyle(ButtonStyle.Secondary)
  )] }]
 ];
 const result = { published: 0, updated: 0, missing: [], failed: [] };
 for (const [name,key,payload] of definitions) {
  const channel = await getChannel(guild,name);
  if (!channel) { result.missing.push(name); continue; }
  try {
   const saved = db.prepare("SELECT value FROM settings WHERE guild_id=? AND key=?").get(guild.id,"panel:"+key);
   const oldMessage = saved ? await channel.messages.fetch(saved.value).catch(()=>null) : null;
   if (oldMessage) {
    await oldMessage.edit(payload);
    result.updated++;
   } else {
    const msg = await channel.send(payload);
    db.prepare("INSERT INTO settings(guild_id,key,value) VALUES(?,?,?) ON CONFLICT(guild_id,key) DO UPDATE SET value=excluded.value").run(guild.id,"panel:"+key,msg.id);
    result.published++;
   }
  } catch (error) {
   result.failed.push({ channel:name, error:error.message });
   log("Falha ao publicar painel", name, error.message);
  }
 }
 return result;
}
async function createTicket(guild,user,type,reason="Não informado") {
 const existingRow = db.prepare("SELECT channel_id FROM tickets WHERE guild_id=? AND opener_id=? AND status='open'").get(guild.id,user.id);
 if (existingRow) { const old=await guild.channels.fetch(existingRow.channel_id).catch(()=>null); if(old) return {channel:old,existed:true}; }
 const existing = guild.channels.cache.find(c => c.topic?.includes("aeth-ticket:") && c.topic.includes(user.id));
 if (existing) return {channel:existing,existed:true};
 const parent = guild.channels.cache.find(c=>c.name==="✦ AETH・TICKETS" && c.type===ChannelType.GuildCategory);
 const staffRoles = staffRoleNames.map(n=>guild.roles.cache.find(r=>r.name===n)).filter(Boolean);
 const channel = await guild.channels.create({
  name:("ticket-"+type+"-"+user.username).toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,90),
  type:ChannelType.GuildText, parent:parent?.id,
  topic:"aeth-ticket:"+user.id+" | tipo:"+type,
  permissionOverwrites:[
   {id:guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles,PermissionFlagsBits.EmbedLinks]},
   ...staffRoles.map(r=>({id:r.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageMessages]}))
  ]
 });
 const result=db.prepare("INSERT INTO tickets(guild_id,channel_id,opener_id,type,reason) VALUES(?,?,?,?,?)").run(guild.id,channel.id,user.id,type,reason);
 const embed=new EmbedBuilder().setColor(config.brand.color).setTitle("✦ Atendimento AETH").setDescription("Olá! Seu atendimento foi aberto. Explique sua necessidade com detalhes e aguarde um membro da equipe.").addFields(
  {name:"👤 Cliente",value:`${user}`,inline:true},
  {name:"📂 Categoria",value:type.toUpperCase(),inline:true},
  {name:"📝 Motivo informado",value:reason.slice(0,1024),inline:false},
  {name:"🧑‍💻 Responsável",value:"Aguardando alguém da equipe assumir",inline:false}
 ).setTimestamp().setFooter({text:config.brand.footer});
 const row=new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId("aeth_claim").setLabel("Assumir ticket").setEmoji("🙋").setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId("aeth_close_ticket").setLabel("Fechar com transcript").setEmoji("🔒").setStyle(ButtonStyle.Danger)
 );
 await channel.send({content:`${user} ${staffRoles.map(r=>r.toString()).join(" ")}`,embeds:[embed],components:[row]});
 return {channel,existed:false,ticketId:result.lastInsertRowid};
}
async function makeTranscript(channel) {
 let before, all=[];
 for(let page=0;page<10;page++){
  const batch=await channel.messages.fetch({limit:100,before});
  if(!batch.size) break;
  all.push(...batch.values()); before=batch.last().id;
  if(batch.size<100) break;
 }
 all.sort((a,b)=>a.createdTimestamp-b.createdTimestamp);
 const lines=all.map(m=>{
  const stamp=new Date(m.createdTimestamp).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
  const files=[...m.attachments.values()].map(a=>a.url).join(" ");
  return `[${stamp}] ${m.author.tag} (${m.author.id}): ${m.cleanContent||"[sem texto]"} ${files}`;
 });
 return Buffer.from(lines.join("\n"),"utf8");
}
async function closeTicket(interaction) {
 const row=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status='open'").get(interaction.channelId);
 if(!row) return interaction.reply({content:"Este canal não é um ticket aberto.",ephemeral:true});
 if(interaction.user.id!==row.opener_id && !isStaff(interaction.member)) return interaction.reply({content:"Somente quem abriu ou a equipe pode fechar este ticket.",ephemeral:true});
 await interaction.deferReply({ephemeral:true});
 const transcript=await makeTranscript(interaction.channel);
 const file=new AttachmentBuilder(transcript,{name:`aeth-ticket-${row.id}-transcript.txt`});
 const staffId=row.assigned_staff_id;
 const logChannel=await getChannel(interaction.guild,"📁・transcripts") || await getChannel(interaction.guild,"🚨・logs");
 const ticketEmbed=new EmbedBuilder().setColor(config.brand.color).setTitle("🔒 Ticket encerrado").addFields(
  {name:"🧑‍💻 Staff responsável",value:staffId?`<@${staffId}>`:"Não assumido",inline:true},
  {name:"👤 Quem abriu",value:`<@${row.opener_id}>`,inline:true},
  {name:"📅 Data e hora",value:new Date().toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}),inline:false},
  {name:"📝 Motivo da abertura",value:(row.reason||"Não informado").slice(0,1024),inline:false},
  {name:"📂 Categoria",value:row.type,inline:true},
  {name:"🆔 Ticket",value:String(row.id),inline:true}
 ).setFooter({text:config.brand.footer});
 if(logChannel) await logChannel.send({embeds:[ticketEmbed],files:[file]});
 const ratingChannel=await getChannel(interaction.guild,"⭐・avaliações");
 if(ratingChannel){
  const rateRow=new ActionRowBuilder().addComponents([1,2,3,4,5].map(n=>new ButtonBuilder().setCustomId(`aeth_rate:${row.id}:${n}`).setLabel(String(n)).setEmoji("⭐").setStyle(n<3?ButtonStyle.Secondary:ButtonStyle.Success)));
  await ratingChannel.send({content:`<@${row.opener_id}> Seu atendimento AETH foi encerrado. Avalie a experiência:`,embeds:[new EmbedBuilder().setColor(config.brand.color).setTitle("⭐ Avaliação de atendimento").setDescription(`**Staff:** ${staffId?`<@${staffId}>`:"Não atribuído"}\n**Cliente:** <@${row.opener_id}>\n**Data:** <t:${Math.floor(Date.now()/1000)}:F>\n**Motivo:** ${(row.reason||"Não informado").slice(0,800)}\n\nEscolha uma nota de 1 a 5 estrelas.`)],components:[rateRow]});
 }
 db.prepare("UPDATE tickets SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE id=?").run(row.id);
 await interaction.editReply("Ticket encerrado. Transcript salvo e avaliação publicada.");
 await interaction.channel.delete("Ticket encerrado com transcript").catch(()=>{});
}
client.once(Events.ClientReady, async ready=>{
 log(`Online como ${ready.user.tag}`);
 const guilds=config.guildId?[ready.guilds.cache.get(config.guildId)].filter(Boolean):[...ready.guilds.cache.values()];
 for(const guild of guilds){
  try{const result=await setupGuild(guild);await publishPanels(guild);log("Estrutura automática AETH verificada",guild.id,result);}
  catch(e){log("Falha na configuração automática",guild.id,e.message);}
 }
});
client.on(Events.GuildMemberAdd,async member=>{
 try{const ch=await getChannel(member.guild,"👋・boas-vindas");if(ch)await ch.send({embeds:[welcomeEmbed(member)]});const role=member.guild.roles.cache.find(r=>r.name==="🕊️・Membro");if(role)await member.roles.add(role);}catch(e){log("Erro boas-vindas",e.message);}
});
client.on(Events.InteractionCreate,async interaction=>{
 try{
  if(interaction.isButton()){
   if(interaction.customId==="aeth_undo_cancel")return interaction.update({content:"Ação cancelada.",components:[]});
   if(interaction.customId==="aeth_undo_confirm"){
    if(!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator))return interaction.update({content:"Somente administrador.",components:[]});
    await interaction.update({content:"Desfazendo estrutura registrada...",components:[]});const removed=await undoSetup(interaction.guild);
    return interaction.followUp({content:`Removidos — canais: ${removed.channel}; categorias: ${removed.category}; cargos: ${removed.role}; ausentes/não removidos: ${removed.missing}.`,ephemeral:true});
   }
   if(interaction.customId.startsWith("aeth_ticket:")){
    const type=interaction.customId.split(":")[1];
    const modal=new ModalBuilder().setCustomId("aeth_ticket_reason:"+type).setTitle("Abrir atendimento");
    const input=new TextInputBuilder().setCustomId("reason").setLabel("Conte o motivo do atendimento").setStyle(TextInputStyle.Paragraph).setPlaceholder("Explique como podemos ajudar...").setRequired(true).setMaxLength(900);
    modal.addComponents(new ActionRowBuilder().addComponents(input));return interaction.showModal(modal);
   }
   if(interaction.customId==="aeth_claim"){
    const row=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status='open'").get(interaction.channelId);
    if(!row)return interaction.reply({content:"Ticket não encontrado ou já encerrado.",ephemeral:true});
    if(!isStaff(interaction.member))return interaction.reply({content:"Apenas a equipe pode assumir tickets.",ephemeral:true});
    if(row.assigned_staff_id && row.assigned_staff_id!==interaction.user.id)return interaction.reply({content:`Este ticket já foi assumido por <@${row.assigned_staff_id}>.`,ephemeral:true});
    db.prepare("UPDATE tickets SET assigned_staff_id=? WHERE id=?").run(interaction.user.id,row.id);
    await interaction.channel.send({embeds:[new EmbedBuilder().setColor(config.brand.color).setDescription(`🙋 Atendimento assumido por ${interaction.user}.`)]});
    return interaction.reply({content:"Você assumiu este atendimento.",ephemeral:true});
   }
   if(interaction.customId==="aeth_close_ticket")return closeTicket(interaction);
   if(interaction.customId.startsWith("aeth_rate:")){
    const [,ticketId,rating]=interaction.customId.split(":");
    const ticket=db.prepare("SELECT * FROM tickets WHERE id=?").get(Number(ticketId));
    if(!ticket || ticket.opener_id!==interaction.user.id)return interaction.reply({content:"Somente a pessoa que abriu o ticket pode avaliar.",ephemeral:true});
    const old=db.prepare("SELECT id FROM ticket_feedback WHERE ticket_id=?").get(Number(ticketId));
    if(old)return interaction.reply({content:"Esse atendimento já foi avaliado. Obrigado!",ephemeral:true});
    db.prepare("INSERT INTO ticket_feedback(ticket_id,guild_id,channel_id,opener_id,staff_id,rating) VALUES(?,?,?,?,?,?)").run(ticket.id,ticket.guild_id,ticket.channel_id,ticket.opener_id,ticket.assigned_staff_id,Number(rating));
    const staffChannel=await getChannel(interaction.guild,"⭐・feedback-staff");
    if(staffChannel)await staffChannel.send({embeds:[new EmbedBuilder().setColor(config.brand.color).setTitle("⭐ Nova avaliação").addFields({name:"Nota",value:"⭐".repeat(Number(rating)),inline:true},{name:"Staff",value:ticket.assigned_staff_id?`<@${ticket.assigned_staff_id}>`:"Não atribuído",inline:true},{name:"Cliente",value:`<@${ticket.opener_id}>`,inline:true},{name:"Ticket",value:String(ticket.id),inline:true}).setTimestamp()]});
    return interaction.reply({content:`Obrigado pela avaliação! Você deu ${rating}/5 ⭐.`,ephemeral:true});
   }
   return;
  }
  if(interaction.isModalSubmit() && interaction.customId.startsWith("aeth_ticket_reason:")){
   await interaction.deferReply({ephemeral:true});
   const type=interaction.customId.split(":")[1],reason=interaction.fields.getTextInputValue("reason");
   const result=await createTicket(interaction.guild,interaction.user,type,reason);
   return interaction.editReply(result.existed?`Você já possui um ticket aberto: ${result.channel}`:`Atendimento criado: ${result.channel}`);
  }
  if(!interaction.isChatInputCommand())return;
  const {commandName}=interaction;
  if(commandName==="ping")return interaction.reply({content:`Pong! ${client.ws.ping}ms`,ephemeral:true});
  if(commandName==="undo"){
   const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("aeth_undo_confirm").setLabel("Desfazer estrutura").setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId("aeth_undo_cancel").setLabel("Cancelar").setStyle(ButtonStyle.Secondary));
   return interaction.reply({content:"⚠️ Remove somente os recursos registrados pelo setup AETH. Confirma?",components:[row],ephemeral:true});
  }
  if(commandName==="setup"){
   await interaction.deferReply({ephemeral:true});
   const result=await setupGuild(interaction.guild);
   const panels=await publishPanels(interaction.guild);
   const failures=result.failed.length+panels.failed.length;
   const details=[...result.failed.map(x=>`• ${x.resource} ${x.name}: ${x.error}`),...panels.failed.map(x=>`• painel ${x.channel}: ${x.error}`)].slice(0,8);
   const missing=panels.missing.length? `\nCanais de painel não encontrados: ${panels.missing.join(", ")}.`:"";
   const failureText=failures? `\n\n⚠️ ${failures} falha(s):\n${details.join("\n")}`:"\n\n✅ Nenhuma falha reportada.";
   return interaction.editReply(`**Configuração AETH concluída.**\nCargos criados: ${result.roles}\nCategorias criadas: ${result.categories}\nCanais criados: ${result.channels}\nPainéis novos: ${panels.published}\nPainéis atualizados: ${panels.updated}${missing}${failureText}`);
  }
  if(commandName==="painel"){
   await interaction.deferReply({ephemeral:true});
   const panels=await publishPanels(interaction.guild);
   return interaction.editReply(`**Central de painéis AETH concluída.**\nPainéis publicados: ${panels.published}\nPainéis atualizados: ${panels.updated}\nCanais não encontrados: ${panels.missing.length}\nFalhas: ${panels.failed.length}${panels.failed.length?"\n"+panels.failed.slice(0,5).map(x=>x.channel+": "+x.error).join("\n"):""}`);
  }
  if(commandName==="boas-vindas"){
   await interaction.deferReply({ephemeral:true});
   const embed=welcomeEmbed({id:interaction.user.id,user:interaction.user});
   await interaction.channel.send({embeds:[embed]});
   return interaction.editReply("Mensagem oficial de boas-vindas da AETH publicada neste canal.");
  }
  if(commandName==="booster"){
   await interaction.deferReply({ephemeral:true});
   const embed=new EmbedBuilder()
    .setColor(config.brand.color)
    .setTitle("💜・TORNE-SE UM BOOSTER AETH!")
    .setDescription("Quer fazer parte do crescimento da **AETH ® | DIGITAL STUDIO** e ainda receber benefícios exclusivos?\\n\\nAo impulsionar nosso servidor, você demonstra seu apoio à comunidade e desbloqueia vantagens especiais como forma de agradecimento!\\n\\n━━━━━━━━━━━━━━━━━━━━\\n\\n**✦・VANTAGENS EXCLUSIVAS**\\n\\n୨୧ **💎 Cargo exclusivo de Booster**\\nTenha um cargo especial para destacar seu apoio à AETH.\\n\\n୨୧ **🌟 Reconhecimento especial**\\nGanhe destaque entre os membros da nossa comunidade.\\n\\n୨୧ **🔒 Acesso a espaços exclusivos**\\nTenha acesso aos canais reservados para boosters.\\n\\n୨୧ **🎁 Benefícios especiais**\\nParticipe de vantagens, ações e possíveis recompensas exclusivas para boosters.\\n\\n୨୧ **💬 Atendimento diferenciado**\\nReceba reconhecimento especial em nossos canais de atendimento.\\n\\n━━━━━━━━━━━━━━━━━━━━\\n\\n**🚀・COMO IMPULSIONAR?**\\n1. Acesse as configurações do servidor.\\n2. Entre na opção de impulsionamento.\\n3. Escolha seus impulsos disponíveis.\\n4. Impulsione a AETH e faça parte desse apoio!\\n\\n━━━━━━━━━━━━━━━━━━━━\\n\\n**💜 Seu apoio fortalece nossa comunidade.**\\n\\nCada impulso faz a diferença. Obrigado por acreditar e crescer junto com a AETH!")
    .setImage("https://i.imgur.com/6ahmW8O.png")
    .setFooter({text:"AETH ® | DIGITAL STUDIO • Sua confiança, nossa evolução."});
   await interaction.channel.send({embeds:[embed]});
   return interaction.editReply("Painel Seja Booster publicado neste canal.");
  }
  if(commandName==="ticket"){
   await interaction.deferReply({ephemeral:true});const result=await createTicket(interaction.guild,interaction.user,interaction.options.getString("tipo"));
   return interaction.editReply(result.existed?`Você já possui um ticket: ${result.channel}`:`Atendimento aberto: ${result.channel}`);
  }
  if(commandName==="fechar")return closeTicket(interaction);
  if(commandName==="aviso"){
   const member=interaction.options.getMember("membro"),reason=interaction.options.getString("motivo");
   db.prepare("INSERT INTO warnings(guild_id,user_id,moderator_id,reason) VALUES(?,?,?,?)").run(interaction.guildId,member.id,interaction.user.id,reason);
   return interaction.reply({content:`Advertência registrada para ${member}. Motivo: ${reason}`,ephemeral:true});
  }
  if(commandName==="ban"){
   const member=interaction.options.getMember("membro"),reason=interaction.options.getString("motivo");
   if(!member?.bannable)return interaction.reply({content:"Não consigo banir esse membro. Verifique a hierarquia do bot.",ephemeral:true});
   await member.ban({reason:`${reason} | Responsável: ${interaction.user.tag}`});return interaction.reply({content:`🔨 ${member.user.tag} foi banido. Motivo: ${reason}`});
  }
  if(commandName==="limpar"){
   const amount=interaction.options.getInteger("quantidade"),deleted=await interaction.channel.bulkDelete(amount,true);
   return interaction.reply({content:`🧹 ${deleted.size} mensagens apagadas.`,ephemeral:true});
  }
 }catch(error){log("Erro interação:",error);const msg={content:"Ocorreu um erro. Confira as permissões do bot e os logs.",ephemeral:true};if(interaction.deferred||interaction.replied)await interaction.followUp(msg).catch(()=>{});else if(interaction.isRepliable())await interaction.reply(msg).catch(()=>{});}
});
client.login(config.token).catch(e=>{log("Falha no login Discord:",e.message);process.exit(1);});
