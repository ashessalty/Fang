// Defaults created for every user, chat and bot setting in the database.
// Keep this file in sync with the fields used by handler.js and plugins.

export const userDefaults = {
  name: '',
  exp: 0,
  level: 0,
  limit: 20,
  money: 0,
  premiumTime: 0,
  registered: false,
  banned: false,
  bannedReason: '',
  bannedMessageCount: 0,
  language: '',
  lastCommandTime: 0,
  commandCount: 0,
};

export const chatDefaults = {
  isBanned: false,
  welcome: false,
  detect: false,
  antidelete: false,
  antiArab: false,
  modoadmin: false,
  setPrimaryBot: '',
  language: '',
  sWelcome: '',
  sBye: '',
  sPromote: '',
  sDemote: '',
  sDesc: '',
  sSubject: '',
  sIcon: '',
  sRevoke: '',
};

export const settingsDefaults = {
  self: false,
  nyimak: false,
  pconly: false,
  gconly: false,
  swonly: false,
  antispam: false,
  antiCall: false,
  autoread: false,
  autoread2: false,
  restrict: false,
};
