import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"

function alive(pid) {
  try { process.kill(pid, 0); return true } catch (e) { return e.code === "EPERM" }
}

// One local inference at a time across all workspaces of this machine.
// The lock records its owner; a lock whose process has exited is stale and removed.
export async function acquire(path, signal, ready, owner = {}) {
  while (true) {
    signal.throwIfAborted()
    try {
      await mkdir(path, { mode: 0o700 })
      await writeFile(join(path, "owner.json"), JSON.stringify({ pid: process.pid, started: Date.now(), ...owner }))
    } catch (e) {
      if (e.code !== "EEXIST") throw e
      try {
        const info = JSON.parse(await readFile(join(path, "owner.json"), "utf8"))
        if (Number.isInteger(info.pid) && !alive(info.pid)) await rm(path, { recursive: true, force: true })
      } catch {}
      await wait(250, undefined, { signal })
      continue
    }
    let cleanup
    const release = () => (cleanup ??= rm(path, { recursive: true, force: true }))
    try {
      while (!(await ready())) await wait(2000, undefined, { signal })
      signal.throwIfAborted()
      return release
    } catch (e) {
      await release()
      throw e
    }
  }
}

// Hold the slot until the stream ends, is cancelled, errors or exceeds maxMs.
export function hold(response, release, maxMs = 15 * 60_000) {
  const reader = response.body.getReader()
  const timer = setTimeout(() => { reader.cancel("hold timeout").catch(() => {}); release() }, maxMs)
  const done = async () => { clearTimeout(timer); await release() }
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { done: end, value } = await reader.read()
        if (end) { await done(); controller.close() } else controller.enqueue(value)
      } catch (error) {
        await done()
        controller.error(error)
      }
    },
    async cancel(reason) {
      try { await reader.cancel(reason) } finally { await done() }
    },
  })
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers })
}

export const sameModel = (a, b) => a.replace(/:latest$/, "") === b.replace(/:latest$/, "")
