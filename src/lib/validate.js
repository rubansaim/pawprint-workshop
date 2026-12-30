import { HttpError } from "./errors.js";

export function wholeNumber(value, label, { min, max }) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, `${label} must be a whole number from ${min} to ${max}`);
  }
  return value;
}

/** Trims, and strips control characters so nothing odd lands on a packing slip. */
export const tidy = (value) => (typeof value === "string" ? value.replace(/[\p{Cc}\u2028\u2029]+/gu, " ").trim() : "");

export function optionalText(value, label, max) {
  const text = tidy(value);
  if (text.length > max) throw new HttpError(400, `${label} can be at most ${max} characters`);
  return text;
}

export function requiredText(value, label, max) {
  const text = optionalText(value, label, max);
  if (!text) throw new HttpError(400, `${label} is required`);
  return text;
}

const CUSTOMER_FIELDS = [
  ["name", "Name", 100, true],
  ["email", "Email", 200, true],
  ["line1", "Street address", 200, true],
  ["line2", "Apartment or unit", 200, false],
  ["city", "City", 100, true],
  ["region", "State or region", 100, false],
  ["postcode", "Postal code", 20, true],
  ["country", "Country", 60, true],
];

/** Reports every problem at once, keyed by field, so the form can show them all in place. */
export function parseCustomer(input) {
  const customer = {};
  const fields = {};
  for (const [key, label, max, required] of CUSTOMER_FIELDS) {
    const text = tidy(input?.[key]);
    if (required && !text) fields[key] = `${label} is required`;
    else if (text.length > max) fields[key] = `${label} can be at most ${max} characters`;
    customer[key] = text;
  }
  customer.email = customer.email.toLowerCase();
  if (!fields.email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>.]+$/.test(customer.email)) {
    fields.email = "Enter an email address like name@example.com";
  }
  if (Object.keys(fields).length) throw new HttpError(400, "Please check the highlighted details", { fields });
  return customer;
}
