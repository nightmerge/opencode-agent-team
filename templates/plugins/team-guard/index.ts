import { Plugin } from "@opencode/plugin"
import { execFile } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { watchdog } from "./watch.mjs"
import { acquire, hold, sameModel } from "./queue.mjs"

export default Plugin.define({
  id: "team-guard",
  async setup(ctx) {
    const stop = new AbortController()
    const dir = ctx.location.directory
    const lock = join(homedir(), ".local/state/opencode/ollama-slot")
    const pending = new Map<string, Array<() => () => Promise<void>>>()
    const key = (e: { sessionID: string; kind: string }) => `${e.sessionID}:${e.kind}`

    // 1. Watchdog: local timer, no LLM. Alerts once after 5 min without progress.
    const watch = watchdog(dir, (message: string) => {
      console.warn(message)
      if (process.platform === "darwin") execFile("/usr/bin/osascript", ["-e", "on run argv", "-e",
        'display notification (item 1 of argv) with title "OpenCode team"', "-e", "end run", message], () => {})
    })

    // 2. One local model request at a time, machine-wide.
    await ctx.session.hook("http.request", async event => {
      const host = new URL(event.request.url)
      if (!["http://127.0.0.1:11434", "http://localhost:11434"].includes(host.origin))
        throw new Error("Ollama must run on loopback")
      const signal = AbortSignal.any([event.request.signal, stop.signal, AbortSignal.timeout(600_000)])
      watch.queued(event.sessionID, true)
      const release = await acquire(lock, signal, async () => {
        const r = await fetch(new URL("/api/ps", host), { signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]), redirect: "error" })
        if (!r.ok) throw new Error("Cannot verify loaded Ollama models")
        const { models } = await r.json()
        return models.every((m: { name: string }) => sameModel(m.name, event.model.id))
      }, { sessionID: event.sessionID, model: event.model.id }).finally(() => watch.queued(event.sessionID, false))
      const headers = new AbortController()
      const timer = setTimeout(() => headers.abort(), 300_000)
      const life = AbortSignal.any([event.request.signal, stop.signal, headers.signal])
      try {
        event.request = new Request(event.request, { signal: life, redirect: "error" })
      } catch (error) {
        clearTimeout(timer)
        await release()
        throw error
      }
      const id = key(event)
      const queue = pending.get(id) ?? []
      pending.set(id, queue)
      function take() {
        clearTimeout(timer)
        life.removeEventListener("abort", cancel)
        const i = queue.indexOf(take)
        if (i >= 0) queue.splice(i, 1)
        return release
      }
      function cancel() {
        if (!queue.includes(take)) return
        take()().catch(() => console.warn("Ollama slot cleanup failed"))
      }
      queue.push(take)
      life.addEventListener("abort", cancel, { once: true })
      if (life.aborted) cancel()
    }, { providerID: "ollama" })
    await ctx.session.hook("http.response", async event => {
      const take = pending.get(key(event))?.[0]
      if (!take) throw new Error("Missing Ollama slot")
      const release = take()
      if (event.response.body) event.response = hold(event.response, release)
      else await release()
    }, { providerID: "ollama" })

    const timer = setInterval(() => watch.check(), 15000)
    void (async () => {
      while (!stop.signal.aborted) {
        try {
          for await (const event of ctx.event.subscribe({ signal: stop.signal })) watch.observe(event)
        } catch {
          if (!stop.signal.aborted) console.warn("Team watchdog: reconnecting")
        }
        watch.reset()
        if (!stop.signal.aborted) await delay(2000)
      }
    })()
    return () => {
      stop.abort()
      clearInterval(timer)
    }
  },
})
