/* Contact form intake.
 *
 * The browser posts here, on our own domain, and this talks to Monday.
 * Deliberately not the browser talking to Monday directly: that would put
 * the API token in the page source for anyone to read and write to the
 * board with, and it would put a third-party domain back in the request
 * path. Same shape as the Moisture Master Pros intake.
 *
 * Configure in the Vercel project's environment variables:
 *   MONDAY_TOKEN      an API token from Monday, Admin > API
 *   MONDAY_BOARD_ID   the number in the board's URL
 *   MONDAY_GROUP_ID   optional, the group to drop items into
 *   LEAD_WEBHOOK_URL  optional, also posts the raw inquiry here
 *
 * Column ids are optional and have no defaults, because a guessed id is
 * refused and this board has not been seen from here. With none set, the
 * item carries the name and the whole inquiry goes on as an update, which
 * works on any board. Set them in Vercel and they start filling on the
 * next inquiry, with no deploy:
 *   MONDAY_COL_EMAIL  MONDAY_COL_PHONE  MONDAY_COL_DETAILS
 *   MONDAY_COL_DATE   MONDAY_COL_SOURCE
 *
 * With nothing configured it answers 503 and says so, which is what lets
 * the page tell the visitor to email instead of pretending.
 */

const ORDER = ['name', 'email', 'phone', 'consent', 'detail', 'page', 'received'];

function clean(body) {
  const out = {};
  for (const k of Object.keys(body || {})) {
    if (k === 'honey' || k.charAt(0) === '_') continue;
    const v = String(body[k] == null ? '' : body[k]).slice(0, 2000).trim();
    if (v) out[k] = v;
  }
  return out;
}

function label(k) {
  if (k === 'detail') return 'Message';
  if (k === 'consent') return 'Consent to contact';
  return k.charAt(0).toUpperCase() + k.slice(1).replace(/[-_]/g, ' ');
}

function ordered(d) {
  return Object.keys(d).sort(function (a, b) {
    const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
}

/* A token pasted through a browser can pick up a newline, a non-breaking
   space or a zero-width character, and fetch then refuses the header with
   "cannot convert argument to a ByteString" rather than anything about the
   token. A JWT is only ever base64url and dots, so strip the rest. */
function headerSafe(v) {
  return String(v == null ? '' : v).replace(/[^\x21-\x7E]/g, '');
}

async function monday(token, query, variables) {
  const r = await fetch('https://api.monday.com/v2', {
    method: 'POST',
    headers: {
      Authorization: headerSafe(token),
      'Content-Type': 'application/json',
      'API-Version': '2024-10'
    },
    body: JSON.stringify({ query, variables })
  });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch (e) { body = null; }
  // Monday answers 200 with an errors array when a mutation fails, so the
  // status code on its own means nothing.
  if (!r.ok || !body || body.errors || body.error_message) {
    const why = body && (body.error_message ||
      (body.errors && body.errors.map(function (e) { return e.message; }).join('; ')));
    throw new Error(why || ('Monday answered ' + r.status + ' ' + text.slice(0, 200)));
  }
  return body.data;
}

const COL = {
  email:   process.env.MONDAY_COL_EMAIL   || '',
  phone:   process.env.MONDAY_COL_PHONE   || '',
  details: process.env.MONDAY_COL_DETAILS || '',
  date:    process.env.MONDAY_COL_DATE    || '',
  source:  process.env.MONDAY_COL_SOURCE  || ''
};

const SOURCE = process.env.MONDAY_SOURCE_LABEL || 'Website form';

function usPhone(raw) {
  const d = String(raw).replace(/[^0-9]/g, '');
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d.charAt(0) === '1') return '+' + d;
  return String(raw);
}

/* The cap is an argument because the column's type cannot be seen from
   here: a Monday text column takes far less than a long text one, and
   guessing high and losing the whole item is worse than a short line.
   The handler tries LIMITS in order and keeps the first that is accepted. */
const LIMITS = [1800, 500, 240];

function columnValues(d, cap) {
  const v = {};
  if (COL.email && d.email) v[COL.email] = { email: d.email, text: d.email };
  if (COL.phone && d.phone) v[COL.phone] = { phone: usPhone(d.phone), countryShortName: 'US' };
  if (COL.date) v[COL.date] = { date: new Date().toISOString().slice(0, 10) };
  if (COL.source) v[COL.source] = { label: SOURCE };
  if (COL.details) v[COL.details] = String(d.detail || 'Website inquiry').slice(0, cap);
  return v;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Use POST' });
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }

  // A bot that fills every field it finds trips the hidden one. Answer
  // normally so it learns nothing.
  if (body && body.honey) return res.status(200).json({ ok: true });

  const data = clean(body);
  if (!data.email && !data.phone) {
    return res.status(400).json({ ok: false, error: 'An email address or phone number is needed.' });
  }
  data.page = (req.headers && req.headers.referer) || '';
  data.received = new Date().toISOString();

  const token = process.env.MONDAY_TOKEN;
  const board = process.env.MONDAY_BOARD_ID;
  const group = process.env.MONDAY_GROUP_ID;
  const hook = process.env.LEAD_WEBHOOK_URL;

  if (!token || !board) {
    if (!hook) {
      console.warn('[lead] nothing configured, inquiry not stored:', JSON.stringify(data));
      return res.status(503).json({ ok: false, error: 'Message delivery is not configured yet.' });
    }
  }

  try {
    if (token && board) {
      const title = data.name || data.email || data.phone;
      const into = group || null;
      const hasCols = Object.keys(columnValues(data, LIMITS[0])).length > 0;

      const WITH_COLS =
        'mutation ($board: ID!, $group: String, $name: String!, $cols: JSON) {' +
        '  create_item (board_id: $board, group_id: $group, item_name: $name,' +
        '               column_values: $cols, create_labels_if_missing: true) { id }' +
        '}';
      const BARE =
        'mutation ($board: ID!, $group: String, $name: String!) {' +
        '  create_item (board_id: $board, group_id: $group, item_name: $name) { id }' +
        '}';

      /* Longest details line first, then shorter ones. A column that will
         not take 1800 characters takes 500, and the inquiry keeps its email,
         phone and date either way. Only when every one is refused does it
         fall back to a bare item, because a renamed column should cost the
         tidy fields and never the inquiry itself. */
      let made = null, lastErr = null;
      if (hasCols) {
        for (const cap of LIMITS) {
          try {
            made = await monday(token, WITH_COLS, {
              board: String(board), group: into, name: title,
              cols: JSON.stringify(columnValues(data, cap))
            });
            break;
          } catch (e) {
            lastErr = e;
            console.warn('[lead] create refused at ' + cap + ' chars:', e.message);
          }
        }
      }
      if (!made) {
        if (hasCols) {
          console.warn('[lead] column mapping refused, falling back to name only:',
            lastErr && lastErr.message);
        }
        made = await monday(token, BARE, { board: String(board), group: into, name: title });
      }

      const id = made && made.create_item && made.create_item.id;
      if (!id) throw new Error('Monday did not return an item id.');

      // The whole inquiry always goes on as an update, so no field is ever
      // lost to a column that would not take it.
      const lines = ordered(data).map(function (k) {
        return '*' + label(k) + ':* ' + data[k];
      }).join('\n');

      await monday(token,
        'mutation ($item: ID!, $body: String!) {' +
        '  create_update (item_id: $item, body: $body) { id }' +
        '}',
        { item: String(id), body: 'New inquiry from accumold.app.\n\n' + lines });
    }

    if (hook) {
      const r = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!r.ok && !(token && board)) throw new Error('Webhook answered ' + r.status);
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    // Log the whole inquiry, so a delivery failure is recoverable from the
    // Vercel logs rather than simply lost.
    console.error('[lead] could not deliver:', err && err.message,
      '| inquiry:', JSON.stringify(data));
    return res.status(502).json({ ok: false, error: 'Could not deliver the message.' });
  }
};
