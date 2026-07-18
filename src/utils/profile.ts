export function companyDomainFromEmail(email: string) {
  return email.trim().toLowerCase().split("@")[1] ?? "unknown";
}

export function maskedCompanyLabel(domain: string) {
  const suffix = domain.includes(".") ? `.${domain.split(".").slice(1).join(".")}` : ".unknown";
  return `Someone from a company ending in ${suffix}`;
}
