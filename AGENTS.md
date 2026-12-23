# Lysto project instructions

## Supabase production access

- The hosted Supabase project for this repository is `dqonlqcurvjnjgsczevu`.
- The configured Codex MCP server is `lysto-supabase`, with write-enabled feature groups for database, debugging, development, Edge Functions, branching, and Storage. Do not infer that its OAuth token is healthy merely because `codex mcp list` says `OAuth`; prove it with an actual MCP call.
- Supabase CLI authentication is persisted under the Owner account in the dedicated Windows credential target `Supabase CLI:lysto-owner`. The non-secret profile definition is `supabase/lysto-owner.profile.yaml`. Always invoke the CLI through `scripts\supabase-lysto.cmd`; it forces that profile and prevents another Supabase account from replacing Lysto's credential. Never use the default CLI profile for Lysto work. Discover every command with `scripts\supabase-lysto.cmd <command> --help` before running it. On 2026-10-14, the dedicated profile showed `dqonlqcurvjnjgsczevu` as `ACTIVE_HEALTHY`, and `db query --linked` returned `1` as database user `postgres` in database `postgres`.
- The reliable interactive production path is the Supabase dashboard in the Codex in-app browser. It is signed in to the Owner account for this organization. On 2026-10-13, SQL Editor access to `dqonlqcurvjnjgsczevu` was verified with `select 1 as ok;`, which returned `1`.
- Never launch or use the user's system browsers (Opera, Chrome, Edge, etc.) for Supabase authentication. Do not run an authentication command that automatically opens the default system browser. Use only the Codex in-app browser unless the user explicitly requests otherwise.

For any Supabase task, do not report that production access is unavailable until all of the following have been checked:

1. Look for the `lysto-supabase` MCP tools in the current session and prove access with a harmless call such as `execute_sql` running `select 1 as ok;`.
2. If MCP is unavailable or OAuth refresh fails, use the authenticated dedicated CLI immediately. Verify `supabase/.temp/project-ref` equals `dqonlqcurvjnjgsczevu`, then run the required command with `scripts\supabase-lysto.cmd ...`. Do not use raw `supabase` or the default profile, because this machine has other Supabase accounts. Do not stop and do not ask the user to configure access.
3. If a CLI operation is unavailable, use the already authenticated project in the Codex in-app browser. The dashboard SQL Editor is the required interactive fallback for SQL inspection and schema work. Other dashboard sections provide Owner access to Auth, Storage, Edge Functions, logs, settings, and advisors.
4. A linked project ref, an OAuth label, or configuration presence alone does not prove authorization. Confirm the selected transport with a harmless real operation before making changes.
5. Do not claim that access is persistent or repaired until a fresh execution has successfully queried the real project. Configuration presence, an OAuth label, or an open login page is not proof.

Credentials and API secrets are stored outside the repository. Never print them, copy them into tracked files, add them to `NEXT_PUBLIC_*` variables, or commit them. Do not duplicate the stored secret key in `.env` files merely to make an agent task easier.

For database work:

- Use MCP `execute_sql`, `scripts\supabase-lysto.cmd db query --linked`, or the authenticated dashboard SQL Editor for inspection and controlled iteration.
- Create durable schema changes through a migration created with `supabase migration new <name>`; keep the migration in `supabase/migrations/` and verify it against the linked project.
- When MCP and CLI authentication are unavailable, keep the durable SQL in the migration file, execute that reviewed SQL through the authenticated dashboard SQL Editor, and verify the resulting schema there. Do not abandon a Supabase task merely because one transport is unavailable.
- Enable and verify RLS for tables in exposed schemas, especially `public`, and create policies that match the intended access model.
- Run Supabase security and performance advisors after changes that affect schema, policies, views, functions, triggers, Auth, or Storage.
- Verify the completed change with a focused query or test. Do not claim success from configuration alone.
- Treat `DROP`, `TRUNCATE`, destructive `DELETE`/`UPDATE`, credential rotation, and production data rewrites as destructive operations: require an explicit user request, resolve the exact target first, and use a recoverable or transactional approach when possible.

The Owner dashboard session is sufficient to create, inspect, alter, and remove application tables; read and write rows; manage policies, functions, triggers, Auth, Storage, and Edge Functions; and inspect logs. It does not grant operating-system or infrastructure-root access to Supabase's managed platform.
