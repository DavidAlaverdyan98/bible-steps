// Every outside package the Edge Functions use, pinned in one place (D55).
export { z } from 'npm:zod@4.6.7';
export { default as postgres } from 'npm:postgres@3.4.10';
export type { Sql, TransactionSql } from 'npm:postgres@3.4.10';
export { createClient } from 'npm:@supabase/supabase-js@2.120.0';
