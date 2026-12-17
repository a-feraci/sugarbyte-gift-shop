import { withSupabase } from 'npm:@supabase/server@1';
import nodemailer from 'npm:nodemailer@7';

const wishlist = 'https://a-feraci.github.io/sugarbyte-gift-shop/private.html?view=purchases';

export default {
  fetch: withSupabase({ auth: 'secret' }, async (request, { supabaseAdmin }) => {
    if (request.method !== 'POST') return new Response(null, { status: 405 });

    const sender = Deno.env.get('SUGARBYTE_GMAIL_ADDRESS');
    const password = Deno.env.get('SUGARBYTE_GMAIL_APP_PASSWORD');
    if (!sender || !password) return new Response('Reminder sender is not configured.', { status: 503 });

    const { data: reminders, error } = await supabaseAdmin.rpc('sugarbyte_take_reservation_reminders');
    if (error) return new Response('Could not check reminders.', { status: 503 });
    const mailer = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: sender, pass: password },
      connectionTimeout: 3000,
      greetingTimeout: 3000,
      socketTimeout: 4000
    });
    let sent = 0;
    let failed = 0;
    for (const reminder of reminders) {
      try {
        await mailer.sendMail({
          from: { name: 'Sugarbyte Gift Shop', address: sender },
          to: [reminder.email],
          subject: 'A Sugarbyte gift reservation expires soon',
          messageId: `<sugarbyte-${reminder.reservation_id}@gmail.com>`,
          text: [
            `Your reservation for “${reminder.wish_name}” on ${reminder.list_title} will expire within 24 hours.`,
            'Already ordered it? Sign in, open Purchases, and choose Mark purchased. If you changed your mind, choose Undo reservation. A gift still marked Reserved at the deadline returns to the wishlist.',
            wishlist
          ].join('\n\n')
        });
        const { error: saved } = await supabaseAdmin.rpc('sugarbyte_finish_reservation_reminder', {
          target_reservation: reminder.reservation_id
        });
        if (saved) throw saved;
        sent++;
      } catch {
        failed++;
      }
    }
    return Response.json({ sent, failed });
  })
};
