-- Deploy reservation-reminders and set SUGARBYTE_GMAIL_ADDRESS and
-- SUGARBYTE_GMAIL_APP_PASSWORD in Edge Function Secrets before enabling.
-- Store the project URL and the default Supabase secret key in Vault using the
-- names below. The key is used only by the service-to-service scheduled call.
create extension if not exists pg_net with schema extensions;

select cron.schedule('sugarbyte-email-reservation-reminders', '*/10 * * * *', $job$
  select net.http_post(
    url := project.decrypted_secret || '/functions/v1/reservation-reminders',
    headers := jsonb_build_object('apikey', credential.decrypted_secret),
    timeout_milliseconds := 10000
  )
  from vault.decrypted_secrets project
  cross join vault.decrypted_secrets credential
  where project.name = 'sugarbyte_reminder_project_url'
    and credential.name = 'sugarbyte_reminder_service_key';
$job$);
