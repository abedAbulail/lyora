"use client";

import { useId, useState } from "react";
import { getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";
import { internationalCustomerPhone } from "@/lib/customer-phone";
import countryOptions from "@/lib/phone-countries.json";

export function CustomerPhoneInput({ lang, label, disabled = false }: { lang: "ar" | "en"; label: string; disabled?: boolean }) {
  const id = useId();
  const [country, setCountry] = useState<CountryCode>("PS");
  const [localNumber, setLocalNumber] = useState("");
  const countries = countryOptions[lang];
  function changeNumber(value: string) {
    const input = value.trim().replace(/^00/, "+");
    if (input.startsWith("+")) {
      const parsed = parsePhoneNumberFromString(input, { extract: false });
      if (parsed?.country) {
        setCountry(parsed.country);
        setLocalNumber(parsed.nationalNumber);
        return;
      }
    }
    setLocalNumber(value);
  }
  return <div className="cp-phone-field">
    <label htmlFor={id}>{label}</label>
    <div className="cp-phone-control" dir="ltr">
      <div className="cp-country-control">
        <span aria-hidden="true">{country} <strong>+{getCountryCallingCode(country)}</strong><span className="cp-country-chevron">⌄</span></span>
        <select aria-label={lang === "ar" ? "الدولة ورمز الاتصال" : "Country calling code"} title={countries.find(item => item.code === country)?.name} value={country} disabled={disabled} onChange={event => setCountry(event.target.value as CountryCode)} autoComplete="country">
          {countries.map(item => <option key={item.code} value={item.code}>{item.name} (+{item.dial})</option>)}
        </select>
      </div>
      <input id={id} type="tel" name="nationalPhone" autoComplete="tel-national" inputMode="tel" placeholder={lang === "ar" ? "رقم الجوال" : "Mobile number"} maxLength={40} required value={localNumber} disabled={disabled} onChange={event => changeNumber(event.target.value)} />
    </div>
    <input type="hidden" name="phone" value={internationalCustomerPhone(localNumber, country)} />
  </div>;
}
