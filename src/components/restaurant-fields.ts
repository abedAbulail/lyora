import type { FormField } from "./business-form";

export const loyaltyOptions = [{ value: "points", label: "نظام النقاط" }, { value: "stamps", label: "نظام الأختام" }];

export const restaurantFields: FormField[] = [
  { name: "name", label: "اسم المطعم", placeholder: "اسم مطعمك" },
  { name: "kind", label: "برنامج الولاء", type: "select", value: "points", options: loyaltyOptions },
  { name: "phone", label: "رقم التواصل", required: false },
  { name: "address", label: "العنوان", type: "textarea", required: false },
];
