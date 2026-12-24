// Every outside package the Edge Functions use, pinned in one place (D55).
export { z } from 'npm:zod@4.6.7';
export { default as postgres } from 'npm:postgres@3.4.10';
export type { Sql, TransactionSql } from 'npm:postgres@3.4.10';
export { createClient } from 'npm:@supabase/supabase-js@2.120.0';
// Apple's own App Store Server library (D92): signed-data checks and the App Store Server API.
// Pinned exactly; server only.
export {
  APIException,
  AppStoreServerAPIClient,
  Environment as AppleEnvironment,
  SignedDataVerifier,
} from 'npm:@apple/app-store-server-library@4.0.0';
