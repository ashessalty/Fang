// FANG launcher
// Launcher: runs main.js as a child process and restarts it if it exits.
// Exit codes from main.js:  0 = stop,  2 = fatal (e.g. logged out), anything else = restart
import { fork } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const main = path.join(path.dirname(fileURLToPath(import.meta.url)), 'main.js')
let child
let restarts = 0
let lastStart = 0

function run() {
  lastStart = Date.now()
  child = fork(main, process.argv.slice(2))

  child.on('message', (msg) => {
    if (msg === 'restart') child.kill() // plugins can call process.send('restart')
  })

  child.on('exit', (code, signal) => {
    if (code === 0 || code === 2) {
      console.log(`[fang] main.js exited with code ${code}, not restarting`)
      process.exit(code)
    }
    // if it lived over a minute, treat it as healthy and reset the crash counter
    restarts = Date.now() - lastStart > 60_000 ? 1 : restarts + 1
    const delay = Math.min(1000 * 2 ** (restarts - 1), 30_000)
    console.log(`[fang] main.js stopped (code ${code}, ${signal ?? 'no signal'}). Restarting in ${delay / 1000}s...`)
    setTimeout(run, delay)
  })
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.once(sig, () => {
    // Ask main.js to shut down cleanly (it flushes the database) and wait for
    // it. On Windows a child killed with a signal gets no chance to clean up,
    // so the IPC message is the portable path; kill is only the fallback.
    const done = () => process.exit(0)
    child?.removeAllListeners('exit')
    child?.once('exit', done)
    try { child?.send('shutdown', () => {}) } catch {}
    setTimeout(() => child?.kill(sig), 2000).unref()
    setTimeout(done, 7000).unref()
  })
}

run()
