---
name: clean-code
description: Use when implementing, refactoring or reviewing application logic, especially confusing branches, validation, error handling or code another developer must maintain. Skip purely visual and mechanical edits.
---

# Make the next change easy to understand

- Write for the next person who will change this code. Follow the project's
  language and conventions. Name things in the words people use for the work.
- Keep the main path easy to read. Make failures and side effects explicit.
  Include units where mistakes are costly, such as `retryDelaySeconds`.
- Give each part a clear purpose. Add a layer only when it makes a real
  change easier to understand or test. Explain surprising decisions briefly.
- Preserve existing behaviour outside the request. Check the usual case and
  the boundary most likely to break.
- In review, explain the consequence of a problem and the smallest useful fix.
