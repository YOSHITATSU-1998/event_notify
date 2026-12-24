import {
  handleReceiveDisallowedMethod,
  handleReceivePost,
} from '@/lib/aiPostTest/handlers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleReceivePost(request);
}

export function GET() {
  return handleReceiveDisallowedMethod();
}

export function PUT() {
  return handleReceiveDisallowedMethod();
}

export function PATCH() {
  return handleReceiveDisallowedMethod();
}

export function DELETE() {
  return handleReceiveDisallowedMethod();
}

export function HEAD() {
  return handleReceiveDisallowedMethod();
}

export function OPTIONS() {
  return handleReceiveDisallowedMethod();
}
