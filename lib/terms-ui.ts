// Etiketat e statusit të rimbursimit (paneli).
export const REFUND_LABEL: Record<string, [string, string]> = {
  NONE: ['—', 'b-gray'], REQUESTED: ['Kërkuar', 'b-blue'], INELIGIBLE: ['Pa të drejtë', 'b-red'], MANUAL_REVIEW: ['Shqyrtim manual', 'b-gold'],
  APPROVED: ['Aprovuar', 'b-green'], REJECTED: ['Refuzuar', 'b-red'], REFUNDED: ['Rimbursuar', 'b-green'],
};
export const REFUND_TYPE_LABEL: Record<string, string> = {
  CHANGE_OF_MIND: 'Ndryshim mendjeje (72 orë)', BEFORE_WORK: 'Anulim para fillimit të punës', WORK_STARTED: 'Puna ka nisur, s\u2019ka përfunduar',
  DEFECT: 'Defekt', NON_DELIVERY: 'Mosdorëzim', STATUTORY: 'E drejtë ligjore e konsumatorit',
};
