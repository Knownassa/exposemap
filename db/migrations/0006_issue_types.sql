-- What went wrong. The list of ids lives in src/domain/issues.ts.
alter table reviews add column issue_type text
  check (issue_type is null or issue_type ~ '^[a-z-]+\.[a-z-]+$');
create index reviews_issue_idx on reviews (place_id, issue_type) where status = 'published';

alter table review_reports drop constraint review_reports_reason_check;
alter table review_reports add constraint review_reports_reason_check check (reason in (
  'not-firsthand', 'personal-information', 'harassment', 'spam',
  'impersonation', 'coordinated-voting', 'false-accusation', 'other'
));
