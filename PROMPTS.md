# AI Prompt & Verification Log

Use this template to document prompts used, AI-generated outputs, discovered issues, manual verification steps, fixes applied, and proving tests.

---

## Entry Template

### 1. Feature / Area
`<e.g., Access Control / Audit Hash Chain / File Upload Validation>`

### 2. Prompt Used
```text
<Paste the exact prompt you used here>
```

### 3. AI Response / Code Generated
- Summary of files or logic produced:
  - `<file path>` — `<brief description>`

### 4. Mistake or Weakness Discovered
- `<Describe any bug, edge case, security flaw, or assumption found during review>`

### 5. How I Verified the Issue
- `<Steps, curl commands, SQL checks, or test run showing the failure>`

### 6. Correction Made
- `<Exact code or schema change applied to resolve the issue>`

### 7. Test Used to Prove the Correction
- Test file & case name: `<e.g., backend/src/tests/security.test.js -> TEST 9>`
- Observed command & result:
  ```text
  <Paste actual test command output after the fix>
  ```
