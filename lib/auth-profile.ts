type AuthProfile = {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
};

export type RegistrationProfile = {
  firstName: string;
  middleName?: string;
  lastName: string;
  gender?: "Male" | "Female" | "Other";
  dateOfBirth?: string;
  address?: string;
};

export function accountDisplayName(profile: AuthProfile): string {
  for (const key of ["full_name", "name"]) {
    const name = profile.user_metadata?.[key];
    if (typeof name === "string" && name.trim()) return name.trim();
  }

  return profile.email ?? "Signed in";
}

export function buildAuthUserMetadata(
  profile: RegistrationProfile,
): Record<string, string> {
  const metadata: Record<string, string> = {
    first_name: profile.firstName,
    last_name: profile.lastName,
    full_name: [profile.firstName, profile.middleName, profile.lastName]
      .filter(Boolean)
      .join(" "),
  };

  if (profile.middleName) metadata.middle_name = profile.middleName;
  if (profile.gender) metadata.gender = profile.gender;
  if (profile.dateOfBirth) metadata.date_of_birth = profile.dateOfBirth;
  if (profile.address) metadata.address = profile.address;

  return metadata;
}
