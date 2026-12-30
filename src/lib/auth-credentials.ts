import { CredentialsSignin } from "@auth/core/errors";
import bcrypt from "bcryptjs";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";

export class DatabaseUnavailableSigninError extends CredentialsSignin {
  code = "database_unavailable";
}

export async function authorizeCredentials(credentials: unknown) {
  const parsed = loginSchema.safeParse(credentials);
  if (!parsed.success) {
    return null;
  }

  let user;
  try {
    user = await prisma.user.findUnique({
      where: { email: parsed.data.email },
    });
  } catch (err) {
    if (isDatabaseUnavailableError(err)) {
      throw new DatabaseUnavailableSigninError();
    }
    throw err;
  }

  if (!user || !user.passwordHash) {
    return null;
  }

  const passwordMatches = await bcrypt.compare(
    parsed.data.password,
    user.passwordHash
  );

  if (!passwordMatches) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
  };
}
