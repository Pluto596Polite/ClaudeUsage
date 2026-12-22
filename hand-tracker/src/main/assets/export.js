// Builds files from day records. Each maker returns [extension, mime type, data].
window.Exporter = (() => {
  const T = window.Trends;
  const lib = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/' + src; s.onload = ok; s.onerror = no; document.head.append(s); });
  const once = {}, need = src => once[src] ||= lib(src);
  const safe = v => typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v; // stop spreadsheets running typed text as a formula
  const checks = d => d.checks.map(c => (c.at ? c.at + ' ' : '') + c.pain).join('; ');
  const spots = d => d.spots.map(s => `${s.zone} ${s.level}/5 ${s.kind.toLowerCase()}`).join('; ');
  const effect = a => a.diff == null ? null : +a.diff.toFixed(2);

  const HEAD = ['Date', 'Peak pain (0-5)', 'Pain readings', 'Sore places', 'Activities', 'Other signs', 'Medicine', 'Notes'];
  const row = (d, c) => [d.date, d.pain ?? '', checks(d), spots(d), d.activities.map(c.actText).join('; '), d.signs.join('; '), d.meds, d.notes];
  const cut = (r, c) => c.notes ? r : r.slice(0, 6);

  const csv = c => {
    const q = v => { v = String(safe(v)); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return ['csv', 'text/csv', '\ufeff' + [HEAD, ...c.days.map(d => row(d, c))].map(r => cut(r, c).map(q).join(',')).join('\r\n')];
  };

  const json = c => ['json', 'application/json', JSON.stringify({ app: 'hand-tracker', version: 1, ...(c.demo && { sample: true }), days: c.days.map(({ pain, ...d }) => d) }, null, 1)];

  const md = c => {
    const e = s => String(s).replace(/([\\`*_[\]<>|#])/g, '\\$1').replace(/\s*\n\s*/g, ' '), s = T.summary(c.days), o = [];
    o.push('# Right hand pain log', '', `${c.days[0].date} to ${c.days.at(-1).date}${c.demo ? ' (SAMPLE DATA)' : ''}`, '', `**${e(c.headline)}**`, '',
      `- Average daily peak: ${c.f1(s.avg)} of 5, where 0 is none and 5 is the worst`, `- Days with pain: ${s.painDays} of ${s.rated} rated`, ...(s.worst ? [`- Worst: ${s.worst.pain} on ${s.worst.date}`] : []));
    for (const [l, h] of [[0, 'same day'], [1, 'next day']]) {
      const a = T.activities(c.days, l); if (!a.length) continue;
      o.push('', `## Activities and pain, ${h}`, '', '| Activity | Pain with | Pain without | Difference | Days with / without | Reading |', '|---|---|---|---|---|---|',
        ...a.map(x => `| ${e(x.name)} | ${c.f1(x.with)} | ${c.f1(x.without)} | ${x.diff == null ? '–' : (x.diff > 0 ? '+' : '') + x.diff.toFixed(1).replace('-0.0', '0.0')} | ${x.n} / ${x.m} | ${c.SIGNAL[x.signal]} |`));
    }
    const z = T.zones(c.days); if (z.length) o.push('', '## Sorest places', '', ...z.map(x => `- ${x.name}: ${x.n} ${x.n === 1 ? 'day' : 'days'}, average ${c.f1(x.level)}`));
    o.push('', '## Daily log');
    for (const d of c.days) {
      o.push('', `### ${d.date}: ${d.pain == null ? 'pain not rated' : 'pain ' + d.pain}`, '');
      for (const [k, v] of [['Readings', checks(d)], ['Sore places', spots(d)], ['Activities', d.activities.map(c.actText).join('; ')], ['Other signs', d.signs.join('; ')], ['Medicine', d.meds], ['Notes', d.notes]]) if (v) o.push(`- ${k}: ${e(v)}`);
    }
    o.push('', '_Patterns, not proof. Not a diagnosis._', '');
    return ['md', 'text/markdown', o.join('\n')];
  };

  const xlsx = async c => {
    await need('exceljs.min.js');
    const wb = new ExcelJS.Workbook();
    const sheet = (name, cols, rows) => {
      const s = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
      s.columns = cols.map(([header, width]) => ({ header, width }));
      rows.forEach(r => s.addRow(r.map(safe)));
      s.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      s.getRow(1).eachCell(k => k.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF15462F' } });
      s.eachRow(r => r.alignment = { vertical: 'top', wrapText: true });
      s.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
      s.eachRow((r, i) => { if (i > 1 && r.getCell(1).value instanceof Date) r.getCell(1).numFmt = 'yyyy-mm-dd'; });
      return s;
    };
    const day = d => new Date(d + 'T00:00:00Z'), W = [12, 12, 24, 46, 40, 26, 24, 44];
    const s = sheet(c.demo ? 'Days (SAMPLE)' : 'Days', cut(HEAD.map((h, i) => [h, W[i]]), c), c.days.map(d => cut([day(d.date), ...row(d, c).slice(1)].map((v, i) => i === 1 && v === '' ? null : v), c)));
    s.addConditionalFormatting({ ref: `B2:B${c.days.length + 1}`, rules: [{ type: 'colorScale', priority: 1, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 5 }], color: [{ argb: 'FFFFFFFF' }, { argb: 'FFDE3C34' }] }] });
    sheet('Pain readings', [['Date', 12], ['Time', 10], ['Pain', 8]], c.days.flatMap(d => d.checks.map(k => [day(d.date), k.at, k.pain])));
    sheet('Sore places', [['Date', 12], ['Place', 36], ['Level', 8], ['Kind', 18], ['Size', 10]], c.days.flatMap(d => d.spots.map(k => [day(d.date), k.zone, k.level, k.kind, { s: 'Small', m: 'Medium', l: 'Large' }[k.size]])));
    sheet('Activities', [['Date', 12], ['Activity', 26], ['Minutes', 10], ['Effort', 10], ['Peak pain that day', 20]], c.days.flatMap(d => d.activities.map(k => [day(d.date), k.name, k.mins, k.effort, d.pain])));
    sheet('Trends', [['Activity', 26], ['Pain measured', 16], ['Average with', 14], ['Average without', 16], ['Difference', 12], ['Days with', 11], ['Days without', 13], ['Reading', 24]],
      [0, 1].flatMap(l => T.activities(c.days, l).map(a => [a.name, l ? 'Next day' : 'Same day', a.with == null ? null : +a.with.toFixed(2), a.without == null ? null : +a.without.toFixed(2), effect(a), a.n, a.m, c.SIGNAL[a.signal]])));
    const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    return ['xlsx', mime, new Blob([await wb.xlsx.writeBuffer()], { type: mime })];
  };

  const pdf = async c => {
    await need('jspdf.umd.min.js'); await need('jspdf.plugin.autotable.min.js');
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }), M = 15, W = 180, BRAND = [21, 70, 47], RED = [194, 21, 47];
    // The built-in PDF font covers Latin letters only.
    const t = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/[^\n\x20-\x7e\xa0-\xff]/gu, '?');
    const s = T.summary(c.days), text = (v, x, y, z = 10, b = false, col = [16, 32, 44], o) => { doc.setFont('helvetica', b ? 'bold' : 'normal').setFontSize(z).setTextColor(...col).text(v, x, y, o); };
    doc.setFillColor(...BRAND).rect(0, 0, 210, 27, 'F');
    text('Right hand pain report', M, 13, 20, true, [255, 255, 255]);
    text(`${c.days[0].date} to ${c.days.at(-1).date}${c.demo ? '   SAMPLE DATA' : ''}`, M, 21, 11, false, [255, 255, 255]);
    const head = doc.setFont('helvetica', 'bold').setFontSize(15).splitTextToSize(t(c.headline), W);
    text(head, M, 38, 15, true); let y = 38 + head.length * 6.5;
    [[c.f1(s.avg), 'average daily peak (0-5)'], [`${s.painDays} of ${s.rated}`, 'rated days with pain'], [s.worst ? String(s.worst.pain) : '-', s.worst ? 'worst, ' + s.worst.date : 'worst']].forEach(([a, b], i) => { text(a, M + i * 60, y + 7, 20, true, RED); text(b, M + i * 60, y + 13, 9.5); });
    y += 21;
    if (c.snaps[0] && c.days.some(d => d.spots.length)) {
      c.snaps.forEach((u, i) => { doc.addImage(u, 'JPEG', M + 14 + i * 90, y, 62, 81); text(['Palm', 'Back'][i], M + 45 + i * 90, y + 85, 10, true, undefined, { align: 'center' }); });
      y += 90; text('Darker red: sore more often and more strongly, relative to the sorest point.', M, y, 9); y += 9;
    }
    // Daily pain
    text('Pain each day', M, y, 12, true); y += 4;
    const h = 40, a = T.parse(c.days[0].date), span = Math.max(1, Math.round((T.parse(c.days.at(-1).date) - a) / 864e5)), px = d => M + 8 + Math.round((T.parse(d) - a) / 864e5) / span * (W - 10), py = v => y + h - v / 5 * h;
    for (const v of [0, 1, 2, 3, 4, 5]) { doc.setDrawColor(211, 222, 230).setLineWidth(0.2).line(M + 7, py(v), M + W, py(v)); text(String(v), M + 4, py(v) + 1, 8, false, undefined, { align: 'right' }); }
    let prev = null; doc.setDrawColor(...RED).setFillColor(...RED).setLineWidth(0.5);
    for (const d of c.days) { if (d.pain == null) continue; if (prev && T.shift(prev.date, 1) === d.date) doc.line(px(prev.date), py(prev.pain), px(d.date), py(d.pain)); doc.circle(px(d.date), py(d.pain), 0.8, 'F'); prev = d; }
    text(c.days[0].date, M + 7, y + h + 5, 8); if (c.days.length > 1) text(c.days.at(-1).date, M + W, y + h + 5, 8, false, undefined, { align: 'right' });
    y += h + 14;
    const table = (title, head, body, opt = {}) => {
      if (!body.length) return;
      if (y > 255) { doc.addPage(); y = 18; }
      text(title, M, y, 12, true);
      doc.autoTable({ startY: y + 3, margin: { left: M, right: M, bottom: 18 }, head: [head], body: body.map(r => r.map(v => t(v ?? '-'))), headStyles: { fillColor: BRAND }, styles: { fontSize: 9, cellPadding: 1.8, overflow: 'linebreak' }, ...opt });
      y = doc.lastAutoTable.finalY + 11;
    };
    for (const l of [0, 1]) table(l ? 'Activities and pain the next day' : 'Activities and pain the same day', ['Activity', 'With', 'Without', 'Difference', 'Days with / without', 'Reading'],
      T.activities(c.days, l).map(x => [x.name, c.f1(x.with), c.f1(x.without), x.diff == null ? '-' : (x.diff > 0 ? '+' : '') + x.diff.toFixed(1).replace('-0.0', '0.0'), `${x.n} / ${x.m}`, c.SIGNAL[x.signal]]));
    table('Sorest places', ['Place', 'Days', 'Average level'], T.zones(c.days).map(z => [z.name, z.n, c.f1(z.level)]));
    table('Pain by time of day', ['Time', 'Readings', 'Average'], c.clock.filter(k => k.n).map(k => [k.name, k.n, c.f1(k.level)]));
    table('Other signs', ['Sign', 'Days'], T.tally(c.days, d => d.signs).map(z => [z.name, z.n]));
    table('Daily log', ['Date', 'Peak', 'Readings and sore places', 'Activities', c.notes ? 'Signs, medicine, notes' : 'Signs'],
      c.days.map(d => [d.date, d.pain ?? '-', [checks(d), spots(d)].filter(Boolean).join('\n'), d.activities.map(c.actText).join('\n'), [d.signs.join(', '), d.meds, d.notes].filter(Boolean).join('\n')]),
      { styles: { fontSize: 8, cellPadding: 1.5, overflow: 'linebreak' }, columnStyles: { 0: { cellWidth: 20 }, 1: { cellWidth: 11 }, 2: { cellWidth: 60 }, 3: { cellWidth: 42 } } });
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) { doc.setPage(i); text('Self-reported log. Differences are patterns, not proof of cause, and not a diagnosis.', M, 290, 8, false, [80, 98, 112]); text(`${i} / ${n}`, M + W, 290, 8, false, [80, 98, 112], { align: 'right' }); }
    return ['pdf', 'application/pdf', doc.output('blob')];
  };
  return { csv, json, md, xlsx, pdf };
})();
