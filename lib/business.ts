/**
 * 전자상거래법상 화면 아래에 보여야 하는 사업자 정보.
 * 사업자 등록과 통신판매업 신고를 마친 뒤 환경변수로 넣는다.
 */
const v = (k: string) => process.env[k] || "등록 예정";

export const BUSINESS = {
  name: v("BIZ_NAME"), // 상호
  owner: v("BIZ_OWNER"), // 대표자
  regNo: v("BIZ_REG_NO"), // 사업자등록번호
  mailOrderNo: v("BIZ_MAIL_ORDER_NO"), // 통신판매업 신고번호
  address: v("BIZ_ADDRESS"),
  email: v("BIZ_EMAIL"),
  phone: v("BIZ_PHONE"),
};

export const BUSINESS_READY = ["BIZ_NAME", "BIZ_OWNER", "BIZ_REG_NO", "BIZ_MAIL_ORDER_NO", "BIZ_ADDRESS", "BIZ_EMAIL", "BIZ_PHONE"].every((k) => process.env[k]);
