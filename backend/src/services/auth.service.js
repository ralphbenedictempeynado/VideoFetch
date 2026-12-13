// User registration, login and JWT handling.
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getPrisma } from '../config/database.js';
import { env } from '../config/environment.js';
import { ApiError } from '../utils/response.js';

const BCRYPT_ROUNDS = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Pre-computed hash used to keep login timing constant when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('videofetch-timing-equalizer', BCRYPT_ROUNDS);

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function validateCredentials({ email, password }) {
  const normalized = normalizeEmail(email);
  if (!normalized || normalized.length > 254 || !EMAIL.test(normalized)) {
    throw new ApiError(400, 'Please enter a valid email address.');
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new ApiError(400, 'Password must be between 8 and 128 characters.');
  }
  return { email: normalized, password };
}

export function publicUser(user) {
  return { id: user.id, email: user.email, createdAt: user.createdAt };
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, ver: user.tokenVersion }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });
}

/** Verifies a JWT and returns the current user, or null if invalid, expired or revoked. */
export async function userFromToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  if (typeof payload?.sub !== 'string') return null;
  const user = await getPrisma().user.findUnique({ where: { id: payload.sub } });
  if (!user || user.tokenVersion !== payload.ver) return null;
  return user;
}

export async function register(input) {
  const { email, password } = validateCredentials(input);
  const prisma = getPrisma();
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const user = await prisma.user.create({ data: { email, passwordHash } });
    return { user, token: signToken(user) };
  } catch (err) {
    if (err?.code === 'P2002') throw new ApiError(409, 'An account with this email already exists.');
    throw err;
  }
}

export async function login(input) {
  const email = normalizeEmail(input?.email);
  const password = typeof input?.password === 'string' ? input.password : '';
  const user = email ? await getPrisma().user.findUnique({ where: { email } }) : null;
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new ApiError(401, 'Invalid email or password.');
  return { user, token: signToken(user) };
}

/** Invalidates every token issued to the user so far. */
export async function logout(userId) {
  await getPrisma().user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}
