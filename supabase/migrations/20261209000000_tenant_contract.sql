-- =====================================================================
-- Livo: 入居者の連絡先と、契約の満了日
-- Supabase の SQL Editor にこのファイルの中身を丸ごと貼って「Run」する。
-- 何度実行しても壊れないように書いてある。
-- =====================================================================

alter table public.t250_rent_room_tenancy add column if not exists tenant_tel        text;
alter table public.t250_rent_room_tenancy add column if not exists tenant_email      text;
alter table public.t250_rent_room_tenancy add column if not exists contract_end_date date;

-- 「更新が近い部屋」を速く探すため
create index if not exists t250_contract_end_idx
  on public.t250_rent_room_tenancy (contract_end_date)
  where move_out_date is null and mukou_kbn = 0;
