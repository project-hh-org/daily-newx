-- 도구 카탈로그 pending 검사 결과를 남기기 위한 상태·컬럼 추가(2026-12-01).
--
-- 루틴이 새로 등록하는 도구는 이제 바로 active로 들어간다. 그 전에 쌓인
-- pending_review 행은 발행 에이전트가 매일 몇 개씩 검사해 active(노출) 또는
-- rejected(노출 안 함)로 정리한다. rejected를 따로 두는 이유는, 한 번 제외한 도구를
-- 다음 날 다시 검사하지 않고(같은 key는 POST로 재등록되지 않음) 제외 사유를 남기기 위함이다.

alter table public.tool_catalog drop constraint if exists tool_catalog_status_check;
alter table public.tool_catalog
  add constraint tool_catalog_status_check
  check (status in ('active', 'pending_review', 'rejected'));

-- 검사 결과 메모(승인·제외 사유)와 검사 시각.
alter table public.tool_catalog add column if not exists review_note text;
alter table public.tool_catalog add column if not exists reviewed_at timestamptz;

-- 조회: select key, name, status, review_note, reviewed_at from public.tool_catalog where status <> 'active' order by reviewed_at desc nulls first;
-- 제외 취소(예): update public.tool_catalog set status='active' where key='...';
