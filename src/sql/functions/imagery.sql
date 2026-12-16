-- NAMESPACE: imagery
-- REQUIRES: clear, member, project

--
--  IMAGERY FUNCTIONS
--

-- Return type for all imagery
DROP TYPE IF EXISTS imagery_return CASCADE;
CREATE TYPE imagery_return AS (
    imagery_id        integer,
    institution_id    integer,
    visibility        visibility_type,
    title             text,
    attribution       text,
    extent            jsonb,
    is_proxied        boolean,
    source_config     jsonb
);

-- Returns a single imagery by ID
CREATE OR REPLACE FUNCTION select_imagery_by_id(_imagery_id integer)
 RETURNS setOf imagery_return AS $$

    SELECT imagery_uid,
        institution_rid,
        visibility,
        title,
        attribution,
        extent,
        is_proxied,
        source_config
    FROM imagery
    WHERE imagery_uid = _imagery_id

$$ LANGUAGE SQL;

-- Returns first public imagery
CREATE OR REPLACE FUNCTION select_first_public_imagery()
 RETURNS integer AS $$

    SELECT imagery_uid
    FROM imagery
    WHERE visibility = 'public'
        AND archived = FALSE
    ORDER BY imagery_uid
    LIMIT 1

$$ LANGUAGE SQL;

CREATE OR REPLACE FUNCTION select_project_copy_imagery(_project_id integer)
 RETURNS integer AS $$

    SELECT i.imagery_uid
    FROM imagery i
    LEFT JOIN projects p
        ON p.project_uid = _project_id
    LEFT JOIN project_imagery pi
        ON pi.project_rid = p.project_uid
        AND pi.imagery_rid = i.imagery_uid
    WHERE i.visibility = 'platform'
        AND i.archived = FALSE
    ORDER BY (i.imagery_uid = p.imagery_rid) IS TRUE DESC,
        (pi.imagery_rid IS NOT NULL) DESC,
        i.imagery_uid
    LIMIT 1

$$ LANGUAGE SQL;

CREATE OR REPLACE FUNCTION update_project_basemap(_project_id integer, _imagery_id integer)
 RETURNS void AS $$

    UPDATE projects
    SET imagery_rid = _imagery_id
    WHERE project_uid = _project_id

$$ LANGUAGE SQL;

-- Returns first public OSM imagery
CREATE OR REPLACE FUNCTION select_public_osm()
 RETURNS integer AS $$

    SELECT imagery_uid
    FROM imagery
    WHERE source_config->>'type' = 'OSM'
        AND archived = FALSE
        AND visibility = 'public'
    ORDER BY imagery_uid
    LIMIT 1

$$ LANGUAGE SQL;

-- Check if imagery title already exists
CREATE OR REPLACE FUNCTION imagery_name_taken(_institution_rid integer, _title text, _imagery_id integer)
 RETURNS boolean AS $$

    SELECT EXISTS(
        SELECT 1
        FROM imagery
        WHERE institution_rid = _institution_rid
            AND title = _title
            AND imagery_uid <> _imagery_id
    )

$$ LANGUAGE SQL;

-- Adds institution imagery
CREATE OR REPLACE FUNCTION add_institution_imagery(
    _institution_id    integer,
    _visibility        text,
    _title             text,
    _attribution       text,
    _extent            jsonb,
    _is_proxied        boolean,
    _source_config     jsonb
 ) RETURNS integer AS $$

    INSERT INTO imagery
        (institution_rid, visibility, title, attribution, extent, is_proxied, source_config)
    VALUES
        (_institution_id, _visibility::visibility_type, _title, _attribution, _extent, _is_proxied, _source_config)
    RETURNING imagery_uid

$$ LANGUAGE SQL;

-- Updates institution imagery
CREATE OR REPLACE FUNCTION update_institution_imagery(
    _imagery_id       integer,
    _title            text,
    _attribution      text,
    _is_proxied       boolean,
    _source_config    jsonb,
    _institution_id   integer
 ) RETURNS integer AS $$

    UPDATE imagery
    SET title = _title,
        attribution = _attribution,
        is_proxied = _is_proxied,
        source_config = _source_config
    WHERE imagery_uid = _imagery_id
    AND institution_rid = _institution_id
    RETURNING imagery_uid

$$ LANGUAGE SQL;

-- Updates institution imagery visibility (this is only for the super user)
CREATE OR REPLACE FUNCTION update_imagery_visibility(
    _imagery_id        integer,
    _visibility        text,
    _institution_id    integer
 ) RETURNS void AS $$

    UPDATE imagery
    SET visibility = _visibility::visibility_type
    WHERE imagery_uid = _imagery_id;

    UPDATE projects
    SET imagery_rid = (SELECT select_first_public_imagery())
    WHERE imagery_rid = _imagery_id
        AND institution_rid <> _institution_id;

    DELETE FROM project_imagery
    WHERE imagery_rid = _imagery_id
        AND project_rid IN (SELECT project_uid FROM projects WHERE institution_rid <> _institution_id);

$$ LANGUAGE SQL;

-- Delete single imagery by id
CREATE OR REPLACE FUNCTION archive_imagery(_imagery_id integer)
 RETURNS void AS $$

    UPDATE imagery
    SET archived = true
    WHERE imagery_uid = _imagery_id;

    UPDATE projects
    SET imagery_rid = (SELECT select_first_public_imagery())
    WHERE imagery_rid = _imagery_id;

    UPDATE project_widgets
    SET widget = jsonb_set(widget, '{"basemapId"}', to_jsonb((SELECT select_public_osm())))
    WHERE (widget->>'basemapId')::integer = _imagery_id;

    DELETE FROM project_imagery
    WHERE imagery_rid = _imagery_id;

$$ LANGUAGE SQL;

-- FIXME, source config wont need to be stripped if the function is updated
-- Returns all rows in imagery for which visibility = "public"
CREATE OR REPLACE FUNCTION select_public_imagery()
 RETURNS setOf imagery_return AS $$

    SELECT imagery_uid,
        institution_rid,
        visibility,
        title,
        attribution,
        extent,
        is_proxied,
        source_config
    FROM imagery
    WHERE imagery.archived = FALSE
    AND imagery.visibility='platform' ORDER BY imagery_uid ASC

$$ LANGUAGE SQL;

-- Returns all rows in imagery associated with institution_rid
CREATE OR REPLACE FUNCTION select_imagery_by_institution(
  _institution_id integer,
  _user_id integer
)
RETURNS TABLE (
    imagery_id        integer,
    institution_id    integer,
    visibility        visibility_type,
    title             text,
    attribution       text,
    extent            jsonb,
    is_proxied        boolean,
    source_config     jsonb,
    created_date      text

)  AS $$
  SELECT imagery_uid,
         institution_rid,
         visibility,
         title,
         attribution,
         extent,
         is_proxied,
         source_config,
         TO_CHAR(created_date, 'YYYY-MM-DD') AS created_date
  FROM imagery
  WHERE archived = FALSE
    AND (
      visibility = 'platform'
      OR (
        institution_rid = _institution_id
        AND (
          visibility <> 'private'
          OR is_institution_member(_user_id, _institution_id)
        )
      )
    )
  ORDER BY imagery_uid;
$$ LANGUAGE SQL;

-- Returns all rows in imagery associated with institution_rid
CREATE OR REPLACE FUNCTION select_imagery_by_project(
  _project_id INTEGER,
  _user_id    INTEGER,
  _token_key  TEXT
)
RETURNS SETOF imagery_return AS $$
  WITH project_info AS (
    SELECT
      project_uid,
      institution_rid,
      imagery_rid AS basemap_imagery_id
    FROM projects
    WHERE project_uid = _project_id
  )

  SELECT DISTINCT
    i.imagery_uid,
    i.institution_rid,
    i.visibility,
    i.title,
    i.attribution,
    i.extent,
    i.is_proxied,
    i.source_config
  FROM project_info proj
  LEFT JOIN project_imagery pi
    ON pi.project_rid = proj.project_uid
  INNER JOIN imagery i
    ON i.imagery_uid = pi.imagery_rid
    OR i.imagery_uid = proj.basemap_imagery_id
  WHERE i.archived = FALSE
    AND (
      i.visibility IN ('public', 'platform')
      OR is_institution_member(_user_id, i.institution_rid)
    )
  ORDER BY i.imagery_uid
$$ LANGUAGE SQL;

--
--  PROJECT IMAGERY FUNCTIONS
--

-- Deletes all imagery associated with a project
CREATE OR REPLACE FUNCTION delete_project_imagery(_project_id integer)
 RETURNS void AS $$

    DELETE FROM project_imagery
    WHERE project_rid = _project_id

$$ LANGUAGE SQL;

-- insert into project_imagery table
CREATE OR REPLACE FUNCTION insert_project_imagery(_project_id integer, _imagery_id integer)
 RETURNS integer AS $$

    INSERT INTO project_imagery
        (project_rid, imagery_rid)
    SELECT p.project_uid, i.imagery_uid
    FROM projects p
    INNER JOIN imagery i
        ON i.imagery_uid = _imagery_id
    WHERE p.project_uid = _project_id
        AND (i.institution_rid = p.institution_rid
            OR i.visibility IN ('public', 'platform'))
    RETURNING project_imagery_uid

$$ LANGUAGE SQL;

CREATE OR REPLACE FUNCTION add_all_institution_imagery(_project_id integer)
 RETURNS void AS $$

    INSERT INTO project_imagery
        (project_rid, imagery_rid)
    SELECT p.project_uid, i.imagery_uid
    FROM projects p
    INNER JOIN imagery i
        ON i.archived = FALSE
        AND (i.institution_rid = p.institution_rid OR i.visibility = 'platform')
    WHERE p.project_uid = _project_id
    ON CONFLICT DO NOTHING

$$ LANGUAGE SQL;

CREATE OR REPLACE FUNCTION add_imagery_to_all_institution_projects(_imagery_id integer)
 RETURNS void AS $$

    INSERT INTO project_imagery
        (project_rid, imagery_rid)
    SELECT project_uid, _imagery_id
    FROM projects
    WHERE institution_rid = (SELECT institution_rid FROM imagery WHERE imagery_uid = _imagery_id)
    ON CONFLICT DO NOTHING

$$ LANGUAGE SQL;

-- Delete imagery by id in bulk
CREATE OR REPLACE FUNCTION archive_imagery_bulk(_imagery_ids_text TEXT, _institution_id INTEGER)
RETURNS VOID AS $$
DECLARE
    imagery_ids INTEGER[];
BEGIN
    SELECT string_to_array(_imagery_ids_text, ',')::INTEGER[]
    INTO imagery_ids;

    UPDATE imagery
    SET archived = true
    WHERE imagery_uid IN (
        SELECT imagery_uid FROM imagery
        WHERE imagery_uid = ANY(imagery_ids)
          AND institution_rid = _institution_id
    );

    UPDATE projects
    SET imagery_rid = (SELECT select_first_public_imagery())
    WHERE imagery_rid IN (
        SELECT imagery_uid FROM imagery
        WHERE imagery_uid = ANY(imagery_ids)
          AND institution_rid = _institution_id
    );

    UPDATE project_widgets
    SET widget = jsonb_set(widget, '{"basemapId"}', to_jsonb((SELECT select_public_osm())))
    WHERE (widget->>'basemapId')::integer IN (
        SELECT imagery_uid FROM imagery
        WHERE imagery_uid = ANY(imagery_ids)
          AND institution_rid = _institution_id
    );

    DELETE FROM project_imagery
    WHERE imagery_rid IN (
        SELECT imagery_uid FROM imagery
        WHERE imagery_uid = ANY(imagery_ids)
          AND institution_rid = _institution_id
    );

END;
$$ LANGUAGE plpgsql;

-- Updates institution imagery visibility (this is only for the super user)
CREATE OR REPLACE FUNCTION update_imagery_visibility_bulk(
    _imagery_ids_text  TEXT,
    _visibility        TEXT,
    _institution_id    INTEGER
 ) RETURNS void AS $$
DECLARE
   imagery_ids INTEGER[];
BEGIN
    SELECT string_to_array(_imagery_ids_text, ',')::INTEGER[]
    INTO imagery_ids;
    
    UPDATE imagery
    SET visibility = _visibility::visibility_type
    WHERE imagery_uid IN (
        SELECT imagery_uid FROM imagery
        WHERE imagery_uid = ANY(imagery_ids)
          AND institution_rid = _institution_id
    );

    UPDATE projects
    SET imagery_rid = (SELECT select_first_public_imagery())
    WHERE imagery_rid IN (
        SELECT imagery_uid FROM imagery
        WHERE imagery_uid = ANY(imagery_ids)
          AND institution_rid = _institution_id
    );
END;
$$ LANGUAGE plpgsql;

-- Get Planet TFO imagery by institution_id
CREATE OR REPLACE FUNCTION get_tfo_imagery_by_institution(_imagery_id integer, _institution_id integer)
RETURNS setOf imagery_return AS $$
    SELECT imagery_uid,
           institution_rid,
           visibility,
           title,
           attribution,
           extent,
           is_proxied,
           source_config
    FROM imagery
    WHERE institution_rid = _institution_id
    AND imagery_uid = _imagery_id;
$$ LANGUAGE SQL;
