function pdfSafe(value) {
  return String(value ?? '').replace(/[^\x20-\x7E]/g, '?').replace(/[\\()]/g, '\\$&').replace(/[\r\n]+/g, ' ');
}

export function renderReceiptPdf(receipt) {
  const lines = [
    ['KUITANSI PEMBAYARAN', 18],
    [`Nomor: ${receipt.receiptNumber}`, 12],
    [`Nama siswa: ${receipt.studentName}`, 12],
    [`Nomor siswa: ${receipt.studentNumber}`, 12],
    [`Tagihan: ${receipt.invoiceTitle}`, 12],
    [`Referensi pembayaran: ${receipt.paymentReference}`, 12],
    [`Jumlah dibayar: Rp ${receipt.amountPaid}`, 12],
    [`Diterbitkan: ${receipt.issuedAt}`, 12]
  ];
  let y = 790;
  const commands = lines.map(([text, size], index) => {
    const command = `BT /F1 ${size} Tf 50 ${y} Td (${pdfSafe(text)}) Tj ET`;
    y -= index === 0 ? 42 : 28;
    return command;
  }).join('\n');
  const stream = Buffer.from(commands, 'ascii');
  const objects = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>', 'ascii'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>', 'ascii'),
    Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', 'ascii'),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', 'ascii'),
    Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`, 'ascii'), stream, Buffer.from('\nendstream', 'ascii')])
  ];
  const chunks = [Buffer.from('%PDF-1.4\n', 'ascii')];
  const offsets = [0];
  let offset = chunks[0].length;
  objects.forEach((object, index) => {
    offsets.push(offset);
    const wrapped = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`, 'ascii'), object, Buffer.from('\nendobj\n', 'ascii')]);
    chunks.push(wrapped);
    offset += wrapped.length;
  });
  const xrefOffset = offset;
  const xref = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n', ...offsets.slice(1).map((value) => `${String(value).padStart(10, '0')} 00000 n \n`)].join('');
  chunks.push(Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`, 'ascii'));
  return Buffer.concat(chunks);
}
