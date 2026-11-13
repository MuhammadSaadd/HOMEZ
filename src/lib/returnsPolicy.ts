/**
 * Returns & exchanges wording shared by the product page, checkout, footer and /return-policy.
 * Follows Egyptian Consumer Protection Law No. 181/2018 as summarised by the Consumer Protection Agency (cpa.gov.eg):
 * 14 days from receipt to return or exchange without giving a reason (statutory exceptions apply), and 30 days for
 * defective goods. Do not shorten these periods here: statutory rights cannot be removed by store policy.
 */
export const RETURN_DAYS = 14;
export const DEFECT_DAYS = 30;
export const RETURN_POLICY_HREF = '/return-policy';

export function returnsSummary(ar: boolean) {
  return ar
    ? { title: `استرجاع أو استبدال خلال ${RETURN_DAYS} يومًا`, detail: `من تاريخ الاستلام، و${DEFECT_DAYS} يومًا للمنتجات المعيبة` }
    : { title: `${RETURN_DAYS}-day returns & exchanges`, detail: `From delivery; ${DEFECT_DAYS} days for defective products` };
}

export function returnsLinkLabel(ar: boolean) {
  return ar ? 'سياسة الاسترجاع والاستبدال' : 'Returns & exchanges policy';
}
