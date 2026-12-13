-- A shortlist belongs to the space. Each venue has its own row so that
-- concurrent edits to different venues keep both changes.
SET LOCAL lock_timeout = '5s';

CREATE TABLE workspace_venue_bookmarks (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  venue_id text COLLATE "C" NOT NULL
    CHECK (length(venue_id) <= 64 AND venue_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  PRIMARY KEY (workspace_id, venue_id)
);

CREATE FUNCTION chronelle_workspace_venue_bookmarks(workspace_id uuid, user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
#variable_conflict use_variable
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM workspace_members m
    WHERE m.workspace_id = workspace_id AND m.user_id = user_id
  ) THEN
    RAISE EXCEPTION 'The workspace is unavailable.' USING ERRCODE = 'PT403';
  END IF;
  RETURN jsonb_build_object('ids', ARRAY(
    SELECT b.venue_id FROM workspace_venue_bookmarks b
    WHERE b.workspace_id = workspace_id ORDER BY b.venue_id
  ));
END
$$;

CREATE FUNCTION chronelle_workspace_venue_bookmark_set(
  workspace_id uuid, user_id uuid, request_id uuid, venue_id text, saved boolean
)
RETURNS jsonb LANGUAGE plpgsql VOLATILE AS $$
#variable_conflict use_variable
DECLARE
  caller_role text;
BEGIN
  caller_role := chronelle_workspace_member_lock(workspace_id, user_id);
  IF caller_role IS NULL OR caller_role NOT IN ('owner', 'editor') THEN
    RAISE EXCEPTION 'The workspace is unavailable.' USING ERRCODE = 'PT403';
  END IF;
  IF saved IS NULL OR venue_id IS NULL OR length(venue_id) > 64
    OR venue_id COLLATE "C" !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RAISE EXCEPTION 'Invalid venue bookmark.' USING ERRCODE = 'PT422';
  END IF;

  IF saved THEN
    INSERT INTO workspace_venue_bookmarks (workspace_id, venue_id)
    VALUES (workspace_id, venue_id) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM workspace_venue_bookmarks b
    WHERE b.workspace_id = workspace_id AND b.venue_id = venue_id;
  END IF;
  IF FOUND THEN
    INSERT INTO audit_events (id, workspace_id, actor_type, actor_id, action, resource_id, request_id, metadata)
    VALUES (chronelle_uuidv7(), workspace_id, 'user', user_id,
            CASE WHEN saved THEN 'workspace.venue_saved' ELSE 'workspace.venue_removed' END,
            NULL, request_id, jsonb_build_object('venueId', venue_id));
  END IF;
  RETURN chronelle_workspace_venue_bookmarks(workspace_id, user_id);
END
$$;

REVOKE ALL ON TABLE workspace_venue_bookmarks FROM PUBLIC;
REVOKE ALL ON FUNCTION chronelle_workspace_venue_bookmarks(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION chronelle_workspace_venue_bookmark_set(uuid, uuid, uuid, text, boolean) FROM PUBLIC;

DO $$
DECLARE
  client_role text;
BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE workspace_venue_bookmarks FROM %I', client_role);
    EXECUTE format('REVOKE ALL ON FUNCTION chronelle_workspace_venue_bookmarks(uuid, uuid) FROM %I', client_role);
    EXECUTE format('REVOKE ALL ON FUNCTION chronelle_workspace_venue_bookmark_set(uuid, uuid, uuid, text, boolean) FROM %I', client_role);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT SELECT, INSERT, DELETE ON TABLE workspace_venue_bookmarks TO service_role;
    GRANT EXECUTE ON FUNCTION chronelle_workspace_venue_bookmarks(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION chronelle_workspace_venue_bookmark_set(uuid, uuid, uuid, text, boolean) TO service_role;
  END IF;
END
$$;
