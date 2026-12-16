-- =====================================================================
-- IMS migration 2026-12-16 (2): AI ASSISTANT FOR PORTAL USERS
-- Module SDS: SDS-TCMS1-IMS v0.4.1
--
-- Portal users (Fernando's TCMS Portal) are not local IMS accounts, so
-- their chats are saved through this server-only function, in the same
-- way as Fernando's gateway function ims_portal_dispatch:
--   * only the Edge Function "ims-assistant" (service role) may call it,
--     after it has checked the Portal session;
--   * the person must have an active IMS role (ims_user_roles);
--   * it then runs the normal chat functions AS that Portal user, so the
--     same rules apply (own chats only, 50 questions a day, admins review).
-- Reverse script: 2026-12-16_chatbot_portal_rollback.sql
-- =====================================================================

begin;

-- Portal user ids are not in staff_profiles
alter table public.ims_chat_conversations
    drop constraint if exists ims_chat_conversations_user_id_fkey;

create or replace function public.ims_chat_portal(p_portal_id uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    level text;
    admin boolean;
    result jsonb;
begin
    -- Callable only by the server function, after Portal validation
    if coalesce(auth.role(), '') <> 'service_role' then
        raise exception 'Server access required' using errcode = '42501';
    end if;

    select r.code, r.is_admin into level, admin
    from ims_user_roles ur join ims_roles r on r.code = ur.role_code
    where ur.user_id = p_portal_id and ur.active;
    if level is null then
        raise exception 'IMS access not approved' using errcode = '42501';
    end if;

    -- From here on, act as this Portal user (same as ims_portal_dispatch)
    perform set_config('request.tcms.portal', 'true', true);
    perform set_config('request.jwt.claim.sub', p_portal_id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', p_portal_id, 'role', 'authenticated')::text, true);

    p_payload := coalesce(p_payload, '{}'::jsonb);

    case p_action
    when 'profile' then
        return jsonb_build_object(
            'display_name', (select requester_label from ims_access_requests where user_id = p_portal_id),
            'access_level', level,
            'is_admin', admin);
    when 'chat_add_question' then
        return to_jsonb(chat_add_question(nullif(p_payload ->> 'p_conversation', '')::uuid, p_payload ->> 'p_text'));
    when 'chat_add_answer' then
        return to_jsonb(chat_add_answer((p_payload ->> 'p_conversation')::uuid, p_payload ->> 'p_text',
                                        nullif(p_payload -> 'p_action', 'null'::jsonb)));
    when 'chat_set_action_state' then
        perform chat_set_action_state((p_payload ->> 'p_message')::bigint, p_payload ->> 'p_state', p_payload ->> 'p_note');
        return 'null'::jsonb;
    when 'get_chat_conversations' then
        select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into result
        from get_chat_conversations(coalesce((p_payload ->> 'p_all')::boolean, false)) t;
        return result;
    when 'get_chat_messages' then
        select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) into result
        from get_chat_messages((p_payload ->> 'p_conversation')::uuid) t;
        return result;
    when 'delete_chat_conversation' then
        perform delete_chat_conversation((p_payload ->> 'p_conversation')::uuid);
        return 'null'::jsonb;
    else
        raise exception 'Unsupported operation' using errcode = '22023';
    end case;
end;
$$;

revoke execute on function public.ims_chat_portal(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.ims_chat_portal(uuid, text, jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
