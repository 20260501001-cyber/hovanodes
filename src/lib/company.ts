import { getSettings } from "./settings";

export type Company = {
  name: string;
  jurisdiction: string;
  number: string;
  address: string;
  vat: string;
  ico: string;
  email: string;
  legalEmail: string;
  phone: string;
};

/** Alt bilgi ve yasal sayfalarda kullanılan şirket bilgileri (Admin > Ayarlar > Şirket bilgileri). */
export async function getCompany(): Promise<Company> {
  const s = await getSettings([
    "company.legalName",
    "company.jurisdiction",
    "company.number",
    "company.address",
    "company.vatNumber",
    "company.icoNumber",
    "company.email",
    "company.legalEmail",
    "company.phone",
  ]).catch(() => null);
  return {
    name: s?.["company.legalName"] || "Hova Network Ltd",
    jurisdiction: s?.["company.jurisdiction"] || "İngiltere ve Galler",
    number: s?.["company.number"] ?? "",
    address: s?.["company.address"] ?? "",
    vat: s?.["company.vatNumber"] ?? "",
    ico: s?.["company.icoNumber"] ?? "",
    email: s?.["company.email"] ?? "",
    legalEmail: s?.["company.legalEmail"] || s?.["company.email"] || "",
    phone: s?.["company.phone"] ?? "",
  };
}

/** Tek satırlık yasal künye: "Hova Network Ltd, İngiltere ve Galler'de kayıtlı şirket, No. 123". */
export function companyLine(c: Company) {
  return [`${c.name}, ${c.jurisdiction} sicilinde kayıtlı şirket`, c.number && `Şirket no. ${c.number}`, c.address].filter(Boolean).join(" · ");
}
