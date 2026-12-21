// Public client configuration matching Config.kt.
// Never store the Supabase service-role key in client code.
export const Config = {
  SUPABASE_URL: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || 'https://mdryxbvmqsphbfkvqtnf.supabase.co',
  SUPABASE_PUBLISHABLE_KEY:
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
    'sb_publishable_1J6qNzpvPH-TTI-qxRU8wA_RVO7EpfM',
  OWNER_UID: (import.meta.env.VITE_OWNER_UID as string | undefined)?.trim() || 'b0787029-45dc-4f37-8568-6a09a4fe2ad9',
};
