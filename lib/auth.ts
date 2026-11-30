import { type NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { findDashboardUser } from "@/lib/supabase";

// Basic brute-force protection: 5 failed sign-ins per email in 15 minutes locks that email for 15 minutes.
// In-memory, so it is per server instance (slows guessing; not a full global limit).
const failedLogins = new Map<string, { count: number; first: number }>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 5;
function isLocked(key: string) {
  const e = failedLogins.get(key);
  if (!e) return false;
  if (Date.now() - e.first > LOGIN_WINDOW_MS) { failedLogins.delete(key); return false; }
  return e.count >= LOGIN_MAX_FAILS;
}
function recordFail(key: string) {
  const e = failedLogins.get(key);
  if (!e || Date.now() - e.first > LOGIN_WINDOW_MS) failedLogins.set(key, { count: 1, first: Date.now() });
  else e.count += 1;
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    CredentialsProvider({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;
        const key = credentials.email.trim().toLowerCase();
        if (isLocked(key)) return null;
        const user = await findDashboardUser(credentials.email);
        if (!user) { recordFail(key); return null; }
        const valid = await bcrypt.compare(credentials.password, user.password_hash);
        if (!valid) { recordFail(key); return null; }
        failedLogins.delete(key);
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.email = user.email;
        token.name = user.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.email = token.email as string;
        session.user.name = token.name as string;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET,
  debug: process.env.NODE_ENV === "development",
};
