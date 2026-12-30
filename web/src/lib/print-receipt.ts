import { formatDateTime, formatMoney, type ExchangeVoucher, type Payment } from '@shared';

// ← اكتب اسم المكتب ورقم الهاتف هنا
const OFFICE_NAME = 'اسم المكتب';
const OFFICE_PHONE = '0000 000 000';

type Row = [label: string, value: string];

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

const money = (amount: string, currency: { code: string; decimalPlaces?: number }) =>
  `${formatMoney(amount, { decimals: currency.decimalPlaces ?? 2 })} ${currency.code}`;

function print(title: string, referenceNo: string, rows: Row[], cancelled: boolean) {
  const page = window.open('', '_blank', 'width=900,height=1000');
  if (!page) {
    window.alert('المتصفح منع فتح نافذة الطباعة، اسمح بالنوافذ المنبثقة لهذا الموقع');
    return;
  }

  const body = rows
    .filter(([, value]) => value)
    .map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`)
    .join('');

  page.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${escapeHtml(referenceNo)}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Tahoma, Arial, sans-serif; color: #000; margin: 0; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #000; padding-bottom: 10px; }
  h1 { font-size: 22px; margin: 0; }
  h2 { font-size: 19px; text-align: center; margin: 22px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 15px; }
  th, td { border: 1px solid #555; padding: 10px 12px; text-align: right; }
  th { width: 32%; background: #f0f0f0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .signatures { display: flex; justify-content: space-between; margin-top: 70px; }
  .signatures div { width: 40%; border-top: 1px solid #000; padding-top: 8px; text-align: center; }
  .cancelled { border: 4px solid #c00; color: #c00; font-size: 30px; font-weight: bold; text-align: center; padding: 8px; margin-top: 18px; }
</style>
</head>
<body>
  <header><h1>${escapeHtml(OFFICE_NAME)}</h1><div dir="ltr">${escapeHtml(OFFICE_PHONE)}</div></header>
  ${cancelled ? '<div class="cancelled">ملغى</div>' : ''}
  <h2>${escapeHtml(title)}</h2>
  <table>${body}</table>
  <div class="signatures"><div>توقيع العميل</div><div>توقيع أمين الصندوق</div></div>
</body>
</html>`);
  page.document.close();
  page.focus();
  setTimeout(() => page.print(), 250);
}

export function printPayment(p: Payment) {
  const receipt = p.direction === 'RECEIPT';
  const methods: Record<string, string> = {
    CASH: 'نقداً',
    BANK_TRANSFER: 'حوالة مصرفية',
    OFFICE_ACCOUNT: 'حساب المكتب',
  };
  print(
    receipt ? 'سند قبض' : 'سند دفع',
    p.referenceNo,
    [
      ['رقم السند', p.referenceNo],
      ['التاريخ', formatDateTime(p.paidAt)],
      [receipt ? 'استلمنا من' : 'دفعنا إلى', `${p.party.name} (${p.party.code})`],
      ['المبلغ', money(p.amount, p.currency)],
      ['طريقة الدفع', methods[p.method] ?? p.method],
      ['ملاحظات', p.notes ?? ''],
      ['أمين الصندوق', p.createdBy?.fullName ?? ''],
      ['سبب الإلغاء', p.cancelledAt ? (p.cancelReason ?? '') : ''],
    ],
    Boolean(p.cancelledAt),
  );
}

export function printVoucher(v: ExchangeVoucher) {
  const walkIn = v.mode === 'WALK_IN';
  print(
    walkIn ? 'سند صرف' : 'سند تحويل عملة',
    v.referenceNo,
    [
      ['رقم السند', v.referenceNo],
      ['التاريخ', formatDateTime(v.createdAt)],
      ['العميل', v.party?.name ?? v.customerName ?? 'عميل عابر'],
      [walkIn ? 'استلمنا من العميل' : 'المبلغ المحوّل', money(v.fromAmount, v.fromCurrency)],
      [walkIn ? 'سلّمنا العميل' : 'المبلغ الناتج', money(v.toAmount, v.toCurrency)],
      ['سعر الصرف', formatMoney(v.appliedRate, { decimals: 6 })],
      ['ملاحظات', v.notes ?? ''],
      ['أمين الصندوق', v.createdBy?.fullName ?? ''],
    ],
    v.status === 'VOIDED',
  );
}
