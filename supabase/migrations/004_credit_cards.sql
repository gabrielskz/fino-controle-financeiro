-- Um cartão é uma recorrência sem valor fixo: gera uma fatura por mês, que espera a pessoa digitar o total.
alter table public.recurrences
  add column if not exists is_card boolean not null default false;

alter table public.recurrences
  drop constraint if exists recurrences_amount_cents_check;

alter table public.recurrences
  add constraint recurrences_amount_cents_check check (
    amount_cents > 0 or (is_card and amount_cents = 0)
  );

-- Zero é a fatura ainda sem total, por isso ela não pode estar paga.
alter table public.entries
  drop constraint if exists entries_amount_cents_check;

alter table public.entries
  add constraint entries_amount_cents_check check (
    amount_cents > 0 or (amount_cents = 0 and status = 'pending')
  );

-- Compras parceladas no cartão. As parcelas são calculadas na leitura e já fazem parte do total da fatura.
create table if not exists public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id uuid not null references public.recurrences(id) on delete cascade,
  description text not null check (char_length(trim(description)) between 1 and 160),
  amount_cents integer not null,
  installment_total integer not null check (installment_total between 2 and 120),
  first_month text not null check (first_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  created_at timestamptz not null default now(),
  check (amount_cents >= installment_total)
);

create index if not exists card_purchases_user_idx on public.card_purchases (user_id);
create index if not exists card_purchases_card_idx on public.card_purchases (card_id);

alter table public.card_purchases enable row level security;

drop policy if exists "Users manage own card purchases" on public.card_purchases;
create policy "Users manage own card purchases"
on public.card_purchases for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on public.card_purchases from anon;
grant select, insert, update, delete on public.card_purchases to authenticated;
