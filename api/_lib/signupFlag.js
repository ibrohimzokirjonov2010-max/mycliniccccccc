/** SIGNUP_V3 defaults off. Production registration and login stay on the current path. */
export function signupV3Enabled(env = process.env) {
  return ['1', 'true', 'yes'].includes(String(env?.SIGNUP_V3 || '').trim().toLowerCase());
}

export function requestContext(req) {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || req?.socket?.remoteAddress || '');
  return {
    ip: forwarded.split(',')[0].trim().slice(0, 64),
    userAgent: String(req?.headers?.['user-agent'] || '').slice(0, 300),
  };
}

export function bearerToken(req) {
  const headers = req?.headers || {};
  const raw = headers.authorization || headers.Authorization || '';
  const match = /^Bearer\s+(\S+)/i.exec(String(raw));
  return match ? match[1] : '';
}
