import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

export function internationalCustomerPhone(value: string, country: CountryCode) {
  const input = value.trim().replace(/^00/, "+");
  return parsePhoneNumberFromString(input, { defaultCountry: country, extract: false })?.number ?? "";
}
