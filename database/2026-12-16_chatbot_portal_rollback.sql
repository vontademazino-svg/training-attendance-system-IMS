-- REVERSE of 2026-12-16_chatbot_portal.sql
-- (the foreign key can only come back if no Portal-user chats remain)
begin;
drop function if exists public.ims_chat_portal(uuid, text, jsonb);
delete from public.ims_chat_conversations c
where not exists (select 1 from public.staff_profiles s where s.id = c.user_id);
alter table public.ims_chat_conversations
    add constraint ims_chat_conversations_user_id_fkey
    foreign key (user_id) references public.staff_profiles (id) on delete cascade;
notify pgrst, 'reload schema';
commit;
