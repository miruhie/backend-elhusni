import { randomUUID } from 'node:crypto';

export function requestId(req, res, next) {
  const suppliedId = req.get('x-request-id');
  const id = suppliedId && /^[A-Za-z0-9._:-]{1,100}$/.test(suppliedId)
    ? suppliedId
    : `req-${randomUUID()}`;
  req.requestId = id;
  res.setHeader('x-request-id', id);
  next();
}
