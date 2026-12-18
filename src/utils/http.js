export function success(res, req, message, data, status = 200, extraMeta = {}) {
  return res.status(status).json({
    success: true,
    message,
    data,
    meta: { requestId: req.requestId, ...extraMeta }
  });
}

export class HttpError extends Error {
  constructor(statusCode, message, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}
