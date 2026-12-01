-- Widen the accepted category list only. The constraint replacement is atomic;
-- no rows, categories, columns or tables are removed or modified.
alter table public.trackers
  drop constraint trackers_grp_check,
  add constraint trackers_grp_check check (grp in ('pills','habits','body','symptoms','other'));
