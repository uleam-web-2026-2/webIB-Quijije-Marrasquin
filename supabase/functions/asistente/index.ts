import { createAsistenteHandler } from './handler.ts';

Deno.serve(createAsistenteHandler({
  supabaseUrl: Deno.env.get('SUPABASE_URL'),
  supabasePublicKey: Deno.env.get('SUPABASE_ANON_KEY') ??
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY'),
  geminiApiKey: Deno.env.get('GEMINI_API_KEY'),
  allowedOrigins: Deno.env.get('ASISTENTE_ALLOWED_ORIGINS'),
}));
