const jakartaFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/**
 * Memformat timestamp ISO-8601 dengan offset +07:00 (Asia/Jakarta).
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function formatJakartaTimestamp(date = new Date()) {
  const parts = jakartaFormatter.formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}:${map.second}+07:00`;
}

/**
 * Mengirim respons sukses sesuai envelope standar API_SPECH.md.
 * @param {import('express').Response} res
 * @param {{ statusCode?: number, message?: string, data?: unknown, meta?: Record<string, unknown> }} [options]
 */
export function sendSuccess(
  res,
  { statusCode = 200, message = 'OK', data = null, meta = {} } = {},
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta: {
      ...meta,
      timestamp: formatJakartaTimestamp(),
    },
  });
}

/**
 * Mengirim respons error sesuai envelope standar API_SPECH.md.
 * @param {import('express').Response} res
 * @param {{
 *   statusCode?: number,
 *   message?: string,
 *   errorCode?: string,
 *   errors?: Array<{ field?: string, message: string }> | null,
 *   meta?: Record<string, unknown>
 * }} [options]
 */
export function sendError(
  res,
  {
    statusCode = 500,
    message = 'Terjadi kesalahan pada server.',
    errorCode = 'INTERNAL_ERROR',
    errors = null,
    meta = {},
  } = {},
) {
  const responseMeta = {
    error_code: errorCode,
    ...meta,
    timestamp: formatJakartaTimestamp(),
  };

  if (errors !== null && errors !== undefined) {
    responseMeta.errors = errors;
  }

  return res.status(statusCode).json({
    success: false,
    message,
    data: null,
    meta: responseMeta,
  });
}

