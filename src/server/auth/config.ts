import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import type { AuthMessage } from "./email";
import { restaurantRegistration } from "../../modules/stores/restaurant";

interface AuthConfiguration {
  database: NonNullable<BetterAuthOptions["database"]>;
  secret: string;
  origin: string;
  production: boolean;
  restaurantOnlyRegistration?: boolean;
  requireEmailVerification?: boolean;
  ipHeader?: string;
  sendEmail: (message: AuthMessage) => Promise<void>;
  isUserActive: (userId: string) => Promise<boolean>;
}

/** Shared by the real PostgreSQL runtime and integration tests. */
export function createAuth(config: AuthConfiguration) {
  const verificationRequired = config.requireEmailVerification ?? true;
  return betterAuth({
    appName: "Lyora",
    baseURL: config.origin,
    secret: config.secret,
    database: config.database,
    trustedOrigins: [config.origin],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: verificationRequired,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        config.sendEmail({ to: user.email, url, purpose: "reset" }),
    },
    emailVerification: {
      sendOnSignUp: verificationRequired,
      sendOnSignIn: verificationRequired,
      autoSignInAfterVerification: false,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user, url }) =>
        config.sendEmail({ to: user.email, url, purpose: "verify" }),
    },
    user: {
      modelName: "auth_users",
      additionalFields: {
        restaurantReady: {
          type: "boolean",
          required: false,
          input: false,
          fieldName: "restaurant_ready",
        },
        restaurantSetup: {
          type: "string",
          required: false,
          input: true,
          fieldName: "restaurant_setup",
        },
      },
      fields: {
        emailVerified: "email_verified",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      deleteUser: { enabled: false },
      changeEmail: { enabled: false },
    },
    session: {
      modelName: "auth_sessions",
      fields: {
        userId: "user_id",
        expiresAt: "expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
      },
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "auth_accounts",
      fields: {
        userId: "user_id",
        accountId: "account_id",
        providerId: "provider_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
      accountLinking: { enabled: false },
    },
    verification: {
      modelName: "auth_verifications",
      fields: {
        expiresAt: "expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "auth_rate_limits",
      fields: { lastRequest: "last_request" },
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 5 },
        "/send-verification-email": { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: "lyora",
      database: { generateId: "uuid" },
      useSecureCookies: config.production,
      ipAddress: { ipAddressHeaders: config.ipHeader ? [config.ipHeader] : [] },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const setup = (user as typeof user & { restaurantSetup?: string })
              .restaurantSetup;
            let parsedSetup: string | undefined;
            if (config.restaurantOnlyRegistration && !setup) {
              throw new APIError("BAD_REQUEST", { message: "Restaurant registration details are required." });
            }
            if (setup) {
              try {
                parsedSetup = JSON.stringify(
                  restaurantRegistration.parse(JSON.parse(setup)),
                );
              } catch {
                throw new APIError("BAD_REQUEST", {
                  message: "Invalid restaurant registration settings.",
                });
              }
            }
            const name = user.name.trim();
            if (name.length < 2 || name.length > 80)
              throw new APIError("BAD_REQUEST", {
                message: "Name must be 2–80 characters.",
              });
            return {
              data: {
                ...user,
                ...(parsedSetup ? { restaurantSetup: parsedSetup } : {}),
                restaurantReady: Boolean(parsedSetup) && !verificationRequired,
                name,
                email: user.email.trim().toLowerCase(),
              },
            };
          },
        },
      },
      session: {
        create: {
          before: async (session, context) => {
            // Signup is still inside its transaction: another pooled connection
            // cannot read the newly provisioned identity until it commits.
            if (context?.path === "/sign-up/email" && config.restaurantOnlyRegistration && !verificationRequired)
              return { data: session };
            if (!(await config.isUserActive(session.userId)))
              throw new APIError("FORBIDDEN", {
                message: "Account is unavailable.",
              });
            return { data: session };
          },
        },
      },
    },
    logger: {
      level: "error",
      log: () => console.error("Authentication operation failed."),
    },
    onAPIError: {
      onError: () => console.error("Authentication request failed."),
    },
  });
}
