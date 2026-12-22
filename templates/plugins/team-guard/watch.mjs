// No prompts, tool payloads or model output are persisted.
export function watchdog(directory, notify) {
  const jobs = new Map()
  const parents = new Map()
  const minute = 60_000
  function observe({ type, location, data }, now = Date.now()) {
    if (location?.directory !== directory || !data?.sessionID) return
    const id = data.sessionID
    if (type === "session.created" && data.parentID) parents.set(id, data.parentID)
    if (["session.idle", "session.deleted", "session.execution.succeeded",
         "session.execution.failed", "session.execution.interrupted"].includes(type)) {
      const parent = jobs.get(parents.get(id))
      if (jobs.delete(id) && parent) {
        parent.last = now
        parent.warned = false
        parent.stage = "specialist finished"
      }
      // A child session can be invoked again.
      if (type === "session.deleted") parents.delete(id)
      return
    }
    if (type === "session.execution.started" || (type === "session.shell.started" && !jobs.has(id))) {
      jobs.set(id, { waiting: new Set(), tools: new Map(), last: now, deadlines: new Map(), shell: type === "session.shell.started" })
    }
    const job = jobs.get(id)
    if (!job) return
    if (type === "permission.asked") job.waiting.add(data.id)
    if (type === "permission.replied") job.waiting.delete(data.requestID)
    if (type === "session.tool.input.started") job.tools.set(data.id, data.name)
    if (type === "session.tool.called") {
      if (job.tools.get(data.id) === "question") job.waiting.add(data.id)
      if (job.tools.get(data.id) === "shell" && Number.isFinite(data.input?.timeout))
        job.deadlines.set(data.id, now + data.input.timeout)
    }
    if (type === "session.tool.success" || type === "session.tool.failed") {
      job.waiting.delete(data.id)
      job.deadlines.delete(data.id)
      job.tools.delete(data.id)
    }
    if (type === "session.shell.ended" && job.shell) jobs.delete(id)
    if (/^session\.(execution|shell|step|text|reasoning|tool|compaction)\.|^permission\./.test(type)) {
      job.last = now
      job.stage = type
      job.warned = false
    }
  }
  function check(now = Date.now()) {
    const supervising = new Set([...jobs.keys()].map(id => parents.get(id)))
    for (const [id, job] of jobs) {
      if (supervising.has(id)) continue
      const idle = now - job.last
      if (idle < 2 * minute || job.waiting.size || job.warned) continue
      if ([...job.deadlines.values()].some(t => t > now)) continue
      if (idle >= 5 * minute) {
        job.warned = true
        notify(`Session …${id.slice(-6)}: ${Math.floor(idle / minute)} min without progress (${job.stage}). Check before retrying.`)
      }
    }
  }
  function queued(id, waiting) {
    const job = jobs.get(id)
    if (!job) return
    if (waiting) job.waiting.add("ollama-slot")
    else {
      job.waiting.delete("ollama-slot")
      job.last = Date.now()
    }
  }
  return { observe, check, queued, reset() { jobs.clear(); parents.clear() } }
}
