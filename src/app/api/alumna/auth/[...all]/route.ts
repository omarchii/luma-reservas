import { toNextJsHandler } from 'better-auth/next-js';
import { getAlumnaAuth } from '@/lib/alumna-auth';

// Se arma en cada petición para no crear Better Auth al importar (ver getAlumnaAuth).
export const GET = (req: Request) => toNextJsHandler(getAlumnaAuth()).GET(req);
export const POST = (req: Request) => toNextJsHandler(getAlumnaAuth()).POST(req);
