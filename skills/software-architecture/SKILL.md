---
name: software-architecture
description: Use for system design, feature planning or review involving component boundaries, ownership of state, integration contracts, reliability or significant dependencies. Skip isolated fixes and routine implementation details.
---

# Choose the simplest design that meets the constraints

- Start with the user's goal and the constraints you can verify. Trace one
  request through the existing system before proposing a change.
- Give each responsibility a clear owner. Make it clear who can change
  data, where rules are enforced and what callers can rely on.
- Extend what works. Add a service, dependency or abstraction only when
  you can explain the problem it solves today.
- Walk through the costliest likely failure. Consider concurrent changes,
  retries and recovery. Check that a repeated request is safe.
- Prefer a small, testable, reversible step. Explain important trade-offs
  in plain language and what evidence would change the decision.
