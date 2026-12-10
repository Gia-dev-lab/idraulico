import { Resend } from 'resend';
import { z } from 'zod';
import type { APIRoute } from 'astro';
import site from '../../data/site';

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE = 5_500_000;

const quoteSchema = z.object({
  service: z.string().trim().min(1).max(100),
  description: z.string().trim().min(10).max(1500),
  urgency: z.enum(['urgente', 'a breve', 'preventivo']),
  name: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(30),
  email: z.email().max(254),
  privacy: z.literal('yes'),
});

function jsonResponse(body: object, status: number): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function getValidPhoto(entry: FormDataEntryValue | null): Promise<File | undefined> {
  if (!(entry instanceof File) || entry.size === 0) return undefined;
  if (entry.size > MAX_PHOTO_SIZE) throw new Error('La foto supera il limite di 5 MB.');

  const bytes = new Uint8Array(await entry.slice(0, 12).arrayBuffer());
  const isPng = bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp = bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (!isPng && !isJpeg && !isWebp) throw new Error('Il file deve essere una vera immagine JPG, PNG o WebP.');
  return entry;
}

export const POST: APIRoute = async ({ request }) => {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_REQUEST_SIZE) {
    return jsonResponse({ message: 'La richiesta supera il limite consentito.' }, 413);
  }

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return jsonResponse({ message: 'Richiesta non valida.' }, 403);
      }
    } catch {
      return jsonResponse({ message: 'Richiesta non valida.' }, 403);
    }
  }

  let formData: FormData;
  try {
    const reader = request.body?.getReader();
    if (!reader) return jsonResponse({ message: 'Il modulo non contiene dati.' }, 400);
    const chunks: Uint8Array[] = [];
    let totalSize = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalSize += value.byteLength;
      if (totalSize > MAX_REQUEST_SIZE) {
        await reader.cancel();
        return jsonResponse({ message: 'La richiesta supera il limite consentito.' }, 413);
      }
      chunks.push(value);
    }

    const body = new Uint8Array(totalSize);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    formData = await new Response(body, {
      headers: { 'Content-Type': request.headers.get('content-type') ?? '' },
    }).formData();
  } catch {
    return jsonResponse({ message: 'Il modulo non è leggibile. Riprova.' }, 400);
  }

  if (formData.get('website')) {
    return jsonResponse({ message: 'Richiesta non valida.' }, 400);
  }

  const fields = Object.fromEntries(
    [...formData.entries()].filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  const parsed = quoteSchema.safeParse(fields);
  if (!parsed.success) {
    return jsonResponse({
      message: 'Controlla i campi evidenziati e riprova.',
      errors: parsed.error.issues.map(({ path, message }) => ({
        field: String(path[0] ?? 'form'),
        message,
      })),
    }, 400);
  }

  let photo: File | undefined;
  try {
    photo = await getValidPhoto(formData.get('photo'));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'La foto non è valida.';
    return jsonResponse({ message }, 400);
  }

  const apiKey = import.meta.env.RESEND_API_KEY;
  const from = import.meta.env.RESEND_FROM_EMAIL;
  const to = import.meta.env.QUOTE_TO_EMAIL || site.email;
  if (!apiKey || !from || !to) {
    console.error('[quote] Email non configurata: imposta RESEND_API_KEY, RESEND_FROM_EMAIL e QUOTE_TO_EMAIL.');
    const message = site.phone
      ? 'Il modulo non è ancora attivo. Chiamaci al numero indicato nei contatti.'
      : 'Il modulo non è ancora attivo. I recapiti saranno disponibili appena completata la configurazione.';
    return jsonResponse({ message }, 503);
  }

  const { name, email, phone, city, service, description, urgency } = parsed.data;
  const resend = new Resend(apiKey);
  const attachment = photo
    ? [{
        filename: photo.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'allegato',
        content: Buffer.from(await photo.arrayBuffer()).toString('base64'),
      }]
    : [];
  const internalText = [
    `Nuova richiesta per ${site.legalName}`,
    '',
    `Nome: ${name}`,
    `Telefono: ${phone}`,
    `Email: ${email}`,
    `Comune: ${city}`,
    `Servizio: ${service}`,
    `Urgenza: ${urgency}`,
    '',
    'Descrizione:',
    description,
    photo ? `\nFoto allegata: ${photo.name}` : '',
  ].join('\n');

  try {
    const [businessEmail, customerEmail] = await Promise.all([
      resend.emails.send({
        from,
        to,
        replyTo: email,
        subject: `Nuova richiesta preventivo · ${service}`,
        text: internalText,
        attachments: attachment,
      }),
      resend.emails.send({
        from,
        to: email,
        subject: `Abbiamo ricevuto la tua richiesta · ${site.name}`,
        text: [
          `Ciao ${name},`,
          '',
          'abbiamo ricevuto la tua richiesta. Marco la leggerà e ti ricontatterà appena possibile.',
          'Se si tratta di un guasto urgente, la disponibilità va confermata direttamente al telefono.',
          '',
          'Un saluto,',
          site.legalName,
        ].join('\n'),
      }),
    ]);

    if (businessEmail.error || customerEmail.error) {
      console.error('[quote] Invio email fallito.');
      return jsonResponse({ message: 'Non siamo riusciti a inviare la richiesta. Riprova o contattaci direttamente.' }, 502);
    }
  } catch {
    console.error('[quote] Errore durante l’invio email.');
    return jsonResponse({ message: 'Non siamo riusciti a inviare la richiesta. Riprova o contattaci direttamente.' }, 502);
  }

  return jsonResponse({ message: 'Richiesta inviata. Ti abbiamo mandato un’email di conferma.' }, 200);
};
