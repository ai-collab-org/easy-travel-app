import { z } from "zod";

const optionalText = (maxLength: number, fieldName: string) =>
  z
    .string()
    .trim()
    .max(maxLength, `${fieldName} must be ${maxLength} characters or fewer.`)
    .transform((value) => value || undefined);

function isValidDateOfBirth(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

const optionalDateOfBirth = z
  .preprocess(
    (value) => (value === "" ? undefined : value),
    z
      .string()
      .refine(isValidDateOfBirth, "Enter a valid date of birth.")
      .optional(),
  )
  .refine(
    (value) => !value || value <= new Date().toISOString().slice(0, 10),
    "Date of birth cannot be in the future.",
  );

export const emailRegistrationSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, "Enter your first name.")
      .max(100, "First name must be 100 characters or fewer."),
    middleName: optionalText(100, "Middle name"),
    lastName: z
      .string()
      .trim()
      .min(1, "Enter your last name.")
      .max(100, "Last name must be 100 characters or fewer."),
    gender: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.enum(["Male", "Female", "Other"]).optional(),
    ),
    dateOfBirth: optionalDateOfBirth,
    address: optionalText(500, "Address"),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .refine((value) => value.trim().length > 0, "Enter a password."),
    confirmation: z.string().min(1, "Confirm your password."),
  })
  .refine((value) => value.password === value.confirmation, {
    path: ["confirmation"],
    message: "Passwords do not match.",
  });
