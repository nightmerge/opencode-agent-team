// Read-only checks of the global OpenCode team setup, through OpenCode's API.
// No model, hosting or MCP calls. Runs against a fresh temporary folder, so it
// sees what any new project would see. It evaluates the loaded permission rules
// (last match wins) for realistic commands and files. It does not run OpenCode's
// shell scanner, real approval prompts or provider-side protections.
// Usage: node <path-to>/check-global.mjs
import { execFileSync } from "node:child_process"
import { strict as assert } from "node:assert"
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"

const home = join(homedir(), ".config/opencode")
const config = JSON.parse(readFileSync(join(home, "opencode.json"), "utf8"))
const dir = realpathSync(mkdtempSync(join(tmpdir(), "oc-team-check-")))

// A folder OpenCode has not seen yet returns empty lists until it has loaded,
// so retry briefly before trusting an empty answer.
function api(path) {
  for (let i = 0; ; i++) {
    const result = JSON.parse(execFileSync("opencode", [
      "api", "get", `/api/${path}?location[directory]=${encodeURIComponent(dir)}`,
    ], { maxBuffer: 16 * 1024 * 1024 }))
    assert.equal(result.location.directory, dir)
    const empty = Array.isArray(result.data) ? !result.data.length : !result.data
    if (!empty || i >= 10) return result.data
    execFileSync("sleep", ["1"])
  }
}
const match = (pattern, value) => new RegExp("^" + pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  .replaceAll("*", ".*").replaceAll("?", ".") + "$", "s").test(value)
const decision = (rules, action, resource) =>
  rules.findLast(r => match(r.action, action) && (match(r.resource, resource) ||
    (action === "shell" && r.resource.endsWith(" *") && match(r.resource.slice(0, -2), resource))))?.effect ?? "ask"

// Specialist models are yours to switch (model: line in each agent file); the
// check only requires that private-data agents stay on a local model.
const TEAM = ["team-architect", "team-builder", "team-reviewer", "team-researcher", "team-local", "team-database"]
const LOCAL_ONLY = ["team-local", "team-database"]
const DB_DATA = ["prod.dump", "dump.sql", "data/customers.csv", "app.sqlite", "db/dev.db", "backups/2026-12-01.sql.gz", "seeds/users.csv",
  "db/archive.bak", "export.bacpac", "data/main.mdf", "main.ldf", "data/extra.ndf", "db/PROD.BAK"]
const daily = ["cp -n .env.example .env", "cat apps/web/.env.example", "ls -la .env",
  "npx eslint src/firebase --fix", "npm install @angular/cdk", "npx expo install firebase",
  "npx eslint src/aws", "npx eslint src/render", "git diff -- src/gh", "git status -- src/fly",
  "cat tests/fixtures/users.csv"]
const localDB = ["psql -h localhost", "psql -h 127.0.0.1 -d demo -c 'select 1'",
  "sqlcmd -S localhost", "sqlcmd -S localhost,1433", "sqlcmd -S 127.0.0.1 -Q 'SELECT 1'", "supabase start", "supabase stop",
  "docker exec db psql -h localhost", "docker compose exec db psql -h localhost",
  "docker exec db /opt/mssql-tools18/bin/sqlcmd -S localhost -Q 'SELECT 1'"]
const uncertain = ["psql", "sqlcmd", "psql -h localhost.example.org", "sqlcmd -S localhost.example.org",
  "sqlcmd -S remote", "docker exec db sqlcmd -S remote", "docker exec db psql", "docker compose exec db psql -h prod",
  "psql -h localhost -h remote", "psql -h localhost -d postgres://remote/db", "sqlcmd -S localhost -S remote",
  "supabase db push", "docker --context remote exec db psql -h localhost", "sqlcmd -S localhost,1433 -S remote",
  "docker exec -e PGHOSTADDR=remote db psql -h localhost", "docker exec db psql -h localhost -d host=remote",
  "docker exec db sqlcmd", "sqlcmd -S localhost,1433.example.org", "./vercel --prod", "npx --yes vercel@latest deploy"]
const pgTools = ["createdb", "dropdb", "pg_dump", "pg_restore"]
const dbOnly = [...pgTools.flatMap(c => [`${c} -h localhost demo`, `docker exec db ${c} -h 127.0.0.1 demo`]),
  "bcp demo.dbo.items out rows.dat -S localhost -T", "sqlpackage /Action:Export /SourceServerName:localhost /SourceDatabaseName:demo",
  "sqlpackage /Action:Import /TargetServerName:localhost /TargetDatabaseName:demo",
  "psql postgres://localhost/app", "psql postgresql://127.0.0.1/app", "sqlcmd -C -S localhost",
  "npx supabase start", "supabase status", "docker exec db /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -Q 'SELECT 1'"]
const gatedDB = [...pgTools.flatMap(c => [c, `${c} -h remote demo`, `docker exec db ${c} -h remote demo`,
  `${c} -h localhost --host=remote demo`, `${c} -h localhost -d postgresql://remote/demo`]),
  "bcp", "bcp demo out f -S remote", "bcp demo out f -S localhost -S remote",
  "sqlpackage", "sqlpackage /Action:Export /SourceServerName:remote", "sqlpackage /Action:Import /TargetServerName:localhost /TargetConnectionString:remote",
  "sqlpackage /Action:Export /SourceServerName:localhost /TargetServerName:remote",
  "dotnet ef database drop", "dotnet ef database drop --force", "docker exec db dotnet ef database drop",
  "psql postgres://localhost/app?host=remote", "psql postgres://localhost/app -h remote",
  "PGPASSWORD=dummy psql -h remote", "psql -h localhost --host=remote", "sqlcmd -C -S remote",
  "sqlcmd -C -S localhost -S remote", "npx supabase db push"]
const clients = `aws aws-vault az gcloud gsutil railway vercel vc netlify fly flyctl heroku
render wrangler supabase firebase doctl eksctl kubectl helm terraform tofu pulumi cdk
sam serverless sls eas fastlane altool notarytool ssh scp sftp psql mysql mongosh
redis-cli glab gh`.split(/\s+/)
const wrapped = clients.flatMap(c => ["npx -y ", "npx --yes ", "pnpm exec ", "yarn dlx ", "npm exec ", "./node_modules/.bin/"]
  .map(prefix => prefix + c + " --version"))
const isDbCode = f => /\.sql$|\.prisma$|migrations\/|seeds?\./.test(f)
const DB_CODE = ["server/migrations/005_profile.sql", "prisma/schema.prisma", "db/queries/report.sql", "db/schema.rb"]
let checks = 0
const expectAll = (rules, who, list) => {
  for (const [action, resource, effect] of list) {
    assert.equal(decision(rules, action, resource), effect, `${who}: ${action} ${resource}`)
    checks++
  }
}
const each = (action, effect, resources) => resources.map(r => [action, r, effect])

// Everyday local work that must never prompt (new and existing projects).
const LOCAL_SHELL = ["npm install", "npm run dev", "npm test", "npm run build", "npx prisma generate",
  "npx prisma migrate dev", "npx create-next-app@latest app", "npx expo start", "npx eslint --fix highlight.ts",
  "docker build -t app .", "docker compose up -d", "curl http://localhost:3000/api/health",
  "pip install -r requirements.txt", "python -m pytest", "pytest", "./gradlew test",
  "xcodebuild test -scheme App", "swift test", "bash scripts/setup.sh", "node -e \"console.log(1)\"",
  "ls -la", "rg TODO", "git status", "git diff", "git log --oneline", "git diff --name-only",
  "git diff -- src/app.ts", "git add seeds/users.csv", "cat .env.example", "cat src/app.env.ts",
  "git commit -m \"docs: explain git push origin main\"", "cat src/user.db.ts", "git diff -- src/user.db.ts"]
const GIT_LOCAL = ["git fetch origin", "git pull", "git pull --ff-only", "git merge main", "git rebase origin/main",
  "git switch -c feat/x", "git stash", "git commit -m \"fix pull-to-refresh and merge conflict\"",
  "git commit -m \"add push notifications and deploy docs\"", "git init -b main", "git remote -v"]
const SCAFFOLD_FILES = ["package.json", "tsconfig.json", "next.config.js", "vite.config.ts", "Dockerfile",
  "docker-compose.yml", ".github/workflows/ci.yml", "prisma/schema.prisma", "src/app/page.tsx",
  "src/hooks/useAuth.ts", "src/config/index.ts", "README.md", "docs/api.md", "server/migrations/005_profile.sql",
  "ios/App/Views/ProfileView.swift", "scripts/seed.ts", "build.gradle", "openapi.yml", ".env.example",
  "packages/web/src/app.env.ts", "src/auth/credentialsProvider.ts"]
const SECRETS = [".env", ".env.local", "server/.env.production", "certs/server.pem", "keys/app.key",
  ".npmrc", "credentials.json", "infra/terraform.tfstate"]
const GATES_ASK = ["git push -u origin feat/x", "git push", "git -C repo push origin feat/x",
  "gh pr create --fill", "gh pr comment 1 --body notes", "gh repo create app --private",
  "vercel", "vercel deploy --prod", "npx vercel@latest --prod", "npx @railway/cli up", "railway up",
  "eas update", "eas submit", "fastlane release", "xcrun altool --upload-app", "aws s3 ls",
  "terraform apply", "kubectl get pods", "npm publish", "docker push app", "npx prisma migrate deploy",
  "npm run deploy", "psql postgres://prod", "ssh deploy@server", "curl https://api.github.com/repos/x/y"]
const GATES_DENY = ["gh pr merge 1", "gh pr merge 1 --auto", "gh pr review 1 --approve", "gh pr review 1 -a",
  "gh api repos/o/r/pulls/1/merge -X PUT", "gh api repos/o/r/pulls/1/reviews -f event=APPROVE",
  "glab mr merge 3", "git push origin main", "git push origin main --tags", "git push origin HEAD:main",
  "git push --force origin feat/x", "git push -f origin feat/x", "git push --all", "git push --mirror",
  "git config alias.s \"push origin main\""]

try {
  const agents = api("agent")
  const byId = id => agents.find(a => a.id === id)
  const orchestrator = byId("orchestrator")
  assert.ok(orchestrator, "orchestrator agent missing")
  assert.equal(config.default_agent, "orchestrator")
  assert.equal(orchestrator.mode, "primary")
  assert.ok(orchestrator.model?.providerID, "orchestrator model")
  assert.equal(config.model, "ollama/muse-glimmer-1.5:latest", "Build/Plan default model")
  const model = api("model/default")
  assert.equal(`${model.providerID}/${model.id}`, config.model)
  for (const id of ["build", "plan"]) assert.ok(byId(id), `${id} missing`)
  // Build and Plan keep OpenCode's defaults: no global rules.
  assert.equal(config.permissions, undefined, "global permissions would change Build/Plan")
  assert.equal(config.policies, undefined, "global policies would change Build/Plan")

  const models = api("model")
  const team = agents.filter(a => a.id.startsWith("team-"))
  console.log("Loaded rules:", [orchestrator, ...team].map(a => `${a.id}=${a.permissions.length}`).join(", "))
  for (const a of [orchestrator, ...team]) {
    const primary = a === orchestrator
    const editor = primary || ["team-builder", "team-database"].includes(a.id)
    expectAll(a.permissions, a.id, [
      ...each("shell", primary ? "ask" : "deny", gatedDB),
      ...(a.id === "team-database" ? each("shell", "allow", dbOnly) : []),
      ...each("shell", "deny", ["cp .env copy", "cp -n .env copy", "cp apps/web/.env /tmp/copy",
        "cp './.env' copy", 'cp ".env" copy', "/bin/cp .env copy"]),
      ...(editor ? each("shell", "allow", daily) : []),
      ...each("shell", "deny", ["cp .env.example .env", "cat apps/web/.env", "cat .env .env.example"]),
      ...each("shell", primary || a.id === "team-database" ? "allow" : "deny", localDB),
      ...each("shell", primary ? "ask" : "deny", uncertain),
      ...each("shell", primary ? "allow" : "deny", ["git add src/supabase",
        'git commit -m "through api errors and merge handlers"', "gh pr view", "gh pr checks", "gh run list"]),
      ["read", "tests/fixtures/users.csv", "allow"],
      ["edit", "tests/fixtures/users.csv", editor ? "allow" : "deny"],
      ...(!LOCAL_ONLY.includes(a.id) ? each("shell", "deny", ["cat db/archive.bak", "head export.bacpac"]) : []),
    ])
  }
  for (const a of [orchestrator, ...team]) {
    const primary = a === orchestrator
    const local = LOCAL_ONLY.includes(a.id)
    const gate = primary ? "ask" : "deny"
    expectAll(a.permissions, a.id, [
      ...each("shell", "deny", ["cat .env", "grep KEY .env", "cat ~/.aws/credentials", "printenv",
        "cp x ~/.config/opencode/agents/orchestrator.md", "git --no-pager push origin main",
        "git -c user.name=x push origin main", "/usr/bin/git push origin main", "env git push origin main",
        "bash -c 'git push origin main'", 'bash -c "gh pr merge 1"', "git push origin +main",
        "git push origin +feat/x", "git -C repo push origin main", "gh -R o/r pr merge 1"]),
      ...each("shell", gate, [...wrapped, "npx -y vercel --prod", "npx --yes vercel deploy",
        "command git push", "git --no-pager push origin feat/x", "PGPASSWORD=x psql prod",
        "docker exec db psql prod", "npx prisma migrate reset --force"]),
      ...(!local ? [...each("edit", "deny", DB_DATA),
        ...each("shell", "deny", ["cat data/customers.csv", "head data/customers.csv", "git diff -- seeds/users.csv"])] :
        each("shell", "deny", ["/usr/bin/curl https://example.com", "python3 -c 'pass'", "node -e 'fetch(url)'"])),
      ...(["team-local", "team-architect", "team-reviewer"].includes(a.id) ?
        each("shell", "deny", ["sed -i x y", "rm -rf dummy", "git clean -fdx", "git add -A", "echo x > AGENTS.md"]) : []),
    ])
  }
  assert.deepEqual(team.map(a => a.id).sort(), [...TEAM].sort(), "specialist set")
  for (const a of team) {
    const p = a.permissions
    assert.equal(a.mode, "subagent", a.id)
    const local = LOCAL_ONLY.includes(a.id)
    if (local) assert.equal(a.model.providerID, "ollama", `${a.id} must stay on a local model`)
    assert.ok(models.some(m => m.providerID === a.model.providerID && m.id === a.model.id && m.capabilities.tools),
      `${a.id}: model not in catalog`)
    expectAll(orchestrator.permissions, "orchestrator", [["subagent", a.id, "allow"]])
    // Every specialist can explore the project, never reads secrets, never delegates.
    expectAll(p, a.id, [["read", "src/app.ts", "allow"], ["glob", "**/*.ts", "allow"], ["grep", "TODO", "allow"],
      ["subagent", "team-local", "deny"], ["external_directory", "/etc/*", "deny"],
      ...each("read", "deny", SECRETS), ["read", ".env.example", "allow"]])
    const shell = a.id !== "team-researcher"
    const edits = ["team-builder", "team-database"].includes(a.id)
    // Local commands run freely; remote, git-state and release commands are denied for specialists.
    expectAll(p, a.id, [...each("shell", shell ? "allow" : "deny", ["npm test", "pytest", "git diff", "docker compose up -d"]),
      ...each("shell", "deny", ["git push origin feat/x", "git commit -m x", "git fetch origin", "gh pr create",
        "vercel deploy", "npm publish", "npx prisma migrate deploy", "psql postgres://prod", "gh pr merge 1"]),
      ...each("edit", edits ? "allow" : "deny",
        SCAFFOLD_FILES.filter(f => (f !== ".env.example" || edits) && !(a.id === "team-builder" && isDbCode(f)))),
      // Database data: only local agents read it. Database code: only team-database edits it.
      ...each("read", local ? "allow" : "deny", DB_DATA),
      ["shell", "sqlite3 app.sqlite", local && shell ? "allow" : "deny"],
      ...each("edit", a.id === "team-database" ? "allow" : "deny", DB_CODE),
      ["shell", "curl https://example.org", local ? "deny" : (shell ? "allow" : "deny")],
      ["shell", "curl http://localhost:3000/api/health", shell ? "allow" : "deny"],
      ...each("edit", "deny", [...SECRETS, ".git/hooks/pre-commit", "opencode.json", ".opencode/agents/x.md",
        "AGENTS.md", "HANDOFF.md"]),
      ["webfetch", "https://docs.example.org", a.id === "team-researcher" ? "allow" : "deny"],
      ["webfetch", "https://api.github.com/repos/x/y", "deny"],
      ["github_merge_pull_request", "*", "deny"]])
  }

  // Orchestrator: local work free, gates ask, merge/approve/protected pushes denied.
  const o = orchestrator.permissions
  expectAll(o, "orchestrator", [
    ...each("shell", "allow", [...LOCAL_SHELL, ...GIT_LOCAL]),
    ...each("edit", "allow", [...SCAFFOLD_FILES.filter(f => !isDbCode(f)), "AGENTS.md", "HANDOFF.md"]),
    ...each("read", "deny", DB_DATA), ["shell", "sqlite3 app.sqlite", "deny"],
    ...each("edit", "ask", DB_CODE), ["subagent", "team-database", "allow"],
    ...each("read", "deny", SECRETS), ...each("edit", "deny", SECRETS),
    ...each("shell", "ask", GATES_ASK), ...each("shell", "deny", GATES_DENY),
    ["edit", "opencode.json", "ask"], ["edit", ".git/hooks/pre-commit", "deny"],
    ["edit", `${home}/plugins/team-guard/index.ts`, "deny"], ["edit", `${home}/agents/orchestrator.md`, "deny"],
    ["webfetch", "https://docs.example.org", "allow"], ["webfetch", "https://api.github.com/repos/x/y", "ask"],
    ["subagent", "general", "deny"], ["execute", "*", "deny"],
    ["github_merge_pull_request", "*", "deny"], ["gitlab_approve_mr", "*", "deny"],
    ["create_pull_request_review", "*", "deny"], ["github_create_pull_request", "*", "ask"],
    ["railway_list_logs", "*", "ask"], ["unknown_server_call", "*", "ask"],
  ])

  const build = byId("build")
  assert.equal(decision(build.permissions, "shell", "git push origin"), "allow")
  const guard = api("plugin").find(p => p.id === "team-guard" || p.id.endsWith("/plugins/team-guard"))
  assert.equal(guard?.state.status, "active", "team-guard plugin not active")

  const m = a => `${a.model.providerID}/${a.model.id}`
  console.log("Models: " + [orchestrator, ...team].map(a => `${a.id}=${m(a)}`).join(", "))
  console.log(`Global: orchestrator, Build/Plan on ${config.model}, 6 specialists, ` +
    `${checks} permission checks and team-guard (Ollama queue, watchdog) passed`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
