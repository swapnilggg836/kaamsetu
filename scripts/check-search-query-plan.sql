-- KaamSetu Search Query-Plan Inspection (Issue #110)
-- Run against a migrated database with EXPLAIN (ANALYZE, BUFFERS) to verify GIN FTS + pg_trgm indexes.

EXPLAIN (ANALYZE, BUFFERS)
SELECT
  j.id,
  j.title,
  similarity(j.title, 'packing') AS sim_score,
  ts_rank(j.search_vector, plainto_tsquery('simple', 'packing')) AS fts_rank
FROM jobs j
INNER JOIN businesses b ON b.id = j.business_id
INNER JOIN business_locations bl ON bl.id = j.business_location_id
INNER JOIN villages v ON v.id = j.village_id
INNER JOIN service_areas sa ON sa.id = v.service_area_id
WHERE j.status = 'ACTIVE'
  AND (j.deadline_at IS NULL OR j.deadline_at > NOW())
  AND b.verification_status = 'VERIFIED'
  AND bl.verification_status = 'VERIFIED'
  AND sa.code = 'YEOLA_TALUKA'
  AND sa.is_active = true
  AND v.is_active = true
  AND (
    j.search_vector @@ plainto_tsquery('simple', 'packing')
    OR j.title ILIKE '%packing%'
    OR similarity(j.title, 'packing') > 0.2
  )
ORDER BY fts_rank DESC, j.published_at DESC NULLS LAST
LIMIT 20;
