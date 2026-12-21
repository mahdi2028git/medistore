// Server-only PayPing v3 transport. Does not create/update Meditoos orders.
const apiOrigin = 'https://api.payping.ir';
const gatewayHosts = new Set(['api.payping.ir','payping.ir','www.payping.ir']);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const merchantReference = /^[A-Za-z0-9_-]{1,80}$/;
const positive = value => Number.isSafeInteger(value) && value > 0;
const sameCode = (a,b) => typeof a === 'string' && uuid.test(a) && a.toLowerCase() === b.toLowerCase();
const validText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\u0000-\u001f]/u.test(value);

export function rialToWholeToman(amountRial) {
  if (!positive(amountRial) || amountRial % 10 !== 0) throw new RangeError('INVALID_QUOTE_AMOUNT');
  return amountRial / 10;
}
export class PaymentError extends Error {
  constructor(code) { super(code); this.name = 'PaymentError'; this.code = code; }
}
function allowedHttps(raw, allowed) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port && allowed.has(url.hostname)) return url;
  } catch {}
  throw new PaymentError('INVALID_PROVIDER_URL');
}
function validateQuote(quote) {
  if (typeof quote?.clientRefId !== 'string' || !merchantReference.test(quote.clientRefId)) throw new PaymentError('INVALID_MERCHANT_REFERENCE');
  return rialToWholeToman(quote.amountRial);
}

// The browser return is untrusted. Check it against a *persisted* attempt before
// using it for verification; neither a successful return nor 409 alone is proof.
export function matchPayPingCallback(form, attempt) {
  if (typeof form?.data !== 'string' || form.data.length > 4096 ||
      (form.status !== '1' && form.status !== 1) || (form.errorCode != null && form.errorCode !== '')) {
    return { kind:'not-confirmed' };
  }
  let raw;
  try { raw = JSON.parse(form.data); } catch { return {kind:'not-confirmed'}; }
  const amount = validateQuote(attempt);
  if (!uuid.test(attempt.paymentCode ?? '') || !sameCode(raw?.paymentCode, attempt.paymentCode) ||
      raw.clientRefId !== attempt.clientRefId || raw.amount !== amount || !positive(raw.paymentRefId) ||
      (attempt.paymentRefId != null && raw.paymentRefId !== attempt.paymentRefId)) {
    return {kind:'not-confirmed'};
  }
  return {kind:'candidate',paymentRefId:raw.paymentRefId};
}

export function makePayPing({ token, returnUrl, fetchImpl = globalThis.fetch, timeoutMs = 8000 }) {
  if (typeof token !== 'string' || !/^[\x21-\x7e]{1,4096}$/.test(token) || typeof fetchImpl !== 'function' ||
      !Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new PaymentError('INVALID_PROVIDER_CONFIG');
  const callback = allowedHttps(returnUrl, new Set(['meditoos.ir']));
  if (callback.search || callback.hash || callback.pathname === '/') throw new PaymentError('INVALID_CALLBACK_CONFIG');
  const post = async (path, body) => {
    try {
      const response = await fetchImpl(apiOrigin + path, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(timeoutMs), credentials:'omit',
        headers:{authorization:'Bearer '+token,'content-type':'application/json',accept:'application/json','cache-control':'no-cache'},
        body: JSON.stringify(body)
      });
      return { status:response.status, data:await response.json().catch(() => null) };
    } catch { throw new PaymentError('PROVIDER_UNAVAILABLE'); }
  };
  return Object.freeze({
    async create(quote, payer) {
      const amount = validateQuote(quote);
      if (!validText(payer?.identity,254) || !validText(payer?.name,120)) throw new PaymentError('INVALID_PAYER');
      const {status,data} = await post('/v3/pay',{amount,returnUrl:callback.href,
        clientRefId:quote.clientRefId,payerIdentity:payer.identity,payerName:payer.name});
      if (status !== 200 || !uuid.test(data?.paymentCode ?? '') || data.amount !== amount ||
          !positive(data.gatewayAmount) || data.gatewayAmount < amount) throw new PaymentError('CREATE_NOT_CONFIRMED');
      const url = allowedHttps(data.url, gatewayHosts);
      if (url.hash) throw new PaymentError('INVALID_PROVIDER_URL');
      return {paymentCode:data.paymentCode,redirectUrl:url.href,amountToman:amount,gatewayAmountToman:data.gatewayAmount};
    },
    async verify(attempt, paymentRefId) {
      const amount = validateQuote(attempt);
      if (!uuid.test(attempt?.paymentCode ?? '') || !positive(paymentRefId) ||
          (attempt.paymentRefId != null && attempt.paymentRefId !== paymentRefId)) throw new PaymentError('INVALID_PAYMENT_REFERENCE');
      const {status,data} = await post('/v3/pay/verify',{paymentCode:attempt.paymentCode,paymentRefId,amount});
      if (status === 202 || status === 502) return {kind:'pending'};
      if (status === 409 && data?.metaData?.code === 110) return {kind:'reconcile'};
      if (status !== 200) return {kind:'unconfirmed'};
      if (data?.amount !== amount || data.clientRefId !== attempt.clientRefId ||
          data.paymentRefId !== paymentRefId || !sameCode(data.code, attempt.paymentCode) ||
          !positive(data.gatewayAmount) || attempt.gatewayAmountToman !== data.gatewayAmount) {
        throw new PaymentError('VERIFY_MISMATCH');
      }
      return {kind:'verified',paymentRefId};
    }
  });
}
