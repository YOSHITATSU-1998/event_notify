import {
  handleAiDisallowedMethod,
  handlePendingListGet,
} from '@/lib/eventCorrections/handlers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handlePendingListGet(request);
}

export function POST() {
  return handleAiDisallowedMethod('GET');
}

export function PUT() {
  return handleAiDisallowedMethod('GET');
}

export function PATCH() {
  return handleAiDisallowedMethod('GET');
}

export function DELETE() {
  return handleAiDisallowedMethod('GET');
}

export function HEAD() {
  return handleAiDisallowedMethod('GET');
}

export function OPTIONS() {
  return handleAiDisallowedMethod('GET');
}
