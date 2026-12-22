import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, rmdir } from "node:fs/promises"
import { tmpdir } from "node:os"
import { fileURLToPath } from "node:url"
import { join } from "node:path"

// Test the shipped plugin without installing it.
const plugin = fileURLToPath(new URL("../templates/plugins/team-guard/", import.meta.url))
const { watchdog } = await import(join(plugin, "watch.mjs"))
const { acquire, hold, sameModel } = await import(join(plugin, "queue.mjs"))

test("only stalled children alert; parent timer restarts after the last child", () => {
  const alerts = []
  const watch = watchdog("test-project", msg => alerts.push(msg))
  const emit = (sessionID, type, time, parentID) => watch.observe({
    location: { directory: "test-project" }, type: `session.${type}`, data: { sessionID, parentID },
  }, time)
  emit("parent", "execution.started", 0)
  for (const id of ["slow", "active"]) {
    emit(id, "created", 0, "parent")
    emit(id, "execution.started", 0)
  }
  emit("active", "text.delta", 299000)
  watch.check(300000)
  assert.deepEqual(alerts.map(a => a.includes("slow:")), [true])
  emit("slow", "execution.interrupted", 301000)
  watch.queued("active", true)
  watch.check(650000)
  emit("active", "execution.succeeded", 651000)
  watch.check(950000)
  assert.equal(alerts.length, 1)
  watch.check(951000)
  assert.match(alerts[1], /parent:/)
})

test("idle alert once; suppress approvals, question tools, shell timeouts and queued sessions", () => {
  const alerts = []
  const watch = watchdog("test-project", msg => alerts.push(msg))
  const emit = (sessionID, type, data = {}) => watch.observe({
    type, location: { directory: "test-project" }, data: { sessionID, id: "one", ...data },
  }, 0)
  for (const id of ["hung", "queued", "ask", "human", "build", "done"]) emit(id, "session.execution.started")
  watch.queued("queued", true)
  emit("ask", "permission.asked")
  emit("human", "session.tool.input.started", { name: "question" })
  emit("human", "session.tool.called")
  for (const id of ["one", "two"]) {
    emit("build", "session.tool.input.started", { name: "shell", id })
    emit("build", "session.tool.called", { id, input: { timeout: 600_000 } })
  }
  emit("build", "session.tool.success")
  emit("done", "session.idle")
  watch.check(120_000)
  assert.equal(alerts.length, 0)
  watch.check(300_000)
  watch.check(315_000)
  assert.equal(alerts.length, 1)
  assert.match(alerts[0], /hung: 5 min/)
  watch.reset()
  watch.check(700_000)
  assert.equal(alerts.length, 1)
})

test("concurrent local requests hold the slot until end of stream; aborted waits do not own it", async () => {
  const base = await mkdtemp(join(tmpdir(), "test-slot-"))
  const path = join(base, "slot")
  const signal = AbortSignal.timeout(3000)
  const release = await acquire(path, signal, () => true)
  const abort = new AbortController()
  const cancelled = acquire(path, abort.signal, () => true)
  abort.abort()
  await assert.rejects(cancelled, { name: "AbortError" })
  let controller
  const response = hold(new Response(new ReadableStream({ start(c) { controller = c } })), release)
  const next = acquire(path, signal, () => true)
  const reader = response.body.getReader()
  controller.enqueue(new Uint8Array([42]))
  assert.equal((await reader.read()).value[0], 42)
  await assert.rejects(acquire(path, AbortSignal.timeout(30), () => true),
    err => (err.cause ?? err).name === "TimeoutError")
  controller.close()
  assert.equal((await reader.read()).done, true)
  const finish = await next
  await release()
  await finish()
  await assert.rejects(acquire(path, signal, () => { throw Error("offline") }), /offline/)
  await rmdir(base)
})

test("model names match with or without :latest", () => {
  assert.ok(sameModel("muse-glimmer-1.5:latest", "muse-glimmer-1.5"))
  assert.ok(!sameModel("qwen4:35b-a3b", "qwen3.8:27b"))
})
