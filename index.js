const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  SlashCommandBuilder,
  MessageFlags,
  Events,
} = require("discord.js");

// ===================== AYARLAR =====================
const TOKEN = process.env.TOKEN; // Render'da Environment Variables'a TOKEN olarak ekle

const HOSGELDIN_KANAL_ID = "123456789012345678"; // hoş geldin kanalı
const TICKET_KATEGORI_ID = "123456789012345678"; // ticketların açılacağı kategori
const LOG_KANAL_ID = "";                          // (opsiyonel) ticket logu, istemezsen boş bırak
const PING_ROL_ID = "";                           // (opsiyonel) ticket açılınca etiketlenecek rol

// Resim linkleri (Discord'a yükleyip "Bağlantıyı kopyala" ile al, direkt resim linki olmalı)
const PANEL_RESIM_URL = "https://ORNEK.com/harlem-panel.png";
const HOSGELDIN_PFP_URL = "https://ORNEK.com/harlem-hosgeldin.png";
const FOOTER_ICON_URL = "https://ORNEK.com/harlem-icon.png";

// Panel yazıları
const PANEL_BASLIK = "HARLEM FFA ARENA | DESTEK MERKEZİ";
const PANEL_ALT_YAZI = "HARLEM ARENA | DESTEK EKİBİ";
const PANEL_FOOTER = "HARLEM FFA ARENA";
const EMBED_RENK = 0x0050ff;

// Ticket türleri -> emojileri buradan değiştir
const TICKET_TURLERI = [
  { key: "genel", ad: "Genel Destek", emoji: "🌐", aciklama: "Sunucu veya Discord hakkında yardım almak için bu ticketı açabilirsin." },
  { key: "sikayet", ad: "Oyuncu Şikayeti", emoji: "👤", aciklama: "Kural ihlali yapan oyuncuları kanıtlarıyla birlikte bize bildirebilirsin." },
  { key: "yetkili", ad: "Yetkili Başvurusu", emoji: "🧑‍💼", aciklama: "HARLEM ekibine katılmak için başvurunu buradan oluşturabilirsin." },
  { key: "bug", ad: "Bug / Hata Bildirimi", emoji: "⚠️", aciklama: "Karşılaştığın hata veya bugları detaylarıyla birlikte bize bildirebilirsin." },
  { key: "ban", ad: "Ban İtiraz", emoji: "⛔", aciklama: "Aldığın banın haksız olduğunu düşünüyorsan buradan itiraz edebilirsin." },
  { key: "mute", ad: "Mute İtiraz", emoji: "🔇", aciklama: "Aldığın susturmanın haksız olduğunu düşünüyorsan buradan itiraz edebilirsin." },
];
// ====================================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const ADMIN = PermissionFlagsBits.Administrator;
const SAFE_MENTIONS = { parse: ["users", "roles"] }; // @everyone / @here engelli

// ===================== SLASH KOMUT TANIMLARI =====================
const slashKomutlar = [
  new SlashCommandBuilder()
    .setName("kick").setDescription("Bir kullanıcıyı sunucudan atar")
    .addUserOption((o) => o.setName("kullanici").setDescription("Atılacak kullanıcı").setRequired(true))
    .addStringOption((o) => o.setName("sebep").setDescription("Sebep"))
    .setDefaultMemberPermissions(ADMIN).setDMPermission(false),
  new SlashCommandBuilder()
    .setName("ban").setDescription("Bir kullanıcıyı sunucudan yasaklar")
    .addUserOption((o) => o.setName("kullanici").setDescription("Yasaklanacak kullanıcı").setRequired(true))
    .addStringOption((o) => o.setName("sebep").setDescription("Sebep"))
    .setDefaultMemberPermissions(ADMIN).setDMPermission(false),
  new SlashCommandBuilder()
    .setName("msg").setDescription("Botun senin yazdığın mesajı atmasını sağlar")
    .addStringOption((o) => o.setName("mesaj").setDescription("Gönderilecek mesaj").setRequired(true))
    .setDefaultMemberPermissions(ADMIN).setDMPermission(false),
  new SlashCommandBuilder()
    .setName("ticketpanel").setDescription("Ticket açma panelini gönderir")
    .setDefaultMemberPermissions(ADMIN).setDMPermission(false),
  new SlashCommandBuilder()
    .setName("ticketekle").setDescription("Ticketa kullanıcı ekler")
    .addUserOption((o) => o.setName("kullanici").setDescription("Eklenecek kullanıcı").setRequired(true))
    .setDefaultMemberPermissions(ADMIN).setDMPermission(false),
  new SlashCommandBuilder()
    .setName("ticketcikar").setDescription("Ticketdan kullanıcı çıkarır")
    .addUserOption((o) => o.setName("kullanici").setDescription("Çıkarılacak kullanıcı").setRequired(true))
    .setDefaultMemberPermissions(ADMIN).setDMPermission(false),
].map((c) => c.toJSON());

// ===================== YARDIMCI =====================
async function logGonder(guild, content) {
  if (!LOG_KANAL_ID) return;
  const kanal = guild.channels.cache.get(LOG_KANAL_ID);
  if (kanal) kanal.send(content).catch(() => {});
}

function panelRow() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("harlem_ticket_secim")
      .setPlaceholder("Bir seçenek seç...")
      .addOptions(
        TICKET_TURLERI.map((t) => ({
          label: t.ad,
          value: t.key,
          description: t.aciklama.slice(0, 100),
          emoji: t.emoji,
        }))
      )
  );
}

function ticketMi(channel) {
  return channel.parentId === TICKET_KATEGORI_ID && channel.topic && channel.topic.includes("|");
}

// ===================== KOMUTLAR (h! ve / ortak) =====================
// ctx: { guild, channel, member, reply(text, private) }
const komutlar = {
  async kick(ctx, { hedef, sebep }) {
    if (!hedef) return ctx.reply("❌ Kullanıcı bulunamadı. Örnek: `h!kick @kullanıcı sebep`", true);
    if (!hedef.kickable) return ctx.reply("❌ Bu kişiyi atamam (rolü benden yüksek veya eşit olabilir).", true);
    await hedef.kick(`${ctx.member.user.tag} tarafından: ${sebep}`);
    return ctx.reply(`👢 ${hedef} atıldı. **Sebep:** ${sebep}`);
  },

  async ban(ctx, { hedef, sebep }) {
    if (!hedef) return ctx.reply("❌ Kullanıcı bulunamadı. Örnek: `h!ban @kullanıcı sebep`", true);
    if (!hedef.bannable) return ctx.reply("❌ Bu kişiyi yasaklayamam (rolü benden yüksek veya eşit olabilir).", true);
    await hedef.ban({ reason: `${ctx.member.user.tag} tarafından: ${sebep}` });
    return ctx.reply(`🔨 ${hedef} yasaklandı. **Sebep:** ${sebep}`);
  },

  async msg(ctx, { mesaj }) {
    if (!mesaj) return ctx.reply("❌ Bir mesaj yazmalısın. Örnek: `h!msg Merhaba!`", true);
    await ctx.channel.send({ content: mesaj, allowedMentions: SAFE_MENTIONS });
    return ctx.reply("Mesaj gönderildi ✅", true, true);
  },

  async ticketpanel(ctx) {
    const konular = TICKET_TURLERI.map((t) => `• ${t.ad}`).join("\n");
    const embed = new EmbedBuilder()
      .setTitle(PANEL_BASLIK)
      .setDescription(
        "Yardıma mı ihtiyacın var? Biz buradayız!\n\n" +
          "Aşağıdaki menüden destek talebi oluşturabilirsin.\n\n" +
          `**Destek Konuları**\n${konular}\n\n` +
          "Lütfen gereksiz ticket açmayın. Ekibimiz en kısa sürede sizinle ilgilenecektir.\n\n" +
          `**${PANEL_ALT_YAZI}**`
      )
      .setColor(EMBED_RENK)
      .setThumbnail(PANEL_RESIM_URL)
      .setFooter({ text: PANEL_FOOTER, iconURL: FOOTER_ICON_URL });

    await ctx.channel.send({ embeds: [embed], components: [panelRow()] });
    return ctx.reply("Panel gönderildi ✅", true, true);
  },

  async ticketekle(ctx, { hedef }) {
    if (!ticketMi(ctx.channel)) return ctx.reply("❌ Bu komut sadece ticket kanalında kullanılır.", true);
    if (!hedef) return ctx.reply("❌ Kullanıcı bulunamadı.", true);
    await ctx.channel.permissionOverwrites.edit(hedef.id, { ViewChannel: true, SendMessages: true });
    return ctx.reply(`✅ ${hedef} ticketa eklendi.`);
  },

  async ticketcikar(ctx, { hedef }) {
    if (!ticketMi(ctx.channel)) return ctx.reply("❌ Bu komut sadece ticket kanalında kullanılır.", true);
    if (!hedef) return ctx.reply("❌ Kullanıcı bulunamadı.", true);
    await ctx.channel.permissionOverwrites.delete(hedef.id);
    return ctx.reply(`✅ ${hedef} ticketdan çıkarıldı.`);
  },
};

// ===================== h! / H! (prefix) =====================
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;
  if (!message.content.toLowerCase().startsWith("h!")) return;

  const raw = message.content.slice(2).trim();
  const [adRaw, ...args] = raw.split(/\s+/);
  const ad = (adRaw || "").toLowerCase();
  if (!komutlar[ad]) return;

  if (!message.member.permissions.has(ADMIN)) {
    return message.reply("❌ Bu komutu sadece yöneticiler kullanabilir.").catch(() => {});
  }

  const ctx = {
    guild: message.guild,
    channel: message.channel,
    member: message.member,
    reply: async (text, _private, silent) => {
      if (silent) return; // h!msg ve h!ticketpanel için ek cevap yok
      return message.channel.send({ content: text, allowedMentions: { parse: [] } });
    },
  };

  // h!msg ve h!ticketpanel: komut mesajını sil
  if (ad === "msg" || ad === "ticketpanel") await message.delete().catch(() => {});

  let hedef = message.mentions.members.first() || null;
  if (!hedef && args[0] && /^\d{17,20}$/.test(args[0])) {
    hedef = await message.guild.members.fetch(args[0]).catch(() => null);
  }
  const sebep = args.slice(1).join(" ") || "Sebep belirtilmedi";
  const mesaj = raw.slice(adRaw.length).trim();

  try {
    await komutlar[ad](ctx, { hedef, sebep, mesaj });
  } catch (err) {
    console.error(err);
    message.channel.send("❌ Bir hata oluştu, yetkilerimi kontrol et.").catch(() => {});
  }
});

// ===================== / (slash) + TICKET ETKİLEŞİMLERİ =====================
client.on(Events.InteractionCreate, async (interaction) => {
  try {
    // ---------- Slash komutlar ----------
    if (interaction.isChatInputCommand()) {
      const ad = interaction.commandName;
      if (!komutlar[ad]) return;

      if (!interaction.memberPermissions.has(ADMIN)) {
        return interaction.reply({ content: "❌ Bu komutu sadece yöneticiler kullanabilir.", flags: MessageFlags.Ephemeral });
      }

      const ctx = {
        guild: interaction.guild,
        channel: interaction.channel,
        member: interaction.member,
        reply: (text, priv) =>
          interaction.reply({
            content: text,
            flags: priv ? MessageFlags.Ephemeral : undefined,
            allowedMentions: { parse: [] },
          }),
      };

      const hedefUser = interaction.options.getUser("kullanici");
      const hedef = hedefUser ? await interaction.guild.members.fetch(hedefUser.id).catch(() => null) : null;

      return komutlar[ad](ctx, {
        hedef,
        sebep: interaction.options.getString("sebep") || "Sebep belirtilmedi",
        mesaj: interaction.options.getString("mesaj"),
      });
    }

    // ---------- Ticket açma (menü) ----------
    if (interaction.isStringSelectMenu() && interaction.customId === "harlem_ticket_secim") {
      const guild = interaction.guild;
      const tur = TICKET_TURLERI.find((t) => t.key === interaction.values[0]);
      const kategori = guild.channels.cache.get(TICKET_KATEGORI_ID);

      // Menüyü sıfırla (seçili kalmasın)
      interaction.message.edit({ components: [panelRow()] }).catch(() => {});

      if (!kategori) {
        return interaction.reply({ content: "❌ Ticket kategorisi bulunamadı, yetkililere haber ver.", flags: MessageFlags.Ephemeral });
      }

      const mevcut = guild.channels.cache.find(
        (c) => c.parentId === TICKET_KATEGORI_ID && c.topic && c.topic.split("|")[0] === interaction.user.id
      );
      if (mevcut) {
        return interaction.reply({ content: `Zaten açık bir ticketın var: ${mevcut}`, flags: MessageFlags.Ephemeral });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const kanal = await guild.channels.create({
        name: `${tur.key}-${interaction.user.username}`.slice(0, 90),
        type: ChannelType.GuildText,
        parent: TICKET_KATEGORI_ID,
        topic: `${interaction.user.id}|${tur.ad}`,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          {
            id: interaction.user.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory],
          },
          {
            id: client.user.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels],
          },
        ],
        // Yönetici yetkisi olanlar zaten tüm kanalları görür
      });

      const embed = new EmbedBuilder()
        .setTitle(`${tur.emoji} ${tur.ad}`)
        .setDescription(
          `Merhaba ${interaction.user}, ticketın açıldı.\nKonunu detaylıca yaz, yetkililer en kısa sürede ilgilenecek.`
        )
        .setColor(EMBED_RENK)
        .setFooter({ text: PANEL_FOOTER, iconURL: FOOTER_ICON_URL });

      const kapat = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("harlem_ticket_kapat")
          .setLabel("Ticketı Kapat")
          .setEmoji("🔒")
          .setStyle(ButtonStyle.Danger)
      );

      await kanal.send({
        content: `${interaction.user}${PING_ROL_ID ? ` <@&${PING_ROL_ID}>` : ""}`,
        embeds: [embed],
        components: [kapat],
        allowedMentions: SAFE_MENTIONS,
      });

      logGonder(guild, `🎫 ${interaction.user} **${tur.ad}** ticketı açtı: ${kanal}`);
      return interaction.editReply({ content: `Ticketın açıldı: ${kanal}` });
    }

    // ---------- Ticket kapatma (buton) ----------
    if (interaction.isButton() && interaction.customId === "harlem_ticket_kapat") {
      if (!interaction.memberPermissions.has(ADMIN)) {
        return interaction.reply({ content: "❌ Ticketı sadece yöneticiler kapatabilir.", flags: MessageFlags.Ephemeral });
      }
      await interaction.reply("🔒 Ticket 5 saniye içinde kapanıyor...");
      logGonder(interaction.guild, `🔒 \`${interaction.channel.name}\` ticketı ${interaction.user} tarafından kapatıldı.`);
      setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
    }
  } catch (err) {
    console.error(err);
    if (interaction.isRepliable()) {
      const mesaj = { content: "❌ Bir hata oluştu, yetkilerimi kontrol et.", flags: MessageFlags.Ephemeral };
      if (interaction.deferred || interaction.replied) interaction.followUp(mesaj).catch(() => {});
      else interaction.reply(mesaj).catch(() => {});
    }
  }
});

// ===================== HOŞ GELDİN =====================
client.on(Events.GuildMemberAdd, async (member) => {
  const kanal = member.guild.channels.cache.get(HOSGELDIN_KANAL_ID);
  if (!kanal) return;

  const olusturma = Math.floor(member.user.createdTimestamp / 1000);
  const embed = new EmbedBuilder()
    .setAuthor({ name: "HARLEM NETWORK", iconURL: HOSGELDIN_PFP_URL })
    .setDescription(
      `Aramıza hoş geldin ${member}! 🎉\n\n` +
        `👤 **Hesap Yaşı:** <t:${olusturma}:R> (<t:${olusturma}:D>)\n` +
        `📊 **Üye Sırası:** **${member.guild.memberCount}.** üye olarak katıldın!`
    )
    .setColor(EMBED_RENK)
    .setThumbnail(HOSGELDIN_PFP_URL)
    .setFooter({ text: "HARLEM NETWORK", iconURL: HOSGELDIN_PFP_URL })
    .setTimestamp();

  kanal.send({ content: `${member}`, embeds: [embed] }).catch(console.error);
});

// ===================== BAŞLANGIÇ =====================
client.once(Events.ClientReady, async (c) => {
  await c.application.commands.set(slashKomutlar);
  console.log(`${c.user.tag} aktif!`);
});

client.login(TOKEN);
