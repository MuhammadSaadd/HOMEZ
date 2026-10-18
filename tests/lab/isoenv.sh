# Isolated local env: overrides .env.local in-process only. Fake Supabase host never resolves.
export NEXT_PUBLIC_SUPABASE_URL=https://homex-offline-fixture.supabase.co
export NEXT_PUBLIC_SUPABASE_ANON_KEY=offline-anon-key-not-real
export SUPABASE_SERVICE_ROLE_KEY=offline-service-key-not-real
export NEXT_PUBLIC_APP_URL=http://localhost:4000
export ADMIN_USERNAME=localtester
export ADMIN_PASSWORD=local-only-test-password-123
export ADMIN_SESSION_SECRET=local-only-session-secret-0123456789abcdef0123456789
export ADMIN_BASE_PATH=/control-room-localtest
export NEXT_PUBLIC_ADMIN_BASE_PATH=/control-room-localtest
