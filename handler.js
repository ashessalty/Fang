// Fang command handler: database bootstrap, permissions, plugin dispatch
// and group events.
// Adapted from TheMystic-Bot-MD (c) BrunoSobrino - GPL-3.0-or-later
// https://github.com/BrunoSobrino/TheMystic-Bot-MD
import { jidNormalizedUser } from 'baileys';
import { format } from 'util';
import { fileURLToPath } from 'url';
import path, { join } from 'path';
import { unwatchFile, watchFile } from 'fs';
import fs from 'fs';
import chalk from 'chalk';
import { smsg } from './src/libraries/simple.js';
import { getTranslator } from './src/libraries/language.js';
import { reportError } from './src/libraries/errorReport.js';
import { chatDefaults, settingsDefaults, userDefaults } from './constants.js';

const isNumber = (x) => typeof x === 'number' && !isNaN(x);
const delay = (ms) => isNumber(ms) && new Promise((resolve) => setTimeout(resolve, ms));

// --- LID helpers -------------------------------------------------------
// The same user can arrive as PN (...@s.whatsapp.net) or LID (...@lid).
const participantMatches = (u, jid, conn) => {
  const target = jidNormalizedUser(jid || '');
  if (!target) return false;

  const ids = [u?.id, u?.phoneNumber, u?.lid].filter(Boolean).map((x) => jidNormalizedUser(x));
  if (ids.includes(target)) return true;

  const resolved = conn?.resolveUser?.(target) || {};
  const alt = [resolved.jid, resolved.lid, resolved.id, resolved.pn]
    .filter(Boolean)
    .map((x) => jidNormalizedUser(x));
  return alt.some((x) => ids.includes(x));
};

const botIdentities = (conn) =>
  [conn?.user?.id, conn?.user?.lid, conn?.user?.jid]
    .filter(Boolean)
    .map((j) => jidNormalizedUser(j));

const botIs = (conn, jid) => {
  const target = jidNormalizedUser(jid || '');
  if (botIdentities(conn).includes(target)) return true;
  const resolved = conn?.resolveUser?.(target) || {};
  return [resolved.jid, resolved.lid]
    .filter(Boolean)
    .some((x) => botIdentities(conn).includes(jidNormalizedUser(x)));
};

// Per-bot setting: the bot's own DB value wins, then the global default.
const botSetting = (conn, key) => {
  const value = global.db.data?.settings?.[conn?.user?.id]?.[key];
  return value !== undefined ? value : global.opts?.[key];
};

const applyDefaults = (target, defaults) => {
  for (const key in defaults) {
    if (target[key] === undefined || !Object.hasOwn(target, key)) {
      target[key] = defaults[key];
    }
  }
};

/**
 * Handles messages.upsert
 * @param {import('baileys').BaileysEventMap<unknown>['messages.upsert']} chatUpdate
 */
export async function handler(chatUpdate) {
  const conn = this;
  conn.msgqueque = conn.msgqueque || [];
  conn.uptime = conn.uptime || Date.now();
  if (!chatUpdate) return;

  conn.pushMessage(chatUpdate.messages).catch(console.error);

  let m = chatUpdate.messages[chatUpdate.messages.length - 1];
  if (!m) return;
  if (global.db.data == null) await global.loadDatabase();

  try {
    m = smsg(conn, m) || m;
    if (!m || !m.chat) return;
    global.mconn = m;

    m.exp = 0;
    m.money = false;
    m.limit = false;

    // --- Database bootstrap -------------------------------------------
    try {
      // If this user was stored under their LID before, move the record.
      const rawSender = m.key?.participant || m.key?.remoteJid || '';
      if (
        rawSender.endsWith('@lid') &&
        global.db.data.users[rawSender] &&
        !global.db.data.users[m.sender]
      ) {
        global.db.data.users[m.sender] = global.db.data.users[rawSender];
        delete global.db.data.users[rawSender];
      }

      if (
        typeof global.db.data.users[m.sender] !== 'object' ||
        global.db.data.users[m.sender] === null
      ) {
        global.db.data.users[m.sender] = {};
      }
      const user = global.db.data.users[m.sender];
      user.name = m.name;
      applyDefaults(user, userDefaults);

      if (
        typeof global.db.data.chats[m.chat] !== 'object' ||
        global.db.data.chats[m.chat] === null
      ) {
        global.db.data.chats[m.chat] = {};
      }
      applyDefaults(global.db.data.chats[m.chat], chatDefaults);

      const botId = conn.user?.id;
      if (
        typeof global.db.data.settings[botId] !== 'object' ||
        global.db.data.settings[botId] === null
      ) {
        global.db.data.settings[botId] = {};
      }
      applyDefaults(global.db.data.settings[botId], settingsDefaults);
    } catch (error) {
      console.error(error);
    }

    const idioma = global.db.data.users[m.sender]?.language || global.defaultLenguaje;
    const tradutor = getTranslator(idioma, 'handler');

    // --- Bot modes ------------------------------------------------------
    if (botSetting(conn, 'nyimak')) return;
    if (!m.fromMe && botSetting(conn, 'self')) return;
    if (botSetting(conn, 'pconly') && m.chat.endsWith('g.us')) return;
    if (botSetting(conn, 'gconly') && !m.chat.endsWith('g.us')) return;
    if (botSetting(conn, 'swonly') && m.chat !== 'status@broadcast') return;
    if (typeof m.text !== 'string') m.text = '';

    // --- Identity / permissions ---------------------------------------
    const resolvedIdentity = (number) => conn.resolveUser?.(number + '@s.whatsapp.net') || {};
    const senderIds = new Set(
      [m.sender, m.key?.participantAlt, m.key?.remoteJidAlt]
        .filter(Boolean)
        .map((j) => jidNormalizedUser(j)),
    );
    const senderResolved = conn.resolveUser?.(m.sender) || {};
    if (senderResolved.jid) senderIds.add(jidNormalizedUser(senderResolved.jid));
    if (senderResolved.lid) senderIds.add(jidNormalizedUser(senderResolved.lid));

    const identityMatches = (resolved) =>
      [resolved.jid, resolved.lid]
        .filter(Boolean)
        .some((x) => senderIds.has(jidNormalizedUser(x)));

    const isROwner =
      (global.owner || [])
        .map(([number]) => number)
        .some((number) => {
          const resolved = resolvedIdentity(number);
          return [number + '@s.whatsapp.net', resolved.jid, resolved.lid]
            .filter(Boolean)
            .some((x) => senderIds.has(jidNormalizedUser(x)));
        }) || m.fromMe;
    const isOwner = isROwner || m.fromMe;
    const isMods =
      isOwner || (global.mods || []).some((number) => identityMatches(resolvedIdentity(number)));
    const isPrems =
      isROwner || isOwner || isMods || global.db.data.users[m.sender].premiumTime > 0;

    const _user = global.db.data.users[m.sender];

    // --- Optional command queue ----------------------------------------
    if (global.opts?.queque && m.text && !(isMods || isPrems)) {
      const queque = conn.msgqueque;
      const time = 1000 * 5;
      const previousID = queque[queque.length - 1];
      queque.push(m.id || m.key.id);
      const timer = setInterval(async function () {
        if (queque.indexOf(previousID) === -1) clearInterval(timer);
        await delay(time);
      }, time);
    }

    if (m.isBaileys) return;

    m.exp += Math.ceil(Math.random() * 10);

    // --- Group context --------------------------------------------------
    const groupMetadata =
      (m.isGroup
        ? (conn.chats[m.chat] || {}).metadata ||
          (await conn.groupMetadata(m.chat).catch(() => null))
        : {}) || {};
    const participants = (m.isGroup ? groupMetadata.participants : []) || [];
    const groupUser =
      (m.isGroup ? participants.find((u) => participantMatches(u, m.sender, conn)) : {}) || {};
    const botUser =
      (m.isGroup
        ? participants.find((u) =>
            participantMatches(u, conn.user?.id || conn.user?.lid || '', conn),
          )
        : {}) || {};

    const isRAdmin = groupUser?.admin == 'superadmin' || false;
    const isAdmin = isRAdmin || groupUser?.admin == 'admin' || false;
    const isBotAdmin = botUser?.admin || false;

    // --- Plugin dispatch ------------------------------------------------
    const pluginDir = join(path.dirname(fileURLToPath(import.meta.url)), './plugins');

    for (const name in global.plugins) {
      const plugin = global.plugins[name];
      if (!plugin || plugin.disabled) continue;

      const __filename = join(pluginDir, name);
      const properPluginsAll = { chatUpdate, __dirname: pluginDir, __filename };

      if (typeof plugin.all === 'function') {
        try {
          await plugin.all.call(conn, m, properPluginsAll);
        } catch (error) {
          console.error(error);
          reportError({
            bot: conn.user?.id,
            plugin: name,
            command: m.text,
            user: m.sender,
            chat: m.chat,
            message: format(error),
            stack: error?.stack || null,
          });
        }
      }

      if (!global.opts?.restrict && plugin.tags?.includes('admin')) continue;

      const str2Regex = (str) => str.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');
      const _prefix = plugin.customPrefix || conn.prefix || global.prefix;
      const match =
        (_prefix instanceof RegExp
          ? [[_prefix.exec(m.text), _prefix]]
          : Array.isArray(_prefix)
            ? _prefix.map((p) => {
                const re = p instanceof RegExp ? p : new RegExp(str2Regex(p));
                return [re.exec(m.text), re];
              })
            : typeof _prefix === 'string'
              ? [
                  [
                    new RegExp(str2Regex(_prefix)).exec(m.text),
                    new RegExp(str2Regex(_prefix)),
                  ],
                ]
              : [[[], new RegExp]]
        ).find((p) => p[0]) || [[], new RegExp];

      const properPluginsBefore = Object.assign(properPluginsAll, {
        match,
        conn,
        participants,
        groupMetadata,
        user: groupUser,
        bot: botUser,
        isROwner,
        isOwner,
        isRAdmin,
        isAdmin,
        isBotAdmin,
        isPrems,
      });

      if (typeof plugin.before === 'function') {
        try {
          if (await plugin.before.call(conn, m, properPluginsBefore)) continue;
        } catch (error) {
          console.error(error);
          reportError({
            bot: conn.user?.id,
            plugin: name,
            command: m.text,
            user: m.sender,
            chat: m.chat,
            message: String(error?.message || error),
            stack: error?.stack || null,
          });
        }
      }

      if (typeof plugin !== 'function') continue;

      const usedPrefix = (match[0] || [])[0];
      if (!usedPrefix) continue;

      const noPrefix = m.text.replace(usedPrefix, '');
      let [command, ...args] = noPrefix.trim().split(/\s+/).filter((v) => v);
      args = args || [];
      const _args = noPrefix.trim().split(/\s+/).slice(1);
      const text = _args.join(' ');
      command = (command || '').toLowerCase();

      const fail = plugin.fail || global.dfail;
      const isAccept =
        plugin.command instanceof RegExp
          ? plugin.command.test(command)
          : Array.isArray(plugin.command)
            ? plugin.command.some((cmd) =>
                cmd instanceof RegExp ? cmd.test(command) : cmd === command,
              )
            : typeof plugin.command === 'string'
              ? plugin.command === command
              : false;
      if (!isAccept) continue;

      m.plugin = name.split('/').pop();

      if (m.chat in global.db.data.chats || m.sender in global.db.data.users) {
        const chat = global.db.data.chats[m.chat];
        const user = global.db.data.users[m.sender];
        const botSpam = global.db.data.settings[conn.user?.id] || {};

        const bannedExceptions = [
          'owner-unbanchat.js',
          'info-creator.js',
          'owner-exec.js',
          'owner-exec2.js',
        ];
        if (!bannedExceptions.includes(name) && chat?.isBanned && !isROwner) return;

        if (m.text && user?.banned && !isROwner) {
          if (user.bannedMessageCount === undefined) user.bannedMessageCount = 0;

          if (user.bannedMessageCount < 3) {
            const n = user.bannedMessageCount + 1;
            const reason = user.bannedReason
              ? `${tradutor.texto1[2]} ${user.bannedReason}`
              : `${tradutor.texto1[3]}`;
            m.reply(
              `${tradutor.texto1[0]}\n${tradutor.texto1[1]} ${n}/3\n ${reason}\n ${tradutor.texto1[4]}`.trim(),
            );
            user.bannedMessageCount++;
          } else if (user.bannedMessageCount === 3) {
            user.bannedMessageSent = true;
          } else {
            return;
          }
          return;
        }

        if (
          botSpam.antispam &&
          m.text &&
          user &&
          user.lastCommandTime &&
          Date.now() - user.lastCommandTime < 5000 &&
          !isROwner
        ) {
          if (user.commandCount === 2) {
            const remaining = Math.ceil((user.lastCommandTime + 5000 - Date.now()) / 1000);
            if (remaining > 0) {
              m.reply(`${tradutor.texto5[0]}${remaining}${tradutor.texto5[1]}`);
              return;
            }
            user.commandCount = 0;
          } else {
            user.commandCount += 1;
          }
        } else if (user) {
          user.lastCommandTime = Date.now();
          user.commandCount = 1;
        }
      }

      const chatData = global.db.data.chats[m.chat] || {};
      if (chatData.modoadmin && !isOwner && !isROwner && m.isGroup && !isAdmin) return;

      const isActiveBot = (jid) =>
        botIs(global.conn, jid) || (global.conns || []).some((bot) => botIs(bot, jid));

      if (chatData.setPrimaryBot) {
        if (!isActiveBot(chatData.setPrimaryBot)) {
          console.log(`[ WARN ] Primary bot ${chatData.setPrimaryBot} is offline - releasing chat`);
          delete chatData.setPrimaryBot;
          global.db.data.chats[m.chat] = chatData;
        } else if (!botIs(conn, chatData.setPrimaryBot)) {
          return;
        }
      }

      if (plugin.rowner && plugin.owner && !(isROwner || isOwner)) {
        fail('owner', m, conn);
        continue;
      }
      if (plugin.rowner && !isROwner) {
        fail('rowner', m, conn);
        continue;
      }
      if (plugin.owner && !isOwner) {
        fail('owner', m, conn);
        continue;
      }
      if (plugin.mods && !isMods) {
        fail('mods', m, conn);
        continue;
      }
      if (plugin.premium && !isPrems) {
        fail('premium', m, conn);
        continue;
      }
      if (plugin.group && !m.isGroup) {
        fail('group', m, conn);
        continue;
      } else if (plugin.botAdmin && !isBotAdmin) {
        fail('botAdmin', m, conn);
        continue;
      } else if (plugin.admin && !isAdmin) {
        fail('admin', m, conn);
        continue;
      }
      if (plugin.private && m.isGroup) {
        fail('private', m, conn);
        continue;
      }
      if (plugin.register == true && _user?.registered === false) {
        fail('unreg', m, conn);
        continue;
      }

      m.isCommand = true;
      const xp = 'exp' in plugin ? parseInt(plugin.exp) : 17;
      if (xp > 200) m.reply(tradutor.texto6);
      else m.exp += xp;

      if (!isPrems && plugin.limit && _user.limit < plugin.limit * 1) {
        m.reply(`${tradutor.texto2} _${usedPrefix}buyall_`);
        continue;
      }
      if (plugin.level > _user.level) {
        m.reply(
          `${tradutor.texto3[0]} ${plugin.level} ${tradutor.texto3[1]} ${_user.level}, ${tradutor.texto3[2]} ${usedPrefix}lvl ${tradutor.texto3[3]}`,
        );
        continue;
      }

      const properPluginsHandler = Object.assign(properPluginsBefore, {
        usedPrefix,
        noPrefix,
        _args,
        args,
        command,
        text,
      });

      try {
        await plugin.call(conn, m, properPluginsHandler);
        if (!isPrems) m.limit = m.limit || plugin.limit || false;
      } catch (error) {
        m.error = error;
        console.error(error);
        if (error) {
          let errorText = format(error);
          for (const key of Object.values(global.APIKeys || {})) {
            errorText = errorText.replace(new RegExp(str2Regex(key), 'g'), '#HIDDEN#');
          }
          reportError({
            bot: conn.user?.id,
            plugin: m.plugin,
            command: `${usedPrefix}${command} ${args.join(' ')}`.trim(),
            user: m.sender,
            chat: m.chat,
            message: errorText,
            stack: error?.stack || null,
          });
          await m.reply(errorText);
        }
      } finally {
        if (typeof plugin.after === 'function') {
          try {
            await plugin.after.call(conn, m, properPluginsHandler);
          } catch (error) {
            console.error(error);
          }
        }
        if (m.limit) m.reply(`${tradutor.texto4[0]} ${+m.limit} ${tradutor.texto4[1]}`);
      }
      break;
    }
  } catch (error) {
    console.error(error);
  } finally {
    if (global.opts?.queque && m.text) {
      const index = conn.msgqueque.indexOf(m.id || m.key.id);
      if (index !== -1) conn.msgqueque.splice(index, 1);
    }

    if (m && m.sender && global.db.data?.users?.[m.sender]) {
      const user = global.db.data.users[m.sender];
      user.exp += m.exp;
      user.limit -= m.limit * 1;
    }

    if (m?.plugin && global.db.data?.stats) {
      const stats = global.db.data.stats;
      const now = +new Date();
      const stat = stats[m.plugin] || (stats[m.plugin] = {});

      if (!isNumber(stat.total)) stat.total = 1;
      if (!isNumber(stat.success)) stat.success = m.error != null ? 0 : 1;
      if (!isNumber(stat.last)) stat.last = now;
      if (!isNumber(stat.lastSuccess)) stat.lastSuccess = m.error != null ? 0 : now;

      stat.total += 1;
      stat.last = now;
      if (m.error == null) {
        stat.success += 1;
        stat.lastSuccess = now;
      }
    }

    try {
      if (!global.opts?.noprint) await (await import('./src/libraries/print.js')).default(m, conn);
    } catch (error) {
      console.error('Print failed:', error);
    }

    const settingsREAD = global.db.data?.settings?.[conn.user?.id] || {};
    if (global.opts?.autoread) await conn.readMessages([m.key]);
    if (settingsREAD.autoread2) await conn.readMessages([m.key]);
  }
}

/**
 * Handles group-participants.update
 */
export async function participantsUpdate({ id, participants, action }) {
  const conn = this || global.conn;
  const idioma = global.db.data?.chats?.[id]?.language || global.defaultLenguaje;
  const tradutor = getTranslator(idioma, 'participantsUpdate');

  const who = (participants || [])
    .map((p) => (typeof p === 'string' ? p : p?.phoneNumber || p?.id || ''))
    .filter(Boolean);

  if (botSetting(conn, 'self')) return;
  if (global.db.data == null) await global.loadDatabase();

  const chat = global.db.data.chats[id] || {};
  const botSettings = global.db.data.settings[conn?.user?.id] || {};
  let text = '';

  switch (action) {
    case 'add':
    case 'remove':
      if (chat.welcome && !chat.isBanned) {
        if (action === 'remove' && who.some((p) => botIs(conn, p))) return;

        const groupMetadata =
          (await conn?.groupMetadata(id)) || (conn?.chats[id] || {}).metadata;

        for (const participant of who) {
          try {
            const pp = await conn
              ?.profilePictureUrl(participant, 'image')
              .catch(
                () =>
                  'https://cdn.pixabay.com/photo/2015/10/05/22/37/blank-profile-picture-973460_960_720.png?q=60',
              );
            const picture = await conn?.getFile(pp);

            let antiArab = [];
            try {
              antiArab = JSON.parse(fs.readFileSync('./src/antiArab.json'));
            } catch {}

            const userPrefix = antiArab.some((prefix) => participant.startsWith(prefix));
            const botParticipant =
              groupMetadata?.participants?.find((u) =>
                participantMatches(u, conn?.user?.id || conn?.user?.lid || '', conn),
              ) || {};
            const isBotAdmin = botParticipant?.admin === 'admin';

            text =
              action === 'add'
                ? (chat.sWelcome || tradutor.texto1 || conn.welcome || 'Welcome, @user!')
                    .replace('@subject', await conn?.getName(id))
                    .replace('@desc', groupMetadata?.desc?.toString() || tradutor.texto10)
                    .replace('@user', '@' + participant.split('@')[0])
                : (chat.sBye || tradutor.texto2 || conn.bye || 'Goodbye, @user!').replace(
                    '@user',
                    '@' + participant.split('@')[0],
                  );

            if (
              userPrefix &&
              chat.antiArab &&
              botSettings.restrict &&
              isBotAdmin &&
              action === 'add'
            ) {
              const response = await conn.groupParticipantsUpdate(id, [participant], 'remove');
              if (response?.[0]?.status === '404') return;

              const fakeContact = {
                key: {
                  participants: '0@s.whatsapp.net',
                  remoteJid: 'status@broadcast',
                  fromMe: false,
                  id: 'Halo',
                },
                message: {
                  contactMessage: {
                    vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Bot;;;\nFN:Bot\nitem1.TEL;waid=${participant.split('@')[0]}:${participant.split('@')[0]}\nitem1.X-ABLabel:Phone\nEND:VCARD`,
                  },
                },
                participant: '0@s.whatsapp.net',
              };

              await conn?.sendMessage(
                id,
                {
                  text: `${tradutor.texto9[0]}${participant.split('@')[0]}${tradutor.texto9[1]}`,
                  mentions: [participant],
                },
                { quoted: fakeContact },
              );
              return;
            }

            await conn?.sendFile(id, picture.data, 'pp.jpg', text, null, false, {
              mentions: [participant],
            });
          } catch (error) {
            console.error(error);
          }
        }
      }
      break;

    case 'promote':
      text = chat.sPromote || tradutor.texto3 || conn?.spromote || '@user is now an admin.';
    // falls through
    case 'demote':
      if (!text) {
        text =
          chat.sDemote || tradutor.texto4 || conn?.sdemote || '@user is no longer an admin.';
      }
      text = text.replace('@user', '@' + (who[0] || '').split('@')[0]);
      if (chat.detect && !chat.isBanned) {
        conn?.sendMessage(id, { text, mentions: conn?.parseMention(text) });
      }
      break;
  }
}

/**
 * Handles groups.update
 */
export async function groupsUpdate(groupsUpdate) {
  const conn = this || global.conn;
  const idioma =
    global.db.data.chats[groupsUpdate?.[0]?.id]?.language || global.defaultLenguaje;
  const tradutor = getTranslator(idioma, 'participantsUpdate');

  if (botSetting(conn, 'self')) return;

  for (const groupUpdate of groupsUpdate) {
    const id = groupUpdate.id;
    if (!id || groupUpdate.subjectTime) continue;

    const chat = global.db.data.chats[id];
    if (!chat?.detect) continue;

    let text = '';
    if (groupUpdate?.desc) {
      text = (chat.sDesc || tradutor.texto5 || conn.sDesc || 'Description changed to:\n@desc').replace(
        '@desc',
        groupUpdate.desc,
      );
    }
    if (groupUpdate?.subject) {
      text = (chat.sSubject || tradutor.texto6 || conn.sSubject || 'Subject changed to:\n@subject').replace(
        '@subject',
        groupUpdate.subject,
      );
    }
    if (groupUpdate?.icon) {
      text = chat.sIcon || tradutor.texto7 || conn.sIcon || 'Icon changed.';
    }
    if (groupUpdate?.revoke) {
      text = (chat.sRevoke || tradutor.texto8 || conn.sRevoke || 'Group link changed:\n@revoke').replace(
        '@revoke',
        groupUpdate.revoke,
      );
    }

    if (!text) continue;
    await conn?.sendMessage(id, { text, mentions: conn?.parseMention(text) });
  }
}

/**
 * Handles call events (anti-call).
 */
export async function callUpdate(callUpdate) {
  const conn = this || global.conn;
  if (!conn) return;

  const antiCall = global.db.data?.settings?.[conn.user?.id]?.antiCall;
  if (!antiCall) return;

  for (const call of callUpdate) {
    if (call.isGroup || call.status !== 'offer') continue;

    const idioma = global.db.data?.users?.[call.from]?.language || global.defaultLenguaje;
    const tradutor = getTranslator(idioma, 'callUpdate');
    const type = call.isVideo ? tradutor.texto2 : tradutor.texto3;

    await conn.reply(
      call.from,
      `${tradutor.texto1[0]}${call.from.split('@')[0]}${tradutor.texto1[1]}${type}${tradutor.texto1[2]}\n${tradutor.texto4}`,
      false,
      { mentions: [call.from] },
    );
    await conn.updateBlockStatus(call.from, 'block').catch(() => {});
  }
}

/**
 * Handles message.delete (anti-delete).
 */
export async function deleteUpdate(message) {
  const conn = this || global.conn;
  if (!conn) return;

  const participant = message?.participant;
  const idioma = global.db.data?.users?.[participant]?.language || global.defaultLenguaje;
  const tradutor = getTranslator(idioma, 'deleteUpdate');

  const now = new Date(Date.now() + 3600000);
  const date = now.toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });
  const time = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: true,
  });

  try {
    const { fromMe, id, participant } = message;
    if (fromMe) return;

    const raw = conn.loadMessage(id);
    const msg = raw ? conn.serializeM(raw) : null;
    if (!msg) return;

    const chat = global.db.data.chats[msg.chat] || {};
    if (!chat.antidelete) return;

    const text = `${tradutor.texto1[0]}\n${tradutor.texto1[1]} @${participant.split('@')[0]}\n${tradutor.texto1[2]} ${time}\n${tradutor.texto1[3]} ${date}\n\n${tradutor.texto1[4]}\n${tradutor.texto1[5]}`.trim();

    await conn.sendMessage(msg.chat, { text, mentions: [participant] }, { quoted: msg });
    conn.copyNForward(msg.chat, msg).catch((error) => console.error(error));
  } catch (error) {
    console.error(error);
  }
}

// Fallback used when a plugin fails its permission check.
global.dfail = (type, m, conn) => {
  const idioma = global.db.data?.users?.[m.sender]?.language || global.defaultLenguaje;
  const tradutor = getTranslator(idioma, 'dfail');

  const msg = {
    rowner: tradutor.texto1,
    owner: tradutor.texto2,
    mods: tradutor.texto3,
    premium: tradutor.texto4,
    group: tradutor.texto5,
    private: tradutor.texto6,
    admin: tradutor.texto7,
    botAdmin: tradutor.texto8,
    unreg: tradutor.texto9,
    restrict: tradutor.texto10,
  }[type];

  const chatData = global.db.data.chats[m.chat] || {};
  const isActiveBot = (jid) =>
    botIs(global.conn, jid) || (global.conns || []).some((bot) => botIs(bot, jid));

  if (chatData.setPrimaryBot) {
    if (!isActiveBot(chatData.setPrimaryBot)) {
      delete chatData.setPrimaryBot;
      global.db.data.chats[m.chat] = chatData;
    } else if (!botIs(conn, chatData.setPrimaryBot)) {
      return;
    }
  }

  if (msg) return conn.sendMessage(m.chat, { text: msg }, { quoted: m });
};

// Hot reload this handler when the file changes.
const file = global.__filename(import.meta.url, true);
if (!global.handlerWatcher) {
  global.handlerWatcher = true;
  watchFile(file, async () => {
    unwatchFile(file);
    global.handlerWatcher = false;
    console.log(chalk.redBright('handler.js changed, reloading...'));
    if (global.reloadHandler) await global.reloadHandler(true);
  });
}
