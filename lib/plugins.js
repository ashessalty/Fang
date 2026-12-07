import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/*
 Plugin shape (default export):
 {
   name, commands?, description?, usage?, category?,
   ownerOnly?, premium?, groupOnly?, private?, admin?, botAdmin?, cooldown? (seconds),
   run?(ctx),            // command handler
   onMessage?(ctx),      // runs on every incoming message
   onStatus?(ctx),       // runs on every status/story update
   events?: { '<baileys event>': async ({ sock, data, app }) => {} }
 }
*/
export class PluginManager {
  plugins = new Map()   // file -> plugin
  commands = new Map()  // command/alias -> plugin
  #timers = new Map()
  #cooldowns = new Map()
  #watcher = null

  constructor(dir, app) {
    this.dir = path.resolve(dir)
    this.app = app
    this.log = app.log
  }

  async loadAll() {
    fs.mkdirSync(this.dir, { recursive: true })
    for (const f of fs.readdirSync(this.dir, { recursive: true })) {
      if (f.endsWith('.js')) await this.load(f)
    }
    this.#watch()
    this.log.info(`Loaded ${this.plugins.size} plugins, ${this.commands.size} commands`)
  }

  // Legacy function plugins are skipped WITHOUT importing them: importing the
  // ~300 inherited ones takes over a minute and runs their top-level side
  // effects. Any ESM default export is loaded; the object shape is validated.
  #looksModern(file) {
    try {
      return /export\s+default\b/.test(fs.readFileSync(path.join(this.dir, file), 'utf8'))
    } catch {
      return false
    }
  }

  async load(file) {
    this.unload(file)
    if (!this.#looksModern(file)) return
    try {
      const url = pathToFileURL(path.join(this.dir, file)).href + `?v=${Date.now()}`
      const plugin = (await import(url)).default
      if (!plugin || typeof plugin !== 'object' || !plugin.name) throw new Error('plugin must default-export an object with a "name"')
      plugin.file = file
      plugin.commands = (plugin.commands ?? (plugin.run ? [plugin.name] : [])).map((c) => c.toLowerCase())
      for (const c of plugin.commands) {
        if (this.commands.has(c)) this.log.warn(`Command "${c}" in ${file} overrides another plugin`)
        this.commands.set(c, plugin)
      }
      this.plugins.set(file, plugin)
    } catch (err) {
      this.log.error({ err }, `Failed to load plugin ${file}`)
    }
  }

  unload(file) {
    const p = this.plugins.get(file)
    if (!p) return
    for (const c of p.commands) if (this.commands.get(c) === p) this.commands.delete(c)
    this.plugins.delete(file)
  }

  #watch() {
    try {
      this.#watcher = fs.watch(this.dir, { recursive: true }, (_, file) => {
        if (!file?.endsWith('.js')) return
        clearTimeout(this.#timers.get(file))
        this.#timers.set(file, setTimeout(async () => {
          if (fs.existsSync(path.join(this.dir, file))) await this.load(file)
          else this.unload(file)
        }, 200))
      })
    } catch (err) {
      this.log.warn({ err }, 'Hot reload unavailable; use the reload command')
    }
  }

  // Stop watching for changes and drop pending reload timers.
  close() {
    this.#watcher?.close()
    this.#watcher = null
    for (const t of this.#timers.values()) clearTimeout(t)
    this.#timers.clear()
  }

  async #hook(name, ctx) {
    for (const p of this.plugins.values()) {
      if (!p[name]) continue
      try { await p[name](ctx) } catch (err) { this.log.error({ err }, `${name} failed in ${p.name}`) }
    }
  }

  // Raw Baileys events (group-participants.update, call, messages.update, ...)
  async emit(event, data, sock) {
    for (const p of this.plugins.values()) {
      const h = p.events?.[event]
      if (!h) continue
      try { await h({ sock, data, app: this.app }) }
      catch (err) { this.log.error({ err }, `event ${event} failed in ${p.name}`) }
    }
  }

  async handle(ctx) {
    const { db } = this.app
    if (ctx.isStatus) return this.#hook('onStatus', ctx)
    if (db.getGlobal('mode', 'public') === 'private' && !ctx.isOwner) return
    if (!ctx.isOwner && ctx.senderIds.some((i) => db.data.users[i]?.banned)) return

    await this.#hook('onMessage', ctx)
    if (!ctx.command) return
    const p = this.commands.get(ctx.command)
    if (!p?.run) return

    if (p.ownerOnly && !ctx.isOwner) return ctx.reply('Owner only.')
    if (p.premium && !ctx.isOwner && !ctx.senderIds.some((i) => db.data.users[i]?.premium)) return ctx.reply('Premium users only.')
    if (p.groupOnly && !ctx.isGroup) return ctx.reply('This command only works in groups.')
    if (p.private && ctx.isGroup) return ctx.reply('This command only works in private chats.')
    if (p.admin && !ctx.isOwner && !(await ctx.isAdmin())) return ctx.reply('Group admins only.')
    if (p.botAdmin && !(await ctx.isBotAdmin())) return ctx.reply('I need to be a group admin to do that.')

    if (p.cooldown && !ctx.isOwner) {
      const k = `${ctx.command}:${ctx.sender}` // per command, so .8ball doesn't block .joke
      const wait = (this.#cooldowns.get(k) ?? 0) - Date.now()
      if (wait > 0) return ctx.reply(`Slow down, try again in ${Math.ceil(wait / 1000)}s.`)
      this.#cooldowns.set(k, Date.now() + p.cooldown * 1000)
    }

    db.stat(ctx.command)
    if (ctx.pushName) db.user(ctx.sender).name = ctx.pushName

    try {
      await p.run(ctx)
    } catch (err) {
      this.log.error({ err }, `Command ${ctx.command} failed`)
      await ctx.reply(`Something went wrong: ${err?.message ?? 'unknown error'}`)
    }
  }
}
