import {
  handleAiDisallowedMethod,
  handleCorrectionRequestPost,
} from '@/lib/eventCorrections/handlers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleCorrectionRequestPost(request);
}

export function GET() {
  return handleAiDisallowedMethod('POST');
}

export function PUT() {
  return handleAiDisallowedMethod('POST');
}

export function PATCH() {
  return handleAiDisallowedMethod('POST');
}

export function DELETE() {
  return handleAiDisallowedMethod('POST');
}

export function HEAD() {
  return handleAiDisallowedMethod('POST');
}

export function OPTIONS() {
  return handleAiDisallowedMethod('POST');
}
