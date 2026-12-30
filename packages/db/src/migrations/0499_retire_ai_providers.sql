-- paperclip:migration-compat requires_staging: Rewrites agents of removed AI providers to opencode_local and pauses them; the previous release would read the new adapter type and dropped provider settings.
-- Custom SQL migration: OpenAI Compatible (opencode_local) is the only AI provider.
-- Agents of removed providers keep their identity and task history, lose provider
-- settings and wait, paused, until someone picks an endpoint and model.
UPDATE "agents" SET
  "metadata" = coalesce("metadata", '{}'::jsonb) || jsonb_build_object('retiredAdapterType', "adapter_type"),
  "adapter_type" = 'opencode_local',
  "adapter_config" = coalesce((
      SELECT jsonb_object_agg(entry.key, entry.value)
      FROM jsonb_each("agents"."adapter_config") AS entry
      WHERE entry.key IN ('cwd', 'instructionsFilePath', 'instructionsRootPath', 'instructionsEntryFile',
        'instructionsBundleMode', 'agentsMdPath', 'promptTemplate', 'bootstrapPromptTemplate', 'bootstrapPrompt',
        'paperclipSkillSync', 'timeoutSec', 'graceSec', 'workspaceStrategy', 'workspaceRuntime')
    ), '{}'::jsonb)
    || CASE WHEN jsonb_typeof("adapter_config" -> 'env') = 'object' THEN jsonb_build_object('env',
         ("adapter_config" -> 'env') - ARRAY['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL',
           'CLAUDE_CODE_OAUTH_TOKEN', 'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'CODEX_HOME', 'GEMINI_API_KEY',
           'GOOGLE_API_KEY', 'XAI_API_KEY', 'CURSOR_API_KEY', 'KIMI_API_KEY', 'OPENROUTER_API_KEY'])
       ELSE '{}'::jsonb END,
  "runtime_config" = "runtime_config" - ARRAY['aiConnection', 'modelProfiles'],
  "lifecycle_holds" = CASE WHEN "lifecycle_state" IN ('ready', 'paused', 'pausing', 'resuming') AND NOT "lifecycle_holds" ? 'system'
    THEN "lifecycle_holds" || '["system"]'::jsonb ELSE "lifecycle_holds" END,
  "lifecycle_state" = CASE WHEN "lifecycle_state" IN ('ready', 'pausing', 'resuming') THEN 'paused' ELSE "lifecycle_state" END,
  "status" = CASE WHEN "lifecycle_state" IN ('ready', 'paused', 'pausing', 'resuming') THEN 'paused' ELSE "status" END,
  "pause_reason" = CASE WHEN "lifecycle_state" IN ('ready', 'paused', 'pausing', 'resuming')
    THEN coalesce("lifecycle_holds" ->> 0, 'system') ELSE "pause_reason" END,
  "paused_at" = CASE WHEN "lifecycle_state" IN ('ready', 'paused', 'pausing', 'resuming') THEN coalesce("paused_at", now()) ELSE "paused_at" END,
  "updated_at" = now()
WHERE "adapter_type" IN ('acpx_local', 'claude_local', 'codex_local', 'cursor', 'cursor_cloud', 'gemini_local',
  'grok_local', 'hermes_gateway', 'hermes_local', 'kimi_local', 'openclaw_gateway', 'paperclip_runner', 'pi_local');--> statement-breakpoint
UPDATE "agent_runtime_state" SET "session_id" = NULL, "adapter_type" = 'opencode_local', "updated_at" = now()
FROM "agents"
WHERE "agents"."id" = "agent_runtime_state"."agent_id" AND "agents"."metadata" ? 'retiredAdapterType'
  AND "agent_runtime_state"."adapter_type" <> 'opencode_local';
