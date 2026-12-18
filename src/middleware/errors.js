export function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Rute tidak ditemukan', data: null, meta: { requestId: req.requestId } });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const databaseConflict = error.code === 'ER_DUP_ENTRY';
  const candidateStatus = databaseConflict ? 409 : (error.statusCode ?? error.status);
  const status = Number.isInteger(candidateStatus) && candidateStatus >= 400 && candidateStatus < 600
    ? candidateStatus
    : 500;
  const expectedNotImplemented = status === 501 && error.code === 'PDF_RENDERER_UNAVAILABLE';
  const message = databaseConflict
    ? 'Data dengan nilai unik tersebut sudah ada'
    : (status >= 500 && !expectedNotImplemented ? 'Terjadi kesalahan pada server' : error.message);
  if (status >= 500 && !expectedNotImplemented) console.error('Unhandled request error', { requestId: req.requestId, name: error.name });
  const meta = { requestId: req.requestId };
  if (error.type === 'entity.parse.failed') meta.code = 'INVALID_JSON';
  if (databaseConflict) meta.code = 'DUPLICATE_RESOURCE';
  else if (error.code) meta.code = error.code;
  const response = { success: false, message, data: null, meta };
  if (error.errors) {
    const grouped = {};
    for (const item of error.errors) {
      const field = item.field || 'body';
      (grouped[field] ||= []).push(item.message || 'Nilai tidak valid');
    }
    response.errors = grouped;
    meta.errors = grouped;
  }
  res.status(status).json(response);
}
