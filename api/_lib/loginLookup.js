/**
 * Login user lookup.
 *
 * 07.12 hotfix: #90 replaced select('*') with an explicit column list that
 * named seven columns public.users does not have (avatar_url, photo_url,
 * status, page_access, working_hours, email, is_active). PostgREST answered
 * 42703 and every username/password login returned 500 db_error.
 *
 * select('*') returns whatever columns the table really has, so a schema
 * difference between environments can never break login again. The row only
 * stays on the server: login() returns sanitizeUser(user), which drops the
 * password hash.
 *
 * The username filter is escaped, not stripped: "test_mob_dr" must not
 * become "testmobdr", and "_" / "%" must not act as wildcards.
 */
export const LOGIN_USER_SELECT = '*';

export function escapeLike(value) {
  return String(value ?? '').replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function findLoginCandidates(sb, clinicLike, username) {
  return sb.from('users')
    .select(LOGIN_USER_SELECT)
    .ilike('clinic_id', clinicLike)
    .ilike('username', escapeLike(username))
    .limit(5);
}
